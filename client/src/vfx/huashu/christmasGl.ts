/**
 * WebGL2 stand-in for the few Canvas 2D calls the painterly draw functions use (`Painter2D`),
 * so the `/tv` scene runs at 60fps on integrated laptop graphics: sprites go out in batches and
 * the full-screen lighting layers collapse into one pass.
 */
import { hexToRgb } from './prng';
import type { AtmosphereLevels, AtmospherePlates, CornerRect, Painter2D } from './painterlyLib';

const FLOATS_PER_VERTEX = 8; // x, y, u, v, premultiplied r, g, b, a
const MAX_QUADS = 512;
const ATLAS_SIZE = 1024;
const ATLAS_PAD = 4;

const VERTEX = `#version 300 es
uniform vec2 uSize;
layout(location=0) in vec2 aPos;
layout(location=1) in vec2 aUv;
layout(location=2) in vec4 aTint;
out vec2 vUv; out vec2 vPos; out vec4 vTint;
void main() {
  vUv = aUv; vPos = aPos; vTint = aTint;
  gl_Position = vec4(aPos.x / uSize.x * 2.0 - 1.0, 1.0 - aPos.y / uSize.y * 2.0, 0.0, 1.0);
}`;

const FRAGMENT_HEAD = `#version 300 es
precision mediump float;
in vec2 vUv; in highp vec2 vPos; in vec4 vTint;
uniform sampler2D uTex;
out vec4 o;
`;

const SPRITE_FRAGMENT = `${FRAGMENT_HEAD}
void main() { o = texture(uTex, vUv) * vTint; }`;

// Same stacking as the 2D path: dim, finale scrim, halo (screen), vignette
const ATMOSPHERE_FRAGMENT = `${FRAGMENT_HEAD}
uniform sampler2D uHalo;
uniform sampler2D uScrim;
uniform vec4 uLevels; // dim, vignette, halo, scrim
vec4 over(vec4 top, vec4 below) { return top + below * (1.0 - top.a); }
void main() {
  vec4 c = vec4(vec3(8.0, 24.0, 19.0) / 255.0, 1.0) * uLevels.x;
  if (uLevels.w > 0.0) c = over(texture(uScrim, vUv) * uLevels.w, c);
  if (uLevels.z > 0.0) {
    vec3 h = texture(uHalo, vUv).rgb * uLevels.z;
    c = vec4(h + c.rgb * (1.0 - h), 1.0 - (1.0 - c.a) * (1.0 - dot(h, vec3(1.0 / 3.0))));
  }
  o = over(texture(uTex, vUv) * uLevels.y, c);
}`;

// Diagonal gleam, visible only where the gold leaf is
const SWEEP_FRAGMENT = `${FRAGMENT_HEAD}
uniform highp vec4 uBand; // centre x, centre y, half width, slant
void main() {
  highp vec2 d = vec2(1.0, uBand.w) * uBand.z;
  float q = abs(dot(vPos - uBand.xy, d) / dot(d, d)) * 0.5;
  vec4 mid = vec4(1.0, 0.925, 0.667, 0.34);
  vec4 c = q < 0.22
    ? mix(vec4(1.0, 0.988, 0.902, 0.92), mid, q / 0.22)
    : mix(mid, vec4(1.0, 0.941, 0.745, 0.0), min(1.0, (q - 0.22) / 0.28));
  // vTint.a is 0 for additive sprites; the opacity is in the colour channels
  o = vec4(c.rgb * c.a * texture(uTex, vUv).a * vTint.r, 0.0);
}`;

interface TextureSlot {
  texture: WebGLTexture;
  u: number;
  v: number;
  du: number;
  dv: number;
}

interface PaintState {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  alpha: number;
  op: GlobalCompositeOperation;
  fill: string | CanvasGradient | CanvasPattern;
}

export class ChristmasGlPainter implements Painter2D {
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = 'source-over';
  fillStyle: string | CanvasGradient | CanvasPattern = '#000000';

  private a = 1;
  private b = 0;
  private c = 0;
  private d = 1;
  private e = 0;
  private f = 0;
  private readonly stack: PaintState[] = [];
  private depth = 0;

  private readonly vertices = new Float32Array(MAX_QUADS * 4 * FLOATS_PER_VERTEX);
  private quads = 0;
  private batchTexture: WebGLTexture | null = null;
  private batchScreen = false;

  private readonly rgbCache = new Map<string, readonly number[]>();
  private slots = new Map<HTMLCanvasElement, TextureSlot>();
  private atlas!: WebGLTexture;
  private atlasX = 0;
  private atlasY = 0;
  private atlasRowH = 0;
  private atlasStale = false;

  private spriteProgram!: WebGLProgram;
  private atmosphereProgram!: WebGLProgram;
  private sweepProgram!: WebGLProgram;
  private readonly white: HTMLCanvasElement;
  private width = 1;
  private height = 1;

  private constructor(private readonly gl: WebGL2RenderingContext) {
    this.white = document.createElement('canvas');
    this.white.width = this.white.height = 16;
    const g = this.white.getContext('2d');
    if (g) {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 16, 16);
    }
    this.init();
  }

  /** Null when there is no real GPU behind WebGL: software WebGL is slower than Canvas 2D. */
  static create(canvas: HTMLCanvasElement): ChristmasGlPainter | null {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      failIfMajorPerformanceCaveat: true,
    });
    return gl ? new ChristmasGlPainter(gl) : null;
  }

  /** (Re)creates all GPU objects; call after `webglcontextrestored`. */
  init(): void {
    const gl = this.gl;
    this.spriteProgram = this.link(SPRITE_FRAGMENT);
    this.atmosphereProgram = this.link(ATMOSPHERE_FRAGMENT);
    this.sweepProgram = this.link(SWEEP_FRAGMENT);

    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, this.vertices.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS_PER_VERTEX * 4;
    [2, 2, 4].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, i * 8);
    });
    const indices = new Uint16Array(MAX_QUADS * 6);
    for (let q = 0; q < MAX_QUADS; q++) {
      indices.set([0, 1, 2, 2, 1, 3].map((k) => q * 4 + k), q * 6);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.enable(gl.BLEND);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.releaseTextures();
  }

  /** Forgets every uploaded canvas; the next frame uploads what it needs again. */
  releaseTextures(): void {
    const gl = this.gl;
    for (const slot of this.slots.values()) gl.deleteTexture(slot.texture);
    if (this.atlas) gl.deleteTexture(this.atlas);
    this.slots = new Map();
    this.atlas = this.createTexture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ATLAS_SIZE, ATLAS_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2); // deeper levels would bleed past ATLAS_PAD
    this.atlasX = this.atlasY = this.atlasRowH = 0;
  }

  /** Starts a frame in a `w` x `h` coordinate space, whatever the canvas resolution is. */
  begin(w: number, h: number, background: string): void {
    const gl = this.gl;
    this.width = w;
    this.height = h;
    this.depth = 0;
    this.a = this.d = this.globalAlpha = 1;
    this.b = this.c = this.e = this.f = 0;
    this.globalCompositeOperation = 'source-over';
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    const [r, g, b] = this.rgb(background);
    gl.clearColor(r, g, b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  end(): void {
    this.flush();
  }

  save(): void {
    const s = (this.stack[this.depth++] ??= {} as PaintState);
    s.a = this.a;
    s.b = this.b;
    s.c = this.c;
    s.d = this.d;
    s.e = this.e;
    s.f = this.f;
    s.alpha = this.globalAlpha;
    s.op = this.globalCompositeOperation;
    s.fill = this.fillStyle;
  }

  restore(): void {
    if (this.depth === 0) return;
    const s = this.stack[--this.depth];
    this.a = s.a;
    this.b = s.b;
    this.c = s.c;
    this.d = s.d;
    this.e = s.e;
    this.f = s.f;
    this.globalAlpha = s.alpha;
    this.globalCompositeOperation = s.op;
    this.fillStyle = s.fill;
  }

  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const { a: A, b: B, c: C, d: D } = this;
    this.a = A * a + C * b;
    this.b = B * a + D * b;
    this.c = A * c + C * d;
    this.d = B * c + D * d;
    this.e += A * e + C * f;
    this.f += B * e + D * f;
  }

  translate(x: number, y: number): void {
    this.transform(1, 0, 0, 1, x, y);
  }

  scale(x: number, y: number): void {
    this.transform(x, 0, 0, y, 0, 0);
  }

  rotate(angle: number): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.transform(cos, sin, -sin, cos, 0, 0);
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const s = this.slot(this.white);
    const [r, g, b] = this.rgb(String(this.fillStyle));
    this.quad(s.texture, x, y, w, h, s.u + s.du / 2, s.v + s.dv / 2, 0, 0, r, g, b);
  }

  drawImage(image: CanvasImageSource, ...r: number[]): void {
    const canvas = image as HTMLCanvasElement;
    const s = this.slot(canvas);
    if (r.length === 8) {
      const du = s.du / canvas.width;
      const dv = s.dv / canvas.height;
      this.quad(s.texture, r[4], r[5], r[6], r[7], s.u + r[0] * du, s.v + r[1] * dv, r[2] * du, r[3] * dv);
    } else {
      this.quad(s.texture, r[0], r[1], r[2] ?? canvas.width, r[3] ?? canvas.height, s.u, s.v, s.du, s.dv);
    }
  }

  atmosphere(plates: AtmospherePlates, levels: AtmosphereLevels): void {
    this.flush();
    const gl = this.gl;
    const program = this.atmosphereProgram;
    gl.useProgram(program);
    gl.uniform4f(
      gl.getUniformLocation(program, 'uLevels'),
      levels.dim,
      levels.vignette,
      levels.halo,
      levels.scrim,
    );
    const halo = this.slot(plates.celebrationHaloPlate, true).texture;
    const scrim = this.slot(plates.finaleScrimPlate, true).texture;
    this.slot(plates.vignettePlate, true);
    [halo, scrim].forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE1 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(gl.getUniformLocation(program, i === 0 ? 'uHalo' : 'uScrim'), i + 1);
    });
    gl.activeTexture(gl.TEXTURE0);
    this.drawImage(plates.vignettePlate, 0, 0, this.width, this.height);
    this.flush(program);
  }

  goldSweep(
    filigree: HTMLCanvasElement,
    corners: readonly CornerRect[],
    resolution: number,
    centerX: number,
    halfBand: number,
    slant: number,
  ): void {
    this.flush();
    const gl = this.gl;
    gl.useProgram(this.sweepProgram);
    gl.uniform4f(
      gl.getUniformLocation(this.sweepProgram, 'uBand'),
      centerX,
      this.height / 2,
      halfBand,
      slant,
    );
    for (const r of corners) {
      this.drawImage(
        filigree,
        r.x * resolution,
        r.y * resolution,
        r.w * resolution,
        r.h * resolution,
        r.x,
        r.y,
        r.w,
        r.h,
      );
    }
    this.flush(this.sweepProgram);
  }

  private quad(
    texture: WebGLTexture,
    x: number,
    y: number,
    w: number,
    h: number,
    u: number,
    v: number,
    du: number,
    dv: number,
    r = 1,
    g = 1,
    b = 1,
  ): void {
    const screen = this.globalCompositeOperation === 'screen';
    if (texture !== this.batchTexture || screen !== this.batchScreen || this.quads === MAX_QUADS) {
      this.flush();
      this.batchTexture = texture;
      this.batchScreen = screen;
    }
    const alpha = this.globalAlpha;
    // Alpha 0 keeps the destination untouched, which turns the shared blend into 'lighter'
    const coverage = this.globalCompositeOperation === 'lighter' ? 0 : alpha;
    const out = this.vertices;
    let i = this.quads++ * 4 * FLOATS_PER_VERTEX;
    for (let k = 0; k < 4; k++) {
      const fx = k & 1;
      const fy = k >> 1;
      const px = x + w * fx;
      const py = y + h * fy;
      out[i++] = this.a * px + this.c * py + this.e;
      out[i++] = this.b * px + this.d * py + this.f;
      out[i++] = u + du * fx;
      out[i++] = v + dv * fy;
      out[i++] = r * alpha;
      out[i++] = g * alpha;
      out[i++] = b * alpha;
      out[i++] = coverage;
    }
  }

  private flush(program = this.spriteProgram): void {
    if (this.quads === 0) return;
    const gl = this.gl;
    gl.useProgram(program);
    gl.uniform2f(gl.getUniformLocation(program, 'uSize'), this.width, this.height);
    gl.bindTexture(gl.TEXTURE_2D, this.batchTexture);
    if (this.batchTexture === this.atlas && this.atlasStale) {
      gl.generateMipmap(gl.TEXTURE_2D);
      this.atlasStale = false;
    }
    gl.blendFunc(gl.ONE, this.batchScreen ? gl.ONE_MINUS_SRC_COLOR : gl.ONE_MINUS_SRC_ALPHA);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vertices, 0, this.quads * 4 * FLOATS_PER_VERTEX);
    gl.drawElements(gl.TRIANGLES, this.quads * 6, gl.UNSIGNED_SHORT, 0);
    this.quads = 0;
  }

  private slot(canvas: HTMLCanvasElement, ownTexture = false): TextureSlot {
    const known = this.slots.get(canvas);
    if (known) return known;
    this.flush();
    const { width: w, height: h } = canvas;
    let slot: TextureSlot | null = null;
    // Lighting plates and slivers get stretched across the screen, so they need clamped edges of their own
    if (!ownTexture && Math.min(w, h) >= 16 && Math.max(w, h) <= 480) slot = this.addToAtlas(canvas, w, h);
    if (!slot) {
      const gl = this.gl;
      slot = { texture: this.createTexture(), u: 0, v: 0, du: 1, dv: 1 };
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      if (ownTexture) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      else gl.generateMipmap(gl.TEXTURE_2D);
    }
    this.slots.set(canvas, slot);
    return slot;
  }

  private addToAtlas(canvas: HTMLCanvasElement, w: number, h: number): TextureSlot | null {
    if (this.atlasX + w + ATLAS_PAD > ATLAS_SIZE) {
      this.atlasX = 0;
      this.atlasY += this.atlasRowH;
      this.atlasRowH = 0;
    }
    if (this.atlasY + h + ATLAS_PAD > ATLAS_SIZE) return null;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, this.atlasX, this.atlasY, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    this.atlasStale = true;
    const slot = {
      texture: this.atlas,
      u: this.atlasX / ATLAS_SIZE,
      v: this.atlasY / ATLAS_SIZE,
      du: w / ATLAS_SIZE,
      dv: h / ATLAS_SIZE,
    };
    this.atlasX += w + ATLAS_PAD;
    this.atlasRowH = Math.max(this.atlasRowH, h + ATLAS_PAD);
    return slot;
  }

  private createTexture(): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private link(fragment: string): WebGLProgram {
    const gl = this.gl;
    const program = gl.createProgram() as WebGLProgram;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type) as WebGLShader;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`Kerst-achtergrond (WebGL): ${gl.getProgramInfoLog(program)}`);
    }
    return program;
  }

  private rgb(hex: string): readonly number[] {
    let rgb = this.rgbCache.get(hex);
    if (!rgb) {
      rgb = hexToRgb(hex).map((c) => c / 255);
      this.rgbCache.set(hex, rgb);
    }
    return rgb;
  }
}
