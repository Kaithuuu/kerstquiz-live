#!/usr/bin/env node
/**
 * QuizLive — Curated Openverse Audio Pack Fetcher & Verifier
 *
 * Queries the real public Openverse API (https://api.openverse.org/v1/audio/),
 * selects verified music loops and SFX for all 5 QuizLive themes
 * (pub_tavern, pub_arcade, pub_chalkboard, christmas, apple_studio),
 * validates HTTP 200 + audio magic bytes + size/duration constraints,
 * bundles files into client/public/audio/themes/, and writes manifest.json.
 *
 * Usage:
 *   node server/scripts/fetch-openverse-audio.mjs            # fetch missing / rebuild manifest
 *   node server/scripts/fetch-openverse-audio.mjs --force    # re-download everything fresh
 *   node server/scripts/fetch-openverse-audio.mjs --verify   # verify existing files & manifest only
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const OUTPUT_ROOT = path.join(REPO_ROOT, 'client', 'public', 'audio', 'themes');
const MANIFEST_PATH = path.join(OUTPUT_ROOT, 'manifest.json');
const TS_MANIFEST_PATH = path.join(
  REPO_ROOT,
  'client',
  'src',
  'audio',
  'themeAudioManifest.ts'
);

const OPENVERSE_API = 'https://api.openverse.org/v1/audio/';
const USER_AGENT =
  'QuizLive-AudioCurator/1.0 (private multiplayer quiz audio pack builder; Node.js)';
const API_DELAY_MS = 380;
const DOWNLOAD_TIMEOUT_MS = 20_000;

const ARGS = new Set(process.argv.slice(2));
const FORCE = ARGS.has('--force');
const VERIFY_ONLY = ARGS.has('--verify');

// Size & duration constraints (matching requirements)
const LIMITS = {
  music: {
    minBytes: 150_000, // 150 KB
    maxBytes: 3_500_000, // 3.5 MB
    minDurationMs: 15_000, // >= 15s
    maxDurationMs: 210_000, // <= 3.5 min
    idealMinMs: 20_000,
    idealMaxMs: 95_000,
  },
  sfx: {
    minBytes: 10_000, // 10 KB
    maxBytes: 400_000, // 400 KB
    minDurationMs: 250, // >= 0.25s
    maxDurationMs: 7_950, // < 8s
    idealMinMs: 450,
    idealMaxMs: 4_500,
  },
};

const GLOBAL_NEGATIVE_RE =
  /\b(earrape|loud|distort(?:ed)?|scream(?:ing)?|pronunciation|spoken|speech|podcast|interview|tutorial|lecture|audiobook|narration|voiceover|commentary|news|radio show|white noise|pink noise|brown noise|sine wave test|tone test|calibration|footstep|traffic|cough|sneeze|snore|burp|fart|vomit|nsfw|explicit)\b|^LL-Q\d+/i;

const MUSIC_NEGATIVE_RE =
  /\b(one[\s-]?shot|single note|kick drum|snare hit|hi[\s-]?hat|rimshot|sample pack hit|cymbal hit|sfx|sound effect|foley|talking|dialogue|monologue)\b/i;

// ============================================================================
// Theme definitions & query recipes
// ============================================================================

const THEME_META = {
  pub_tavern: {
    packName: 'Pixel-Tavern Pub',
    vibe: 'Warm mahogany tavern jazz, acoustic pub lounge & brass bell charm',
  },
  pub_arcade: {
    packName: '16-Bit Arcade Show',
    vibe: 'Retro 8-bit/16-bit chiptune synth music & authentic arcade coin/level-up SFX',
  },
  pub_chalkboard: {
    packName: 'Chalkboard Pub',
    vibe: 'Cozy folk acoustic guitar, warm pub session & crisp chalkboard chimes',
  },
  christmas: {
    packName: 'Kerst (Storybook)',
    vibe: 'Festive winter melodies, sleigh bells, Santa ho-ho-ho & holiday fanfare',
  },
  apple_studio: {
    packName: 'Apple Studio',
    vibe: 'Clean minimalist ambient electronic grooves, glass chimes & modern UI cues',
  },
};

/**
 * Shared Openverse audio queries (fetched once per unique query key and cached).
 * Each slot picks the best unused verified track matching its positive/negative preferences.
 */
const QUERY_DEFS = {
  // ---- Music pools ----
  tavern_jazz_lobby: { q: 'jazz lounge loop', length: 'short,shortest' },
  tavern_jazz_loop: { q: 'jazz loop', length: 'short,shortest' },
  tavern_jazz_guitar: { q: 'jazz guitar', length: 'short,shortest' },
  tavern_brass: { q: 'jazz brass big band', length: 'short,shortest' },

  arcade_chiptune_loop: { q: 'chiptune loop', length: 'shortest,short' },
  arcade_8bit_music: { q: '8bit game music', length: 'shortest,short' },
  arcade_synth_retro: { q: 'arcade retro synth', length: 'shortest,short' },

  chalk_acoustic_loop: { q: 'acoustic guitar loop', length: 'shortest,short' },
  chalk_folk_guitar: { q: 'folk guitar', length: 'short,shortest' },

  christmas_loop: { q: 'christmas music loop', length: 'short,shortest' },
  christmas_holiday: { q: 'christmas music', length: 'short,shortest' },

  studio_ambient_loop: { q: 'ambient electronic loop', length: 'shortest,short' },
  studio_minimal_pulse: { q: 'minimal electronic beat', length: 'shortest,short' },
  studio_modern_synth: { q: 'electronic upbeat loop', length: 'shortest,short' },
  studio_uplifting: { q: 'uplifting electronic', length: 'short,shortest' },

  // ---- Soundboard & Core SFX pools ----
  sfx_santa: { q: 'ho ho ho', length: 'shortest' },
  sfx_airhorn: { q: 'air horn', length: 'shortest' },
  sfx_sad_trombone: { q: 'sad trombone', length: 'shortest' },
  sfx_drumroll: { q: 'snare drum roll', length: 'shortest' },
  sfx_boom: { q: 'bass boom impact', length: 'shortest' },
  sfx_sleigh_bells: { q: 'sleigh bells', length: 'shortest' },
  sfx_service_bell: { q: 'service bell ding', length: 'shortest' },
  sfx_bell_ding: { q: 'bell ding', length: 'shortest' },
  sfx_crowd_cheer: { q: 'crowd cheer applause', length: 'shortest' },
  sfx_applause: { q: 'applause clap', length: 'shortest' },
  sfx_retro_coin: { q: '8bit coin', length: 'shortest' },
  sfx_retro_powerup: { q: '8bit powerup', length: 'shortest' },
  sfx_retro_win: { q: '8bit victory', length: 'shortest' },
  sfx_retro_jingle: { q: 'chiptune jingle', length: 'shortest' },
  sfx_retro_fail: { q: '8bit game over', length: 'shortest' },
  sfx_fanfare: { q: 'fanfare', length: 'shortest' },
  sfx_victory: { q: 'victory jingle', length: 'shortest' },
  sfx_correct_chime: { q: 'correct answer chime', length: 'shortest' },
  sfx_wrong_buzzer: { q: 'game show buzzer', length: 'shortest' },
  sfx_vinyl_scratch: { q: 'vinyl scratch', length: 'shortest' },
  sfx_glass_chime: { q: 'glass chime bell', length: 'shortest' },
  sfx_magic_sparkle: { q: 'magic sparkle chime', length: 'shortest' },
  sfx_bubble_pop: { q: 'bubble pop', length: 'shortest' },
  sfx_whoosh: { q: 'whoosh swoosh', length: 'shortest' },
};

/**
 * Download specs: every unique physical audio file to curate & bundle.
 * `id` is the unique asset identifier referenced by theme slots.
 */
const ASSET_SPECS = [
  // =========================================================================
  // 1. PUB TAVERN — Music (4) + Theme SFX
  // =========================================================================
  {
    id: 'pub_tavern/music-lobby',
    kind: 'music',
    queries: ['tavern_jazz_lobby', 'tavern_jazz_guitar'],
    positive: /\b(lounge|chill|warm|smooth|cafe|tavern|bar|jazz|piano|guitar|loop|relaxed)\b/i,
    negative: /\b(metal|hardcore|dubstep|horror|scary|dark)\b/i,
  },
  {
    id: 'pub_tavern/music-question',
    kind: 'music',
    queries: ['tavern_jazz_loop', 'tavern_jazz_lobby', 'tavern_jazz_guitar'],
    positive: /\b(swing|upbeat|groove|beat|rhythm|funk|jazz|walking|loop|fast|bpm)\b/i,
    negative: /\b(sad|funeral|slow|ambient drone|horror|happy birthday|birthday|wedding)\b/i,
  },
  {
    id: 'pub_tavern/music-leaderboard',
    kind: 'music',
    queries: ['tavern_brass', 'tavern_jazz_loop', 'tavern_jazz_lobby'],
    positive: /\b(swing|brass|happy|fun|jazz|party|big band|groove|upbeat|sax)\b/i,
    negative: /\b(sad|melancholy|dark|horror|happy birthday|birthday)\b/i,
  },
  {
    id: 'pub_tavern/music-finale',
    kind: 'music',
    queries: ['tavern_brass', 'tavern_jazz_guitar', 'tavern_jazz_loop'],
    positive: /\b(brass|band|celebrat|triumph|jazz|swing|finale|grand|upbeat|happy|smooth)\b/i,
    negative: /\b(sad|slow|dark|happy birthday|birthday)\b/i,
  },
  {
    id: 'pub_tavern/sfx-join',
    kind: 'sfx',
    queries: ['sfx_service_bell', 'sfx_bell_ding'],
    positive: /\b(bell|ding|pop|chime|plop|tap|pub|bar|reception)\b/i,
    negative: /\b(alarm|siren|phone|church|funeral)\b/i,
    maxDurationMs: 3_000,
  },
  {
    id: 'pub_tavern/sfx-reveal_correct',
    kind: 'sfx',
    queries: ['sfx_correct_chime', 'sfx_service_bell'],
    positive: /\b(correct|right|win|success|ding|chime|bell|positive|level)\b/i,
    negative: /\b(wrong|fail|error|buzzer|sad)\b/i,
    maxDurationMs: 4_000,
  },
  {
    id: 'pub_tavern/sfx-reveal_wrong',
    kind: 'sfx',
    queries: ['sfx_wrong_buzzer'],
    positive: /\b(buzzer|wrong|fail|error|buzz|incorrect|game show)\b/i,
    negative: /\b(correct|win|right|victory)\b/i,
    maxDurationMs: 3_500,
  },
  {
    id: 'pub_tavern/sfx-powerup',
    kind: 'sfx',
    queries: ['sfx_magic_sparkle', 'sfx_correct_chime'],
    positive: /\b(magic|sparkle|power|chime|shine|glitter|bonus|bright)\b/i,
    negative: /\b(dark|evil|horror|fail)\b/i,
    maxDurationMs: 4_000,
  },
  {
    id: 'pub_tavern/sfx-hohoho',
    kind: 'sfx',
    queries: ['sfx_crowd_cheer', 'sfx_applause'],
    positive: /\b(cheer|crowd|pub|applause|yay|woo|bar|audience|clap)\b/i,
    negative: /\b(boo|angry|riot|scream|horror)\b/i,
    maxDurationMs: 5_500,
  },
  {
    id: 'pub_tavern/sfx-jingle_bell',
    kind: 'sfx',
    queries: ['sfx_service_bell'],
    positive: /\b(service|desk|bar|counter|bell|ding|hotel|reception|brass)\b/i,
    negative: /\b(church|school|alarm|phone)\b/i,
    maxDurationMs: 3_500,
  },

  // =========================================================================
  // 2. PUB ARCADE — Music (4) + Full Retro 8-bit/16-bit SFX Pack
  // =========================================================================
  {
    id: 'pub_arcade/music-lobby',
    kind: 'music',
    queries: ['arcade_chiptune_loop', 'arcade_8bit_music'],
    positive: /\b(chiptune|8[\s-]?bit|16[\s-]?bit|arcade|retro|loop|menu|title|chill|theme)\b/i,
    negative: /\b(horror|scary|noise|glitch|kick|one shot)\b/i,
  },
  {
    id: 'pub_arcade/music-question',
    kind: 'music',
    queries: ['arcade_8bit_music', 'arcade_chiptune_loop', 'arcade_synth_retro'],
    positive: /\b(action|battle|level|fast|arcade|8[\s-]?bit|chiptune|loop|game|beat|bpm|synth)\b/i,
    negative: /\b(sad|game over|sleep|slow)\b/i,
  },
  {
    id: 'pub_arcade/music-leaderboard',
    kind: 'music',
    queries: ['arcade_synth_retro', 'arcade_chiptune_loop', 'arcade_8bit_music'],
    positive: /\b(score|happy|upbeat|retro|arcade|synth|chiptune|8[\s-]?bit|victory|loop)\b/i,
    negative: /\b(sad|dark|horror)\b/i,
  },
  {
    id: 'pub_arcade/music-finale',
    kind: 'music',
    queries: ['arcade_8bit_music', 'arcade_synth_retro', 'arcade_chiptune_loop'],
    positive: /\b(win|victory|boss|hero|epic|finale|ending|credits|chiptune|8[\s-]?bit|arcade)\b/i,
    negative: /\b(sad|game over|lose)\b/i,
  },
  {
    id: 'pub_arcade/sfx-join',
    kind: 'sfx',
    queries: ['sfx_retro_coin', 'sfx_retro_powerup'],
    positive: /\b(coin|pickup|8[\s-]?bit|retro|arcade|start|blip|collect)\b/i,
    negative: /\b(fail|die|death|lose|over)\b/i,
    maxDurationMs: 2_500,
  },
  {
    id: 'pub_arcade/sfx-reveal_correct',
    kind: 'sfx',
    queries: ['sfx_retro_powerup', 'sfx_retro_win'],
    positive: /\b(power[\s-]?up|level[\s-]?up|1[\s-]?up|win|success|correct|8[\s-]?bit|retro|arcade)\b/i,
    negative: /\b(fail|lose|over|die|damage)\b/i,
    maxDurationMs: 3_500,
  },
  {
    id: 'pub_arcade/sfx-reveal_wrong',
    kind: 'sfx',
    queries: ['sfx_retro_fail'],
    positive: /\b(fail|wrong|lose|hit|damage|error|8[\s-]?bit|retro|arcade|over)\b/i,
    negative: /\b(win|victory|level up|powerup)\b/i,
    maxDurationMs: 3_500,
  },
  {
    id: 'pub_arcade/sfx-reroll',
    kind: 'sfx',
    queries: ['sfx_retro_jingle', 'sfx_retro_powerup'],
    positive: /\b(warp|teleport|laser|spin|jingle|sweep|8[\s-]?bit|retro|arcade|chiptune)\b/i,
    negative: /\b(gunshot|blood|gore)\b/i,
    maxDurationMs: 3_000,
  },
  {
    id: 'pub_arcade/sfx-powerup',
    kind: 'sfx',
    queries: ['sfx_retro_powerup', 'sfx_retro_coin'],
    positive: /\b(power[\s-]?up|upgrade|boost|star|bonus|8[\s-]?bit|retro|arcade)\b/i,
    negative: /\b(fail|down|lose|die)\b/i,
    maxDurationMs: 3_500,
  },
  {
    id: 'pub_arcade/sfx-podium_fanfare',
    kind: 'sfx',
    queries: ['sfx_retro_jingle', 'sfx_fanfare'],
    positive: /\b(fanfare|victory|win|stage clear|triumph|logo|jingle|8[\s-]?bit|chiptune|chipsound|retro)\b/i,
    negative: /\b(lose|fail|game over)\b/i,
    maxDurationMs: 7_000,
  },
  {
    id: 'pub_arcade/sfx-hohoho',
    kind: 'sfx',
    queries: ['sfx_retro_jingle', 'sfx_retro_powerup'],
    positive: /\b(1[\s-]?up|fanfare|win|jingle|arcade|8[\s-]?bit|retro|level|chiptune)\b/i,
    negative: /\b(lose|fail|over)\b/i,
    maxDurationMs: 4_500,
  },
  {
    id: 'pub_arcade/sfx-sad_trombone',
    kind: 'sfx',
    queries: ['sfx_retro_fail'],
    positive: /\b(game over|lose|fail|sad|down|8[\s-]?bit|retro|arcade)\b/i,
    negative: /\b(win|victory|level up)\b/i,
    maxDurationMs: 5_000,
  },
  {
    id: 'pub_arcade/sfx-jingle_bell',
    kind: 'sfx',
    queries: ['sfx_retro_coin'],
    positive: /\b(coin|ring|bling|pickup|8[\s-]?bit|retro|arcade)\b/i,
    negative: /\b(fail|lose|over)\b/i,
    maxDurationMs: 2_500,
  },

  // =========================================================================
  // 3. PUB CHALKBOARD — Music (4) + Cozy Pub SFX
  // =========================================================================
  {
    id: 'pub_chalkboard/music-lobby',
    kind: 'music',
    queries: ['chalk_acoustic_loop', 'chalk_folk_guitar'],
    positive: /\b(peaceful|cozy|warm|acoustic|guitar|folk|loop|mellow|chill|gentle)\b/i,
    negative: /\b(metal|sad|depressing|distorted|horror)\b/i,
  },
  {
    id: 'pub_chalkboard/music-question',
    kind: 'music',
    queries: ['chalk_acoustic_loop', 'chalk_folk_guitar'],
    positive: /\b(jumpy|upbeat|groove|rhythm|acoustic|guitar|folk|bpm|loop|lively)\b/i,
    negative: /\b(sad|funeral|slow|ambient)\b/i,
  },
  {
    id: 'pub_chalkboard/music-leaderboard',
    kind: 'music',
    queries: ['chalk_acoustic_loop', 'chalk_folk_guitar'],
    positive: /\b(happy|upbeat|irish|celtic|pub|folk|jig|acoustic|guitar|lively|fun)\b/i,
    negative: /\b(sad|dark|slow)\b/i,
  },
  {
    id: 'pub_chalkboard/music-finale',
    kind: 'music',
    queries: ['chalk_folk_guitar', 'chalk_acoustic_loop'],
    positive: /\b(celebrat|happy|folk|pub|acoustic|guitar|celtic|finale|bright|cheerful|ballad)\b/i,
    negative: /\b(sad|dark|melancholy)\b/i,
  },
  {
    id: 'pub_chalkboard/sfx-join',
    kind: 'sfx',
    queries: ['sfx_bubble_pop', 'sfx_bell_ding'],
    positive: /\b(pop|bubble|wood|click|tap|plop|ding|bell)\b/i,
    negative: /\b(gun|alarm|error|harsh|scream)\b/i,
    maxDurationMs: 2_500,
  },
  {
    id: 'pub_chalkboard/sfx-reveal_correct',
    kind: 'sfx',
    queries: ['sfx_correct_chime', 'sfx_magic_sparkle'],
    positive: /\b(correct|ding|chime|win|bell|positive|bright|answer)\b/i,
    negative: /\b(wrong|fail|error|buzzer)\b/i,
    maxDurationMs: 4_000,
  },

  // =========================================================================
  // 4. CHRISTMAS — Music (4) + Festive Holiday SFX
  // =========================================================================
  {
    id: 'christmas/music-lobby',
    kind: 'music',
    queries: ['christmas_loop', 'christmas_holiday'],
    positive: /\b(fairytale|cozy|warm|christmas|xmas|winter|music box|snow|loop|gentle|bell)\b/i,
    negative: /\b(metal|horror|creepy|dark|scary)\b/i,
  },
  {
    id: 'christmas/music-question',
    kind: 'music',
    queries: ['christmas_loop', 'christmas_holiday'],
    positive: /\b(bpm|loop|upbeat|happy|christmas|xmas|bell|jingle|playful|festive)\b/i,
    negative: /\b(horror|creepy|sad|slow|funeral)\b/i,
  },
  {
    id: 'christmas/music-leaderboard',
    kind: 'music',
    queries: ['christmas_loop', 'christmas_holiday'],
    positive: /\b(upbeat|happy|cheerful|party|christmas|xmas|jingle|festive|holiday|loop)\b/i,
    negative: /\b(horror|sad|creepy|dark)\b/i,
  },
  {
    id: 'christmas/music-finale',
    kind: 'music',
    queries: ['christmas_holiday', 'christmas_loop'],
    positive: /\b(story|orchestra|classical|grand|christmas|xmas|holiday|winter|festive|celebrat|fanfare|bell)\b/i,
    negative: /\b(horror|creepy|sad|dark)\b/i,
  },
  {
    id: 'christmas/sfx-join',
    kind: 'sfx',
    queries: ['sfx_magic_sparkle', 'sfx_sleigh_bells'],
    positive: /\b(bell|sparkle|twinkle|chime|glockenspiel|jingle|magic|fairy)\b/i,
    negative: /\b(dark|scary|long|alarm)\b/i,
    maxDurationMs: 3_000,
  },
  {
    id: 'christmas/sfx-reveal_correct',
    kind: 'sfx',
    queries: ['sfx_magic_sparkle', 'sfx_correct_chime'],
    positive: /\b(chime|sparkle|magic|glockenspiel|harp|bell|win|correct|bright)\b/i,
    negative: /\b(fail|wrong|dark|horror)\b/i,
    maxDurationMs: 4_500,
  },
  {
    id: 'christmas/sfx-powerup',
    kind: 'sfx',
    queries: ['sfx_magic_sparkle', 'sfx_glass_chime'],
    positive: /\b(magic|wand|sparkle|fairy|shimmer|chime|glitter|spell)\b/i,
    negative: /\b(evil|dark|horror|explosion)\b/i,
    maxDurationMs: 4_500,
  },
  {
    id: 'christmas/sfx-hohoho',
    kind: 'sfx',
    queries: ['sfx_santa'],
    positive: /\b(santa|ho[\s-]?ho|laugh|jolly|christmas|claus)\b/i,
    negative: /\b(evil|creepy|horror|witch|demon|scary)\b/i,
    maxDurationMs: 6_000,
  },
  {
    id: 'christmas/sfx-jingle_bell',
    kind: 'sfx',
    queries: ['sfx_sleigh_bells'],
    positive: /\b(sleigh|jingle|bell|shake|hit|christmas)\b/i,
    negative: /\b(church|cow|door|alarm)\b/i,
    maxDurationMs: 5_000,
  },

  // =========================================================================
  // 5. APPLE STUDIO — Music (4) + Crisp Minimalist Glass/UI SFX
  // =========================================================================
  {
    id: 'apple_studio/music-lobby',
    kind: 'music',
    queries: ['studio_ambient_loop', 'studio_uplifting'],
    positive: /\b(ambient|minimal|clean|soft|chill|electronic|lounge|pad|loop|modern|calm)\b/i,
    negative: /\b(metal|hardcore|horror|dark|scary|industrial|noise)\b/i,
  },
  {
    id: 'apple_studio/music-question',
    kind: 'music',
    queries: ['studio_minimal_pulse', 'studio_modern_synth', 'studio_ambient_loop'],
    positive: /\b(minimal|beat|pulse|tech|modern|electronic|synth|loop|groove|clean|bpm)\b/i,
    negative: /\b(metal|horror|dark|aggressive|noise)\b/i,
  },
  {
    id: 'apple_studio/music-leaderboard',
    kind: 'music',
    queries: ['studio_modern_synth', 'studio_uplifting', 'studio_minimal_pulse'],
    positive: /\b(upbeat|uplifting|electronic|modern|synth|bright|pop|loop|clean|tech)\b/i,
    negative: /\b(dark|horror|sad|aggressive)\b/i,
  },
  {
    id: 'apple_studio/music-finale',
    kind: 'music',
    queries: ['studio_uplifting', 'studio_modern_synth', 'studio_ambient_loop'],
    positive: /\b(uplifting|bright|inspiring|electronic|synth|modern|finale|clean|ambient|lounge)\b/i,
    negative: /\b(dark|horror|sad|aggressive)\b/i,
  },
  {
    id: 'apple_studio/sfx-join',
    kind: 'sfx',
    queries: ['sfx_bubble_pop', 'sfx_glass_chime'],
    positive: /\b(pop|click|ui|notification|clean|soft|glass|tap|marimba|bubble)\b/i,
    negative: /\b(alarm|harsh|error|buzzer|reversed|reverse)\b/i,
    maxDurationMs: 2_500,
  },
  {
    id: 'apple_studio/sfx-reveal_correct',
    kind: 'sfx',
    queries: ['sfx_glass_chime', 'sfx_correct_chime'],
    positive: /\b(glass|chime|crystal|bell|clean|bright|ding|success|positive)\b/i,
    negative: /\b(shatter|break|crash|wrong|fail|reversed|reverse)\b/i,
    maxDurationMs: 4_000,
  },
  {
    id: 'apple_studio/sfx-reveal_wrong',
    kind: 'sfx',
    queries: ['sfx_wrong_buzzer', 'sfx_bubble_pop'],
    positive: /\b(error|wrong|negative|deny|low|soft|muted|tone|ui|buzzer)\b/i,
    negative: /\b(loud|scream|siren|alarm)\b/i,
    maxDurationMs: 3_000,
  },
  {
    id: 'apple_studio/sfx-reroll',
    kind: 'sfx',
    queries: ['sfx_whoosh'],
    positive: /\b(whoosh|swoosh|swipe|transition|clean|ui|air|swift)\b/i,
    negative: /\b(punch|fight|explosion|horror)\b/i,
    maxDurationMs: 3_000,
  },
  {
    id: 'apple_studio/sfx-powerup',
    kind: 'sfx',
    queries: ['sfx_glass_chime', 'sfx_magic_sparkle'],
    positive: /\b(glass|chime|crystal|shimmer|bright|rise|bell|tone)\b/i,
    negative: /\b(shatter|break|crash|dark|reversed|reverse)\b/i,
    maxDurationMs: 3_500,
  },
  {
    id: 'apple_studio/sfx-hohoho',
    kind: 'sfx',
    queries: ['sfx_applause', 'sfx_crowd_cheer'],
    positive: /\b(applause|clap|studio|audience|cheer|polite|ovations)\b/i,
    negative: /\b(boo|riot|scream|horror)\b/i,
    maxDurationMs: 5_000,
  },
  {
    id: 'apple_studio/sfx-jingle_bell',
    kind: 'sfx',
    queries: ['sfx_glass_chime', 'sfx_bell_ding'],
    positive: /\b(glass|crystal|chime|bell|ping|ring|harmonic)\b/i,
    negative: /\b(shatter|break|smash|crash|reversed|reverse)\b/i,
    maxDurationMs: 4_000,
  },

  // =========================================================================
  // 6. SHARED CORE & SOUNDBOARD SFX
  // =========================================================================
  {
    id: 'shared/sfx-airhorn',
    kind: 'sfx',
    queries: ['sfx_airhorn'],
    positive: /\b(air[\s-]?horn|hype|dj|party|stadium|horn|mlg|reggae)\b/i,
    negative: /\b(bicycle|bike|ship|fog|train|car)\b/i,
    maxDurationMs: 4_500,
  },
  {
    id: 'shared/sfx-sad_trombone',
    kind: 'sfx',
    queries: ['sfx_sad_trombone'],
    positive: /\b(sad|trombone|wah|fail|comic|womp)\b/i,
    negative: /\b(happy|fanfare|scale|practice)\b/i,
    maxDurationMs: 7_000,
  },
  {
    id: 'shared/sfx-drumroll',
    kind: 'sfx',
    queries: ['sfx_drumroll'],
    positive: /\b(drum[\s-]?roll|snare|roll|cymbal|crash|build)\b/i,
    negative: /\b(dish|spoon|kitchen|pot|pan|funk groove|loop)\b/i,
    maxDurationMs: 7_500,
  },
  {
    id: 'shared/sfx-vine_boom',
    kind: 'sfx',
    queries: ['sfx_boom'],
    positive: /\b(boom|sub|bass|impact|thud|drop|cinematic|hit|slam)\b/i,
    negative: /\b(loop|beat|music|song|long)\b/i,
    maxDurationMs: 4_500,
  },
  {
    id: 'shared/sfx-reroll',
    kind: 'sfx',
    queries: ['sfx_vinyl_scratch', 'sfx_whoosh'],
    positive: /\b(vinyl|record|scratch|dj|turntable|rewind|spin)\b/i,
    negative: /\b(loop|beat|music|song|long)\b/i,
    maxDurationMs: 3_500,
  },
  {
    id: 'shared/sfx-podium_fanfare',
    kind: 'sfx',
    queries: ['sfx_fanfare', 'sfx_victory'],
    positive: /\b(fanfare|victory|trumpet|brass|winner|triumph|award|celebrat|jingle)\b/i,
    negative: /\b(sad|fail|funeral|taps|lose|8[\s-]?bit)\b/i,
    maxDurationMs: 7_900,
  },
];

/**
 * Mapping from each of the 5 themes to the asset IDs above.
 * Guarantees every theme has all 4 music phases, all 6 core game SFX,
 * and all 6 Soundboard SFX IDs populated with verified Openverse audio!
 */
const THEME_SLOTS = {
  pub_tavern: {
    music: {
      lobby: 'pub_tavern/music-lobby',
      question: 'pub_tavern/music-question',
      leaderboard: 'pub_tavern/music-leaderboard',
      finale: 'pub_tavern/music-finale',
    },
    sfx: {
      join: 'pub_tavern/sfx-join',
      reveal_correct: 'pub_tavern/sfx-reveal_correct',
      reveal_wrong: 'pub_tavern/sfx-reveal_wrong',
      reroll: 'shared/sfx-reroll',
      powerup: 'pub_tavern/sfx-powerup',
      podium_fanfare: 'shared/sfx-podium_fanfare',
    },
    soundboard: {
      hohoho: 'pub_tavern/sfx-hohoho',
      airhorn: 'shared/sfx-airhorn',
      sad_trombone: 'shared/sfx-sad_trombone',
      drumroll: 'shared/sfx-drumroll',
      vine_boom: 'shared/sfx-vine_boom',
      jingle_bell: 'pub_tavern/sfx-jingle_bell',
    },
  },
  pub_arcade: {
    music: {
      lobby: 'pub_arcade/music-lobby',
      question: 'pub_arcade/music-question',
      leaderboard: 'pub_arcade/music-leaderboard',
      finale: 'pub_arcade/music-finale',
    },
    sfx: {
      join: 'pub_arcade/sfx-join',
      reveal_correct: 'pub_arcade/sfx-reveal_correct',
      reveal_wrong: 'pub_arcade/sfx-reveal_wrong',
      reroll: 'pub_arcade/sfx-reroll',
      powerup: 'pub_arcade/sfx-powerup',
      podium_fanfare: 'pub_arcade/sfx-podium_fanfare',
    },
    soundboard: {
      hohoho: 'pub_arcade/sfx-hohoho',
      airhorn: 'shared/sfx-airhorn',
      sad_trombone: 'pub_arcade/sfx-sad_trombone',
      drumroll: 'shared/sfx-drumroll',
      vine_boom: 'shared/sfx-vine_boom',
      jingle_bell: 'pub_arcade/sfx-jingle_bell',
    },
  },
  pub_chalkboard: {
    music: {
      lobby: 'pub_chalkboard/music-lobby',
      question: 'pub_chalkboard/music-question',
      leaderboard: 'pub_chalkboard/music-leaderboard',
      finale: 'pub_chalkboard/music-finale',
    },
    sfx: {
      join: 'pub_chalkboard/sfx-join',
      reveal_correct: 'pub_chalkboard/sfx-reveal_correct',
      reveal_wrong: 'pub_tavern/sfx-reveal_wrong',
      reroll: 'shared/sfx-reroll',
      powerup: 'pub_tavern/sfx-powerup',
      podium_fanfare: 'shared/sfx-podium_fanfare',
    },
    soundboard: {
      hohoho: 'pub_tavern/sfx-hohoho',
      airhorn: 'shared/sfx-airhorn',
      sad_trombone: 'shared/sfx-sad_trombone',
      drumroll: 'shared/sfx-drumroll',
      vine_boom: 'shared/sfx-vine_boom',
      jingle_bell: 'pub_tavern/sfx-jingle_bell',
    },
  },
  christmas: {
    music: {
      lobby: 'christmas/music-lobby',
      question: 'christmas/music-question',
      leaderboard: 'christmas/music-leaderboard',
      finale: 'christmas/music-finale',
    },
    sfx: {
      join: 'christmas/sfx-join',
      reveal_correct: 'christmas/sfx-reveal_correct',
      reveal_wrong: 'pub_tavern/sfx-reveal_wrong',
      reroll: 'shared/sfx-reroll',
      powerup: 'christmas/sfx-powerup',
      podium_fanfare: 'shared/sfx-podium_fanfare',
    },
    soundboard: {
      hohoho: 'christmas/sfx-hohoho',
      airhorn: 'shared/sfx-airhorn',
      sad_trombone: 'shared/sfx-sad_trombone',
      drumroll: 'shared/sfx-drumroll',
      vine_boom: 'shared/sfx-vine_boom',
      jingle_bell: 'christmas/sfx-jingle_bell',
    },
  },
  apple_studio: {
    music: {
      lobby: 'apple_studio/music-lobby',
      question: 'apple_studio/music-question',
      leaderboard: 'apple_studio/music-leaderboard',
      finale: 'apple_studio/music-finale',
    },
    sfx: {
      join: 'apple_studio/sfx-join',
      reveal_correct: 'apple_studio/sfx-reveal_correct',
      reveal_wrong: 'apple_studio/sfx-reveal_wrong',
      reroll: 'apple_studio/sfx-reroll',
      powerup: 'apple_studio/sfx-powerup',
      podium_fanfare: 'shared/sfx-podium_fanfare',
    },
    soundboard: {
      hohoho: 'apple_studio/sfx-hohoho',
      airhorn: 'shared/sfx-airhorn',
      sad_trombone: 'shared/sfx-sad_trombone',
      drumroll: 'shared/sfx-drumroll',
      vine_boom: 'shared/sfx-vine_boom',
      jingle_bell: 'apple_studio/sfx-jingle_bell',
    },
  },
};

// ============================================================================
// Utilities: magic byte validation, rate-limited API client, scoring
// ============================================================================

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Inspects binary header magic bytes to verify genuine audio content
 * (and reject HTML error pages, XML, JSON, empty buffers, etc.).
 * Returns 'mp3' | 'ogg' | 'wav' | 'm4a' | 'flac' | null.
 */
function detectAudioFormat(buf) {
  if (!buf || buf.length < 16) return null;

  // Reject obvious text/HTML/JSON/XML payloads
  const headAscii = buf.subarray(0, 32).toString('utf8').trimStart();
  if (
    headAscii.startsWith('<') ||
    headAscii.startsWith('{') ||
    headAscii.startsWith('[') ||
    headAscii.toLowerCase().startsWith('<!doctype')
  ) {
    return null;
  }

  // MP3 with ID3v2 tag
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    return 'mp3';
  }
  // MP3 raw MPEG audio frame sync (11 set bits: 0xFF 0xE0..0xFF, non-reserved layer/version)
  if (
    buf[0] === 0xff &&
    (buf[1] & 0xe0) === 0xe0 &&
    (buf[1] & 0x18) !== 0x08 &&
    (buf[1] & 0x06) !== 0x00
  ) {
    return 'mp3';
  }
  // OGG container ("OggS")
  if (
    buf[0] === 0x4f &&
    buf[1] === 0x67 &&
    buf[2] === 0x67 &&
    buf[3] === 0x53
  ) {
    return 'ogg';
  }
  // WAV ("RIFF....WAVE")
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x41 &&
    buf[10] === 0x56 &&
    buf[11] === 0x45
  ) {
    return 'wav';
  }
  // FLAC ("fLaC")
  if (
    buf[0] === 0x66 &&
    buf[1] === 0x4c &&
    buf[2] === 0x61 &&
    buf[3] === 0x43
  ) {
    return 'flac';
  }
  // MP4 / M4A ("....ftyp")
  if (
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70
  ) {
    return 'm4a';
  }

  // Some MP3 files have a few leading zero padding bytes before the first sync frame
  const scanLimit = Math.min(buf.length - 4, 2048);
  for (let i = 1; i < scanLimit; i++) {
    if (
      buf[i] === 0xff &&
      (buf[i + 1] & 0xe0) === 0xe0 &&
      (buf[i + 1] & 0x18) !== 0x08 &&
      (buf[i + 1] & 0x06) !== 0x00
    ) {
      return 'mp3';
    }
  }

  return null;
}

const queryCache = new Map();
let lastApiCallAt = 0;
let apiRequestCount = 0;

async function fetchOpenverseQuery(queryKey) {
  if (queryCache.has(queryKey)) {
    return queryCache.get(queryKey);
  }
  const def = QUERY_DEFS[queryKey];
  if (!def) {
    throw new Error(`Unknown query key: ${queryKey}`);
  }

  const params = new URLSearchParams({
    q: def.q,
    page_size: '20',
  });
  if (def.length) {
    params.set('length', def.length);
  }

  const url = `${OPENVERSE_API}?${params.toString()}`;
  let attempt = 0;
  while (attempt < 4) {
    attempt++;
    const elapsed = Date.now() - lastApiCallAt;
    if (elapsed < API_DELAY_MS) {
      await sleep(API_DELAY_MS - elapsed);
    }
    lastApiCallAt = Date.now();
    apiRequestCount++;

    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
      });

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after') || '5');
        const waitMs = Math.max(2000, Math.min(20_000, retryAfter * 1000));
        console.warn(`  [429] Rate limited on "${def.q}", waiting ${waitMs}ms...`);
        await sleep(waitMs);
        continue;
      }

      if (!res.ok) {
        console.warn(`  [HTTP ${res.status}] Query "${def.q}" failed (attempt ${attempt})`);
        await sleep(1000 * attempt);
        continue;
      }

      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      const remaining = res.headers.get('x-ratelimit-available-anon_sustained');
      console.log(
        `[Openverse #${apiRequestCount}] q="${def.q}" (${def.length || 'any'}) -> ${results.length}/${data.result_count ?? 0} results` +
          (remaining ? ` (daily rem: ${remaining})` : '')
      );
      queryCache.set(queryKey, results);
      return results;
    } catch (err) {
      console.warn(`  [ERR] Query "${def.q}" error: ${err.message} (attempt ${attempt})`);
      await sleep(1000 * attempt);
    }
  }

  queryCache.set(queryKey, []);
  return [];
}

function getCandidateText(item) {
  const tagNames = Array.isArray(item.tags)
    ? item.tags.map((t) => (typeof t === 'string' ? t : t?.name || '')).join(' ')
    : '';
  const genreNames = Array.isArray(item.genres) ? item.genres.join(' ') : '';
  return `${item.title || ''} ${tagNames} ${genreNames} ${item.audio_set?.title || ''}`;
}

function normalizeTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\.(wav|mp3|ogg|flac|aif|aiff)$/i, '')
    .replace(/[^a-z0-9]/g, '');
}

function scoreCandidate(item, spec, usedOpenverseIds, usedTitleKeys) {
  if (!item || !item.url || !item.id) return -Infinity;
  if (usedOpenverseIds.has(item.id)) return -Infinity;
  const titleKey = normalizeTitleKey(item.title);
  if (titleKey.length >= 6 && usedTitleKeys.has(titleKey)) return -Infinity;

  const limits = LIMITS[spec.kind];
  const maxDur = spec.maxDurationMs ?? limits.maxDurationMs;
  const minDur = spec.minDurationMs ?? limits.minDurationMs;

  const dur = typeof item.duration === 'number' ? item.duration : null;
  if (dur === null || dur < minDur || dur > maxDur) {
    return -Infinity;
  }

  const text = getCandidateText(item);
  if (GLOBAL_NEGATIVE_RE.test(text)) return -Infinity;
  if (spec.kind === 'music' && MUSIC_NEGATIVE_RE.test(text)) return -Infinity;
  if (spec.negative && spec.negative.test(text)) return -Infinity;

  // Format preference: universal MP3 > WAV > OGG (Safari lacks native OGG)
  const ft = String(item.filetype || '').toLowerCase();
  let score = 0;
  if (ft === 'mp3' || ft === 'mp32') {
    score += 45;
  } else if (ft === 'wav') {
    score += spec.kind === 'sfx' ? 22 : -10;
  } else if (ft === 'ogg') {
    score += 10;
  } else {
    return -Infinity;
  }

  // Prefer reliable fast CDNs (Freesound HQ MP3 previews & Jamendo MP32)
  if (item.source === 'freesound') score += 20;
  else if (item.source === 'jamendo') score += spec.kind === 'music' ? 18 : 5;
  else if (item.source === 'wikimedia_audio') score += 4;

  // Positive keyword matches (title gets extra weight!)
  if (spec.positive) {
    const titleMatches = (item.title || '').match(new RegExp(spec.positive.source, 'gi')) || [];
    const fullMatches = text.match(new RegExp(spec.positive.source, 'gi')) || [];
    score += Math.min(40, titleMatches.length * 16);
    score += Math.min(25, fullMatches.length * 5);
  }

  // Bonus if explicitly marked as loop for music
  if (spec.kind === 'music' && /\bloop\b/i.test(text)) {
    score += 18;
  }

  // Duration sweet-spot scoring
  if (dur >= limits.idealMinMs && dur <= limits.idealMaxMs) {
    score += 20;
  } else if (spec.kind === 'music' && dur > 140_000) {
    score -= 12; // longer tracks more likely to exceed 3.5MB
  }

  // Prefer clean human-readable titles
  if (item.title && item.title.length >= 4 && item.title.length <= 70) {
    score += 5;
  }

  return score;
}

async function downloadAndValidate(item, spec) {
  const limits = LIMITS[spec.kind];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

  try {
    const res = await fetch(item.url, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'follow',
      signal: controller.signal,
    });

    if (res.status !== 200) {
      return { ok: false, reason: `HTTP ${res.status}` };
    }

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (
      ct.includes('text/html') ||
      ct.includes('application/json') ||
      ct.includes('text/plain') ||
      ct.includes('application/xml')
    ) {
      return { ok: false, reason: `Invalid content-type: ${ct}` };
    }

    const clHeader = res.headers.get('content-length');
    if (clHeader) {
      const expectedBytes = Number(clHeader);
      if (expectedBytes > limits.maxBytes) {
        return {
          ok: false,
          reason: `Content-Length ${expectedBytes} exceeds max ${limits.maxBytes}`,
        };
      }
      if (expectedBytes > 0 && expectedBytes < limits.minBytes) {
        return {
          ok: false,
          reason: `Content-Length ${expectedBytes} below min ${limits.minBytes}`,
        };
      }
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);

    if (buf.length < limits.minBytes) {
      return { ok: false, reason: `Too small (${buf.length}B < ${limits.minBytes}B)` };
    }
    if (buf.length > limits.maxBytes) {
      return { ok: false, reason: `Too large (${buf.length}B > ${limits.maxBytes}B)` };
    }

    const detectedFormat = detectAudioFormat(buf);
    if (!detectedFormat) {
      return {
        ok: false,
        reason: `Unrecognized audio magic bytes (${buf.subarray(0, 8).toString('hex')})`,
      };
    }

    // Reject ogg/flac if browser compatibility is risky unless no mp3 exists
    return {
      ok: true,
      buffer: buf,
      format: detectedFormat,
      bytes: buf.length,
    };
  } catch (err) {
    return { ok: false, reason: err.name === 'AbortError' ? 'Timeout' : err.message };
  } finally {
    clearTimeout(timer);
  }
}

function loadExistingManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function verifyFileOnDisk(webUrl, kind) {
  const rel = webUrl.replace(/^\/audio\/themes\//, '');
  const abs = path.join(OUTPUT_ROOT, rel);
  if (!fs.existsSync(abs)) {
    return { ok: false, reason: `Missing file: ${abs}` };
  }
  const buf = fs.readFileSync(abs);
  const limits = LIMITS[kind];
  if (buf.length < limits.minBytes || buf.length > limits.maxBytes) {
    return {
      ok: false,
      reason: `Size ${buf.length}B out of bounds [${limits.minBytes}, ${limits.maxBytes}]`,
    };
  }
  const fmt = detectAudioFormat(buf);
  if (!fmt) {
    return { ok: false, reason: `Invalid audio magic bytes in ${abs}` };
  }
  return { ok: true, bytes: buf.length, format: fmt, absPath: abs };
}

async function runVerifyOnly() {
  const manifest = loadExistingManifest();
  if (!manifest) {
    console.error(`Manifest not found at ${MANIFEST_PATH}`);
    process.exit(1);
  }
  let checked = 0;
  let failed = 0;

  for (const [assetId, asset] of Object.entries(manifest.assets || {})) {
    checked++;
    const check = verifyFileOnDisk(asset.url, asset.kind);
    if (!check.ok) {
      console.error(`  [FAIL] ${assetId}: ${check.reason}`);
      failed++;
    } else {
      console.log(
        `  [OK] ${assetId} (${check.format}, ${(check.bytes / 1024).toFixed(1)} KB, ${(asset.durationMs / 1000).toFixed(1)}s) — "${asset.title}"`
      );
    }
  }

  console.log(`\nVerified ${checked} assets: ${checked - failed} OK, ${failed} FAILED.`);
  if (failed > 0) process.exit(1);
}

async function main() {
  if (VERIFY_ONLY) {
    await runVerifyOnly();
    return;
  }

  fs.mkdirSync(OUTPUT_ROOT, { recursive: true });
  const existingManifest = !FORCE ? loadExistingManifest() : null;
  const existingAssets = existingManifest?.assets ?? {};

  const curatedAssets = {};
  const usedOpenverseIds = new Set();
  const usedTitleKeys = new Set();

  // Seed already-valid existing assets if not --force
  for (const spec of ASSET_SPECS) {
    const prev = existingAssets[spec.id];
    if (prev && prev.url && prev.openverseId) {
      const check = verifyFileOnDisk(prev.url, spec.kind);
      if (check.ok) {
        curatedAssets[spec.id] = prev;
        usedOpenverseIds.add(prev.openverseId);
        const tk = normalizeTitleKey(prev.title);
        if (tk.length >= 6) usedTitleKeys.add(tk);
      }
    }
  }

  console.log(
    `\n=== QuizLive Openverse Audio Pack Curator ===\n` +
      `Target assets: ${ASSET_SPECS.length} (cached valid: ${Object.keys(curatedAssets).length}, to fetch: ${ASSET_SPECS.length - Object.keys(curatedAssets).length})\n`
  );

  const failures = [];

  for (const spec of ASSET_SPECS) {
    if (curatedAssets[spec.id]) {
      console.log(`[SKIP] ${spec.id} (already verified: "${curatedAssets[spec.id].title}")`);
      continue;
    }

    // Gather unique candidates across the spec's ordered query list
    const seenIds = new Set();
    const candidates = [];

    for (let qIdx = 0; qIdx < spec.queries.length; qIdx++) {
      const qKey = spec.queries[qIdx];
      const results = await fetchOpenverseQuery(qKey);
      for (const item of results) {
        if (!item?.id || seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        const baseScore = scoreCandidate(item, spec, usedOpenverseIds, usedTitleKeys);
        if (baseScore > -Infinity) {
          // Slight priority boost to primary query over fallback queries
          candidates.push({ item, score: baseScore - qIdx * 6 });
        }
      }
      // If primary query already produced >= 6 strong candidates, avoid unnecessary fallback calls
      if (qIdx === 0 && candidates.filter((c) => c.score >= 55).length >= 6) {
        break;
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    let chosen = null;
    for (const { item, score } of candidates.slice(0, 12)) {
      const dl = await downloadAndValidate(item, spec);
      if (!dl.ok) {
        console.log(
          `  [skip candidate] ${spec.id} <- "${item.title}" (${item.source}, ${item.duration}ms): ${dl.reason}`
        );
        continue;
      }

      // Write file cleanly
      const [scopeDir, baseName] = spec.id.split('/');
      const outDir = path.join(OUTPUT_ROOT, scopeDir);
      fs.mkdirSync(outDir, { recursive: true });
      const fileName = `${baseName}.${dl.format}`;
      const absPath = path.join(outDir, fileName);
      fs.writeFileSync(absPath, dl.buffer);

      const webUrl = `/audio/themes/${scopeDir}/${fileName}`;
      chosen = {
        id: spec.id,
        kind: spec.kind,
        url: webUrl,
        format: dl.format,
        bytes: dl.bytes,
        durationMs: item.duration,
        openverseId: item.id,
        title: item.title || baseName,
        creator: item.creator || 'Unknown',
        source: item.source || 'openverse',
        license: item.license || 'cc',
        licenseVersion: item.license_version || '',
        sourceUrl: item.url,
        foreignLandingUrl: item.foreign_landing_url || item.detail_url || '',
      };

      usedOpenverseIds.add(item.id);
      const tk = normalizeTitleKey(chosen.title);
      if (tk.length >= 6) usedTitleKeys.add(tk);
      console.log(
        `[OK] ${spec.id} -> ${fileName} (${(dl.bytes / 1024).toFixed(1)} KB, ${(item.duration / 1000).toFixed(1)}s, score=${score}) | "${chosen.title}" by ${chosen.creator} [${chosen.source}]`
      );
      break;
    }

    if (!chosen) {
      console.error(`[FAIL] Could not find verified Openverse audio for ${spec.id}`);
      failures.push(spec.id);
    } else {
      curatedAssets[spec.id] = chosen;
    }
  }

  if (failures.length > 0) {
    fs.writeFileSync(
      MANIFEST_PATH,
      JSON.stringify(
        {
          version: 1,
          generatedAt: new Date().toISOString(),
          provider: 'Openverse Audio API',
          apiEndpoint: OPENVERSE_API,
          partial: true,
          failures,
          assets: curatedAssets,
        },
        null,
        2
      ) + '\n',
      'utf8'
    );
    console.error(`\nCompleted with ${failures.length} failure(s): ${failures.join(', ')}`);
    process.exit(1);
  }

  // Build per-theme resolved manifest
  const themes = {};
  for (const [themeId, slots] of Object.entries(THEME_SLOTS)) {
    const resolveGroup = (groupMap) => {
      const out = {};
      for (const [slotKey, assetId] of Object.entries(groupMap)) {
        const asset = curatedAssets[assetId];
        if (!asset) {
          throw new Error(`Missing curated asset "${assetId}" for ${themeId}.${slotKey}`);
        }
        out[slotKey] = asset;
      }
      return out;
    };

    themes[themeId] = {
      themeId,
      packName: THEME_META[themeId].packName,
      vibe: THEME_META[themeId].vibe,
      music: resolveGroup(slots.music),
      sfx: resolveGroup(slots.sfx),
      soundboard: resolveGroup(slots.soundboard),
    };
  }

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    provider: 'Openverse Audio API',
    apiEndpoint: OPENVERSE_API,
    assetCount: Object.keys(curatedAssets).length,
    totalBytes: Object.values(curatedAssets).reduce((sum, a) => sum + (a.bytes || 0), 0),
    themes,
    assets: curatedAssets,
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  writeTypeScriptManifest(manifest);

  console.log(
    `\n=== SUCCESS ===\n` +
      `API calls made: ${apiRequestCount}\n` +
      `Curated assets: ${manifest.assetCount}\n` +
      `Total bundle size: ${(manifest.totalBytes / (1024 * 1024)).toFixed(2)} MB\n` +
      `Manifest written: ${MANIFEST_PATH}\n` +
      `TS loader written: ${TS_MANIFEST_PATH}\n`
  );
}

function writeTypeScriptManifest(manifest) {
  const tsSource = `/**
 * Auto-generated typed audio manifest & loader for QuizLive's 5 themes.
 * Source of truth: client/public/audio/themes/manifest.json
 * Regenerate via: node server/scripts/fetch-openverse-audio.mjs
 */

import type { CustomAudioMap, SoundboardSfxId } from '@shared/types';

export type AudioThemeId =
  | 'pub_tavern'
  | 'pub_arcade'
  | 'pub_chalkboard'
  | 'christmas'
  | 'apple_studio';

export const AUDIO_THEME_IDS: readonly AudioThemeId[] = [
  'pub_tavern',
  'pub_arcade',
  'pub_chalkboard',
  'christmas',
  'apple_studio',
] as const;

export const DEFAULT_AUDIO_THEME_ID: AudioThemeId = 'pub_tavern';

export type MusicPhaseKey = keyof CustomAudioMap;

export type CoreSfxId =
  | 'join'
  | 'reveal_correct'
  | 'reveal_wrong'
  | 'reroll'
  | 'powerup'
  | 'podium_fanfare';

export interface AudioAssetEntry {
  id: string;
  kind: 'music' | 'sfx';
  url: string;
  format: string;
  bytes: number;
  durationMs: number;
  openverseId: string;
  title: string;
  creator: string;
  source: string;
  license: string;
  licenseVersion: string;
  sourceUrl: string;
  foreignLandingUrl: string;
}

export interface ThemeAudioPack {
  themeId: AudioThemeId;
  packName: string;
  vibe: string;
  music: Record<MusicPhaseKey, AudioAssetEntry>;
  sfx: Record<CoreSfxId, AudioAssetEntry>;
  soundboard: Record<SoundboardSfxId, AudioAssetEntry>;
}

export interface ThemeAudioManifest {
  version: number;
  generatedAt: string;
  provider: string;
  apiEndpoint: string;
  assetCount: number;
  totalBytes: number;
  themes: Record<AudioThemeId, ThemeAudioPack>;
  assets: Record<string, AudioAssetEntry>;
}

export const THEME_AUDIO_MANIFEST: ThemeAudioManifest = ${JSON.stringify(manifest, null, 2)};

let runtimeManifestCache: ThemeAudioManifest = THEME_AUDIO_MANIFEST;

export function normalizeAudioThemeId(themeId?: string | null): AudioThemeId {
  if (
    themeId &&
    (AUDIO_THEME_IDS as readonly string[]).includes(themeId)
  ) {
    return themeId as AudioThemeId;
  }
  return DEFAULT_AUDIO_THEME_ID;
}

export function getThemeAudioPack(themeId?: string | null): ThemeAudioPack {
  const id = normalizeAudioThemeId(themeId);
  return runtimeManifestCache.themes[id];
}

export function getThemeMusicAsset(
  themeId: string | undefined | null,
  phase: MusicPhaseKey
): AudioAssetEntry {
  return getThemeAudioPack(themeId).music[phase];
}

export function getThemeCoreSfxAsset(
  themeId: string | undefined | null,
  sfxId: CoreSfxId
): AudioAssetEntry {
  return getThemeAudioPack(themeId).sfx[sfxId];
}

export function getThemeSoundboardAsset(
  themeId: string | undefined | null,
  sfxId: SoundboardSfxId
): AudioAssetEntry {
  return getThemeAudioPack(themeId).soundboard[sfxId];
}

/**
 * Optionally refreshes the runtime manifest from /audio/themes/manifest.json.
 * Falls back cleanly to the statically bundled THEME_AUDIO_MANIFEST.
 */
export async function loadThemeAudioManifest(): Promise<ThemeAudioManifest> {
  if (typeof fetch !== 'function') return runtimeManifestCache;
  try {
    const res = await fetch('/audio/themes/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return runtimeManifestCache;
    const parsed = (await res.json()) as Partial<ThemeAudioManifest>;
    if (parsed && parsed.themes && parsed.assets) {
      runtimeManifestCache = parsed as ThemeAudioManifest;
    }
  } catch {
    // Keep bundled static manifest on offline/dev failure
  }
  return runtimeManifestCache;
}
`;
  fs.mkdirSync(path.dirname(TS_MANIFEST_PATH), { recursive: true });
  fs.writeFileSync(TS_MANIFEST_PATH, tsSource, 'utf8');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
