import { describe, expect, it } from 'vitest';
import { createSlowFrameDetector } from '../../client/src/lib/motion';

function feed(probe: (now: number) => boolean, from: number, seconds: number, fps: number) {
  let tripped = false;
  let now = from;
  for (; now <= from + seconds * 1000; now += 1000 / fps) tripped = probe(now) || tripped;
  return { tripped, now };
}

describe('createSlowFrameDetector', () => {
  it('trips on a sustained drop, including a near-frozen TV', () => {
    for (const fps of [45, 15, 3]) {
      expect(feed(createSlowFrameDetector(), 0, 20, fps).tripped).toBe(true);
    }
  });

  it('ignores healthy 60 Hz, 144 Hz and 50 Hz displays', () => {
    for (const fps of [60, 144, 50]) {
      expect(feed(createSlowFrameDetector(), 0, 120, fps).tripped).toBe(false);
    }
  });

  it('ignores short hitches and time spent in a hidden tab', () => {
    const probe = createSlowFrameDetector();
    let now = 0;
    for (let i = 0; i < 20; i++) {
      const hitch = feed(probe, now, 4, 10);
      const healthy = feed(probe, hitch.now, 6, 60);
      expect(hitch.tripped || healthy.tripped).toBe(false);
      now = healthy.now + 60_000;
    }
  });
});
