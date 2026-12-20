/**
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
}

export const THEME_AUDIO_MANIFEST: ThemeAudioManifest = {
  "version": 1,
  "generatedAt": "2026-12-07T23:07:05.836Z",
  "provider": "Openverse Audio API",
  "apiEndpoint": "https://api.openverse.org/v1/audio/",
  "assetCount": 55,
  "totalBytes": 18844975,
  "themes": {
    "pub_tavern": {
      "themeId": "pub_tavern",
      "packName": "Pixel-Tavern Pub",
      "vibe": "Warm mahogany tavern jazz, acoustic pub lounge & brass bell charm",
      "music": {
        "lobby": {
          "id": "pub_tavern/music-lobby",
          "kind": "music",
          "url": "/audio/themes/pub_tavern/music-lobby.mp3",
          "format": "mp3",
          "bytes": 532408,
          "durationMs": 21000,
          "openverseId": "99503801-33fe-44ba-aeca-46c32b60e471",
          "title": "Jazz Lounge Hip Hop (loop 1)",
          "creator": "Vicate",
          "source": "jamendo",
          "license": "by-nc-nd",
          "licenseVersion": "3.0",
          "sourceUrl": "https://prod-1.storage.jamendo.com/?trackid=1989394&format=mp32",
          "foreignLandingUrl": "https://www.jamendo.com/track/1989394"
        },
        "question": {
          "id": "pub_tavern/music-question",
          "kind": "music",
          "url": "/audio/themes/pub_tavern/music-question.mp3",
          "format": "mp3",
          "bytes": 701440,
          "durationMs": 30000,
          "openverseId": "97c2d613-688f-4fce-9d6b-18d31ee90961",
          "title": "Jazz Loop Groove",
          "creator": "Matti Paalanen",
          "source": "jamendo",
          "license": "by-nc-nd",
          "licenseVersion": "3.0",
          "sourceUrl": "https://prod-1.storage.jamendo.com/?trackid=1209643&format=mp32",
          "foreignLandingUrl": "https://www.jamendo.com/track/1209643"
        },
        "leaderboard": {
          "id": "pub_tavern/music-leaderboard",
          "kind": "music",
          "url": "/audio/themes/pub_tavern/music-leaderboard.mp3",
          "format": "mp3",
          "bytes": 565248,
          "durationMs": 21000,
          "openverseId": "d17c05bd-11da-4cd6-9832-88f8e5c2c962",
          "title": "Big Band Jazz Intro",
          "creator": "Veaceslav Draganov | Royalty Free Music Licensing",
          "source": "jamendo",
          "license": "by-nc-nd",
          "licenseVersion": "3.0",
          "sourceUrl": "https://prod-1.storage.jamendo.com/?trackid=1720288&format=mp32",
          "foreignLandingUrl": "https://www.jamendo.com/track/1720288"
        },
        "finale": {
          "id": "pub_tavern/music-finale",
          "kind": "music",
          "url": "/audio/themes/pub_tavern/music-finale.mp3",
          "format": "mp3",
          "bytes": 773581,
          "durationMs": 33103,
          "openverseId": "22bd1e22-4905-4d2d-9873-b6e057639b1e",
          "title": "Jazzy Vibes #36 - Loop - Smooth Jazz",
          "creator": "Tri-Tachyon",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/466/466478_3492460-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Tri-Tachyon/sounds/466478"
        }
      },
      "sfx": {
        "join": {
          "id": "pub_tavern/sfx-join",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-join.mp3",
          "format": "mp3",
          "bytes": 53799,
          "durationMs": 2204,
          "openverseId": "a2c1c496-88ca-4929-aae4-cf0596496dfa",
          "title": "12236 small reception push bell.wav",
          "creator": "Robinhood76",
          "source": "freesound",
          "license": "by-nc",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/686/686558_321967-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Robinhood76/sounds/686558"
        },
        "reveal_correct": {
          "id": "pub_tavern/sfx-reveal_correct",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-reveal_correct.mp3",
          "format": "mp3",
          "bytes": 15132,
          "durationMs": 549,
          "openverseId": "ce5c42c0-0dea-48ea-98e1-622cf4d2b369",
          "title": "ding.wav",
          "creator": "mark205",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/580/580649_6952796-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/mark205/sounds/580649"
        },
        "reveal_wrong": {
          "id": "pub_tavern/sfx-reveal_wrong",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-reveal_wrong.mp3",
          "format": "mp3",
          "bytes": 37671,
          "durationMs": 1529,
          "openverseId": "34122497-a530-465e-abbf-542a9fc1757c",
          "title": "buzzer.wav",
          "creator": "hypocore",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/164/164090_2975503-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/hypocore/sounds/164090"
        },
        "reroll": {
          "id": "shared/sfx-reroll",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-reroll.mp3",
          "format": "mp3",
          "bytes": 48192,
          "durationMs": 1876,
          "openverseId": "4a313d5d-4a68-43a8-99fa-e185e9909460",
          "title": "Record Scratch #4",
          "creator": "musicvision31",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/431/431777_817038-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/musicvision31/sounds/431777"
        },
        "powerup": {
          "id": "pub_tavern/sfx-powerup",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-powerup.mp3",
          "format": "mp3",
          "bytes": 34047,
          "durationMs": 1265,
          "openverseId": "4beec0d4-ef0f-4969-beef-f329da2b5538",
          "title": "Fantasy_ui_Button_3.wav",
          "creator": "ZenithInfinitiveStudios",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/376/376745_5968849-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/ZenithInfinitiveStudios/sounds/376745"
        },
        "podium_fanfare": {
          "id": "shared/sfx-podium_fanfare",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-podium_fanfare.mp3",
          "format": "mp3",
          "bytes": 28805,
          "durationMs": 1172,
          "openverseId": "4f22d357-4744-402d-9c38-032043c36fde",
          "title": "Definitely a real trumpet fanfare",
          "creator": "pfranzen",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/254/254049_3482490-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/pfranzen/sounds/254049"
        }
      },
      "soundboard": {
        "hohoho": {
          "id": "pub_tavern/sfx-hohoho",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-hohoho.mp3",
          "format": "mp3",
          "bytes": 100800,
          "durationMs": 4133,
          "openverseId": "546eec8d-9612-4c6e-baf9-da108573a0f3",
          "title": "Cheer 2.wav",
          "creator": "jayfrosting",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/333/333404_5884138-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/jayfrosting/sounds/333404"
        },
        "airhorn": {
          "id": "shared/sfx-airhorn",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-airhorn.mp3",
          "format": "mp3",
          "bytes": 56448,
          "durationMs": 2753,
          "openverseId": "02293712-953a-4f4b-b2e2-b20164acfbe0",
          "title": "Air Horn Hype.wav",
          "creator": "zar.265",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/581/581334_11304525-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/zar.265/sounds/581334"
        },
        "sad_trombone": {
          "id": "shared/sfx-sad_trombone",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-sad_trombone.mp3",
          "format": "mp3",
          "bytes": 120891,
          "durationMs": 5205,
          "openverseId": "8541b72b-f50e-496f-a2bb-5422fdb43258",
          "title": "wah wah sad trombone.wav",
          "creator": "kirbydx",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/175/175409_1326576-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/kirbydx/sounds/175409"
        },
        "drumroll": {
          "id": "shared/sfx-drumroll",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-drumroll.mp3",
          "format": "mp3",
          "bytes": 34650,
          "durationMs": 1470,
          "openverseId": "6041ee61-a363-46a3-ae03-1c5ce7c33485",
          "title": "Snare roll",
          "creator": "lucianodato",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/265/265179_1522435-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/lucianodato/sounds/265179"
        },
        "vine_boom": {
          "id": "shared/sfx-vine_boom",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-vine_boom.mp3",
          "format": "mp3",
          "bytes": 77736,
          "durationMs": 3935,
          "openverseId": "d946174b-650a-4ef5-ba65-2b11686aa732",
          "title": "Bass Impact - Ki_01.mp3",
          "creator": "Kievinay",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/512/512389_3997858-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Kievinay/sounds/512389"
        },
        "jingle_bell": {
          "id": "pub_tavern/sfx-jingle_bell",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-jingle_bell.mp3",
          "format": "mp3",
          "bytes": 20193,
          "durationMs": 925,
          "openverseId": "67206ad0-1202-4b72-9ffd-9880169af352",
          "title": "Desk Bell 1.wav",
          "creator": "NicholasJudy567",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/672/672186_14595554-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/NicholasJudy567/sounds/672186"
        }
      }
    },
    "pub_arcade": {
      "themeId": "pub_arcade",
      "packName": "16-Bit Arcade Show",
      "vibe": "Retro 8-bit/16-bit chiptune synth music & authentic arcade coin/level-up SFX",
      "music": {
        "lobby": {
          "id": "pub_arcade/music-lobby",
          "kind": "music",
          "url": "/audio/themes/pub_arcade/music-lobby.mp3",
          "format": "mp3",
          "bytes": 518121,
          "durationMs": 20950,
          "openverseId": "7a48e8ef-ed35-4e1b-b4aa-4e7868408ef9",
          "title": "Chiptune Loop Episode 04.wav",
          "creator": "orginaljun",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "3.0",
          "sourceUrl": "https://cdn.freesound.org/previews/397/397689_2635357-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/orginaljun/sounds/397689"
        },
        "question": {
          "id": "pub_arcade/music-question",
          "kind": "music",
          "url": "/audio/themes/pub_arcade/music-question.mp3",
          "format": "mp3",
          "bytes": 1424712,
          "durationMs": 64000,
          "openverseId": "297a1107-0c1c-4c43-bb23-3a73abf3c38e",
          "title": "8 bit game loop 003 simple mix 1 long 16 bit 120 bpm.wav",
          "creator": "josefpres",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/653/653714_5674468-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/josefpres/sounds/653714"
        },
        "leaderboard": {
          "id": "pub_arcade/music-leaderboard",
          "kind": "music",
          "url": "/audio/themes/pub_arcade/music-leaderboard.mp3",
          "format": "mp3",
          "bytes": 495034,
          "durationMs": 21428,
          "openverseId": "78690c0e-8815-471b-a840-30fad07cc8ad",
          "title": "Suspense synth 02 (arcade)",
          "creator": "tyops",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/423/423806_3914271-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/tyops/sounds/423806"
        },
        "finale": {
          "id": "pub_arcade/music-finale",
          "kind": "music",
          "url": "/audio/themes/pub_arcade/music-finale.mp3",
          "format": "mp3",
          "bytes": 398858,
          "durationMs": 20781,
          "openverseId": "a3b7cb86-639f-493d-a106-5000b42fa330",
          "title": "8-Bit Bossfight",
          "creator": "Volvion",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/265/265308_4085012-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Volvion/sounds/265308"
        }
      },
      "sfx": {
        "join": {
          "id": "pub_arcade/sfx-join",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-join.mp3",
          "format": "mp3",
          "bytes": 14401,
          "durationMs": 532,
          "openverseId": "40223b18-49f0-42d3-b380-1630124fb6c9",
          "title": "Retro Video Game Coin Pickup",
          "creator": "Daybreaker64",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/543/543357_11910129-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Daybreaker64/sounds/543357"
        },
        "reveal_correct": {
          "id": "pub_arcade/sfx-reveal_correct",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-reveal_correct.mp3",
          "format": "mp3",
          "bytes": 46025,
          "durationMs": 1910,
          "openverseId": "6834952d-5c8f-43aa-a1f6-32778d04d504",
          "title": "8bit powerup",
          "creator": "JavierZumer",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/257/257225_2836758-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/JavierZumer/sounds/257225"
        },
        "reveal_wrong": {
          "id": "pub_arcade/sfx-reveal_wrong",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-reveal_wrong.mp3",
          "format": "mp3",
          "bytes": 53568,
          "durationMs": 1758,
          "openverseId": "a8afdd30-7626-4908-bbab-10a05cdf6752",
          "title": "8-bit Game Over",
          "creator": "Euphrosyyn",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/442/442127_5051822-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Euphrosyyn/sounds/442127"
        },
        "reroll": {
          "id": "pub_arcade/sfx-reroll",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-reroll.mp3",
          "format": "mp3",
          "bytes": 13335,
          "durationMs": 1846,
          "openverseId": "83249f8e-e0d8-44d4-9e9d-b6866454d44c",
          "title": "Simple Chiptune Jingle 1",
          "creator": "AndreWharn",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/501/501207_8807903-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/AndreWharn/sounds/501207"
        },
        "powerup": {
          "id": "pub_arcade/sfx-powerup",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-powerup.mp3",
          "format": "mp3",
          "bytes": 10272,
          "durationMs": 494,
          "openverseId": "c64d057e-b7de-4a77-bfb9-eb56f45ab794",
          "title": "8-bit Powerup1.aif",
          "creator": "timgormly",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "3.0",
          "sourceUrl": "https://cdn.freesound.org/previews/170/170155_2578041-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/timgormly/sounds/170155"
        },
        "podium_fanfare": {
          "id": "pub_arcade/sfx-podium_fanfare",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-podium_fanfare.mp3",
          "format": "mp3",
          "bytes": 14849,
          "durationMs": 1846,
          "openverseId": "3fe57c77-5ac3-4059-9699-a2c64b76f62b",
          "title": "Simple Chiptune Jingle 2",
          "creator": "AndreWharn",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/501/501211_8807903-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/AndreWharn/sounds/501211"
        }
      },
      "soundboard": {
        "hohoho": {
          "id": "pub_arcade/sfx-hohoho",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-hohoho.mp3",
          "format": "mp3",
          "bytes": 24317,
          "durationMs": 961,
          "openverseId": "8cf4dd65-27c2-4ff3-a6bb-75d6f6774f29",
          "title": "SFX_Powerup_04.wav",
          "creator": "jalastram",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/317/317768_3905081-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/jalastram/sounds/317768"
        },
        "airhorn": {
          "id": "shared/sfx-airhorn",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-airhorn.mp3",
          "format": "mp3",
          "bytes": 56448,
          "durationMs": 2753,
          "openverseId": "02293712-953a-4f4b-b2e2-b20164acfbe0",
          "title": "Air Horn Hype.wav",
          "creator": "zar.265",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/581/581334_11304525-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/zar.265/sounds/581334"
        },
        "sad_trombone": {
          "id": "pub_arcade/sfx-sad_trombone",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-sad_trombone.mp3",
          "format": "mp3",
          "bytes": 50615,
          "durationMs": 2000,
          "openverseId": "1f47046d-308e-4445-96f6-9bd07e3cd7bb",
          "title": "Arcade Game Over",
          "creator": "Poligonstudio",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/412/412168_7383104-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Poligonstudio/sounds/412168"
        },
        "drumroll": {
          "id": "shared/sfx-drumroll",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-drumroll.mp3",
          "format": "mp3",
          "bytes": 34650,
          "durationMs": 1470,
          "openverseId": "6041ee61-a363-46a3-ae03-1c5ce7c33485",
          "title": "Snare roll",
          "creator": "lucianodato",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/265/265179_1522435-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/lucianodato/sounds/265179"
        },
        "vine_boom": {
          "id": "shared/sfx-vine_boom",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-vine_boom.mp3",
          "format": "mp3",
          "bytes": 77736,
          "durationMs": 3935,
          "openverseId": "d946174b-650a-4ef5-ba65-2b11686aa732",
          "title": "Bass Impact - Ki_01.mp3",
          "creator": "Kievinay",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/512/512389_3997858-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Kievinay/sounds/512389"
        },
        "jingle_bell": {
          "id": "pub_arcade/sfx-jingle_bell",
          "kind": "sfx",
          "url": "/audio/themes/pub_arcade/sfx-jingle_bell.mp3",
          "format": "mp3",
          "bytes": 14716,
          "durationMs": 517,
          "openverseId": "1383c879-7a07-4664-92b3-e1147add74bb",
          "title": "8Bit Coin Collection",
          "creator": "Duskbreaker",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/641/641273_14130375-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Duskbreaker/sounds/641273"
        }
      }
    },
    "pub_chalkboard": {
      "themeId": "pub_chalkboard",
      "packName": "Chalkboard Pub",
      "vibe": "Cozy folk acoustic guitar, warm pub session & crisp chalkboard chimes",
      "music": {
        "lobby": {
          "id": "pub_chalkboard/music-lobby",
          "kind": "music",
          "url": "/audio/themes/pub_chalkboard/music-lobby.mp3",
          "format": "mp3",
          "bytes": 1387159,
          "durationMs": 59443,
          "openverseId": "022ba3a1-f275-4696-8d8a-2e5a527a6faa",
          "title": "Chill Guitar with Drums - LOOP.wav",
          "creator": "joshuaempyre",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/250/250750_4146089-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/joshuaempyre/sounds/250750"
        },
        "question": {
          "id": "pub_chalkboard/music-question",
          "kind": "music",
          "url": "/audio/themes/pub_chalkboard/music-question.mp3",
          "format": "mp3",
          "bytes": 833904,
          "durationMs": 38319,
          "openverseId": "795da5a7-b63b-43e9-8f50-61b9e2b1a5f0",
          "title": "Lofi Guitar Loop EM 119 BPM(3).wav",
          "creator": "holizna",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/629/629150_12574855-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/holizna/sounds/629150"
        },
        "leaderboard": {
          "id": "pub_chalkboard/music-leaderboard",
          "kind": "music",
          "url": "/audio/themes/pub_chalkboard/music-leaderboard.mp3",
          "format": "mp3",
          "bytes": 526412,
          "durationMs": 21000,
          "openverseId": "dd9fd6e3-fa21-4541-9322-62b2eb37b22f",
          "title": "Happy Acoustic Guitar loop",
          "creator": "Akashic Records",
          "source": "jamendo",
          "license": "by-nc-nd",
          "licenseVersion": "3.0",
          "sourceUrl": "https://prod-1.storage.jamendo.com/?trackid=1964941&format=mp32",
          "foreignLandingUrl": "https://www.jamendo.com/track/1964941"
        },
        "finale": {
          "id": "pub_chalkboard/music-finale",
          "kind": "music",
          "url": "/audio/themes/pub_chalkboard/music-finale.mp3",
          "format": "mp3",
          "bytes": 1066609,
          "durationMs": 45243,
          "openverseId": "fe455876-00af-4246-afe3-98f1b0e964a8",
          "title": "Folk ballad guitar improv.",
          "creator": "EKVelika",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/668/668509_1137749-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/EKVelika/sounds/668509"
        }
      },
      "sfx": {
        "join": {
          "id": "pub_chalkboard/sfx-join",
          "kind": "sfx",
          "url": "/audio/themes/pub_chalkboard/sfx-join.mp3",
          "format": "mp3",
          "bytes": 13671,
          "durationMs": 495,
          "openverseId": "8e6f5008-e9f0-48ce-86e4-f066036fab5e",
          "title": "Sci-Fi Bubble Pop",
          "creator": "paespedro",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/174/174695_1850811-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/paespedro/sounds/174695"
        },
        "reveal_correct": {
          "id": "pub_chalkboard/sfx-reveal_correct",
          "kind": "sfx",
          "url": "/audio/themes/pub_chalkboard/sfx-reveal_correct.mp3",
          "format": "mp3",
          "bytes": 34235,
          "durationMs": 1413,
          "openverseId": "4ec75ed0-2ba6-4220-9083-445c63ea742a",
          "title": "Correct.wav",
          "creator": "bwg2020",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/456/456161_9404388-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/bwg2020/sounds/456161"
        },
        "reveal_wrong": {
          "id": "pub_tavern/sfx-reveal_wrong",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-reveal_wrong.mp3",
          "format": "mp3",
          "bytes": 37671,
          "durationMs": 1529,
          "openverseId": "34122497-a530-465e-abbf-542a9fc1757c",
          "title": "buzzer.wav",
          "creator": "hypocore",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/164/164090_2975503-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/hypocore/sounds/164090"
        },
        "reroll": {
          "id": "shared/sfx-reroll",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-reroll.mp3",
          "format": "mp3",
          "bytes": 48192,
          "durationMs": 1876,
          "openverseId": "4a313d5d-4a68-43a8-99fa-e185e9909460",
          "title": "Record Scratch #4",
          "creator": "musicvision31",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/431/431777_817038-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/musicvision31/sounds/431777"
        },
        "powerup": {
          "id": "pub_tavern/sfx-powerup",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-powerup.mp3",
          "format": "mp3",
          "bytes": 34047,
          "durationMs": 1265,
          "openverseId": "4beec0d4-ef0f-4969-beef-f329da2b5538",
          "title": "Fantasy_ui_Button_3.wav",
          "creator": "ZenithInfinitiveStudios",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/376/376745_5968849-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/ZenithInfinitiveStudios/sounds/376745"
        },
        "podium_fanfare": {
          "id": "shared/sfx-podium_fanfare",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-podium_fanfare.mp3",
          "format": "mp3",
          "bytes": 28805,
          "durationMs": 1172,
          "openverseId": "4f22d357-4744-402d-9c38-032043c36fde",
          "title": "Definitely a real trumpet fanfare",
          "creator": "pfranzen",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/254/254049_3482490-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/pfranzen/sounds/254049"
        }
      },
      "soundboard": {
        "hohoho": {
          "id": "pub_tavern/sfx-hohoho",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-hohoho.mp3",
          "format": "mp3",
          "bytes": 100800,
          "durationMs": 4133,
          "openverseId": "546eec8d-9612-4c6e-baf9-da108573a0f3",
          "title": "Cheer 2.wav",
          "creator": "jayfrosting",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/333/333404_5884138-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/jayfrosting/sounds/333404"
        },
        "airhorn": {
          "id": "shared/sfx-airhorn",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-airhorn.mp3",
          "format": "mp3",
          "bytes": 56448,
          "durationMs": 2753,
          "openverseId": "02293712-953a-4f4b-b2e2-b20164acfbe0",
          "title": "Air Horn Hype.wav",
          "creator": "zar.265",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/581/581334_11304525-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/zar.265/sounds/581334"
        },
        "sad_trombone": {
          "id": "shared/sfx-sad_trombone",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-sad_trombone.mp3",
          "format": "mp3",
          "bytes": 120891,
          "durationMs": 5205,
          "openverseId": "8541b72b-f50e-496f-a2bb-5422fdb43258",
          "title": "wah wah sad trombone.wav",
          "creator": "kirbydx",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/175/175409_1326576-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/kirbydx/sounds/175409"
        },
        "drumroll": {
          "id": "shared/sfx-drumroll",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-drumroll.mp3",
          "format": "mp3",
          "bytes": 34650,
          "durationMs": 1470,
          "openverseId": "6041ee61-a363-46a3-ae03-1c5ce7c33485",
          "title": "Snare roll",
          "creator": "lucianodato",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/265/265179_1522435-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/lucianodato/sounds/265179"
        },
        "vine_boom": {
          "id": "shared/sfx-vine_boom",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-vine_boom.mp3",
          "format": "mp3",
          "bytes": 77736,
          "durationMs": 3935,
          "openverseId": "d946174b-650a-4ef5-ba65-2b11686aa732",
          "title": "Bass Impact - Ki_01.mp3",
          "creator": "Kievinay",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/512/512389_3997858-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Kievinay/sounds/512389"
        },
        "jingle_bell": {
          "id": "pub_tavern/sfx-jingle_bell",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-jingle_bell.mp3",
          "format": "mp3",
          "bytes": 20193,
          "durationMs": 925,
          "openverseId": "67206ad0-1202-4b72-9ffd-9880169af352",
          "title": "Desk Bell 1.wav",
          "creator": "NicholasJudy567",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/672/672186_14595554-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/NicholasJudy567/sounds/672186"
        }
      }
    },
    "christmas": {
      "themeId": "christmas",
      "packName": "Kerst (Storybook)",
      "vibe": "Festive winter melodies, sleigh bells, Santa ho-ho-ho & holiday fanfare",
      "music": {
        "lobby": {
          "id": "christmas/music-lobby",
          "kind": "music",
          "url": "/audio/themes/christmas/music-lobby.mp3",
          "format": "mp3",
          "bytes": 1226987,
          "durationMs": 52500,
          "openverseId": "9485895a-b8a4-4b53-b312-adfe770aff4d",
          "title": "Wonderful Fairytale (loop ver.2)",
          "creator": "AudioCoffee",
          "source": "freesound",
          "license": "by-nc",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/710/710553_15232790-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/AudioCoffee/sounds/710553"
        },
        "question": {
          "id": "christmas/music-question",
          "kind": "music",
          "url": "/audio/themes/christmas/music-question.mp3",
          "format": "mp3",
          "bytes": 454707,
          "durationMs": 17000,
          "openverseId": "1f2fb5f0-0716-4bcc-a04f-87c064caa7c0",
          "title": "Happy Christmas Music (Loop 17sec)",
          "creator": "Scorpiano",
          "source": "jamendo",
          "license": "by-nc-nd",
          "licenseVersion": "3.0",
          "sourceUrl": "https://prod-1.storage.jamendo.com/?trackid=2215971&format=mp32",
          "foreignLandingUrl": "https://www.jamendo.com/track/2215971"
        },
        "leaderboard": {
          "id": "christmas/music-leaderboard",
          "kind": "music",
          "url": "/audio/themes/christmas/music-leaderboard.mp3",
          "format": "mp3",
          "bytes": 396582,
          "durationMs": 16270,
          "openverseId": "0f037c57-ae44-49a2-b8e7-e70e5b7214c2",
          "title": "Christmas loop 1D69",
          "creator": "Setuniman",
          "source": "freesound",
          "license": "by-nc",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/207/207637_2244250-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Setuniman/sounds/207637"
        },
        "finale": {
          "id": "christmas/music-finale",
          "kind": "music",
          "url": "/audio/themes/christmas/music-finale.mp3",
          "format": "mp3",
          "bytes": 2297934,
          "durationMs": 94000,
          "openverseId": "009e29c9-d298-4223-9e2f-38efa1abdb90",
          "title": "Free Christmas Music Orchestral",
          "creator": "Waveloom",
          "source": "jamendo",
          "license": "by-nc-nd",
          "licenseVersion": "3.0",
          "sourceUrl": "https://prod-1.storage.jamendo.com/?trackid=2297977&format=mp32",
          "foreignLandingUrl": "https://www.jamendo.com/track/2297977"
        }
      },
      "sfx": {
        "join": {
          "id": "christmas/sfx-join",
          "kind": "sfx",
          "url": "/audio/themes/christmas/sfx-join.mp3",
          "format": "mp3",
          "bytes": 56987,
          "durationMs": 2600,
          "openverseId": "1d718fd5-ac9a-4be0-9ae4-63740085032a",
          "title": "u_chimes_short1.mp3",
          "creator": "BristolStories",
          "source": "freesound",
          "license": "by-nc",
          "licenseVersion": "3.0",
          "sourceUrl": "https://cdn.freesound.org/previews/51/51713_113976-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/BristolStories/sounds/51713"
        },
        "reveal_correct": {
          "id": "christmas/sfx-reveal_correct",
          "kind": "sfx",
          "url": "/audio/themes/christmas/sfx-reveal_correct.mp3",
          "format": "mp3",
          "bytes": 35589,
          "durationMs": 1413,
          "openverseId": "c5ffad82-0452-41d7-9ebb-58032b14ff60",
          "title": "Correct-2.wav",
          "creator": "bwg2020",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/456/456162_9404388-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/bwg2020/sounds/456162"
        },
        "reveal_wrong": {
          "id": "pub_tavern/sfx-reveal_wrong",
          "kind": "sfx",
          "url": "/audio/themes/pub_tavern/sfx-reveal_wrong.mp3",
          "format": "mp3",
          "bytes": 37671,
          "durationMs": 1529,
          "openverseId": "34122497-a530-465e-abbf-542a9fc1757c",
          "title": "buzzer.wav",
          "creator": "hypocore",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/164/164090_2975503-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/hypocore/sounds/164090"
        },
        "reroll": {
          "id": "shared/sfx-reroll",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-reroll.mp3",
          "format": "mp3",
          "bytes": 48192,
          "durationMs": 1876,
          "openverseId": "4a313d5d-4a68-43a8-99fa-e185e9909460",
          "title": "Record Scratch #4",
          "creator": "musicvision31",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/431/431777_817038-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/musicvision31/sounds/431777"
        },
        "powerup": {
          "id": "christmas/sfx-powerup",
          "kind": "sfx",
          "url": "/audio/themes/christmas/sfx-powerup.mp3",
          "format": "mp3",
          "bytes": 36995,
          "durationMs": 1421,
          "openverseId": "c141d3f4-84d9-4ea7-9bd6-3939e22ac231",
          "title": "Fantasy_ui_Button_6.wav",
          "creator": "ZenithInfinitiveStudios",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/376/376748_5968849-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/ZenithInfinitiveStudios/sounds/376748"
        },
        "podium_fanfare": {
          "id": "shared/sfx-podium_fanfare",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-podium_fanfare.mp3",
          "format": "mp3",
          "bytes": 28805,
          "durationMs": 1172,
          "openverseId": "4f22d357-4744-402d-9c38-032043c36fde",
          "title": "Definitely a real trumpet fanfare",
          "creator": "pfranzen",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/254/254049_3482490-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/pfranzen/sounds/254049"
        }
      },
      "soundboard": {
        "hohoho": {
          "id": "christmas/sfx-hohoho",
          "kind": "sfx",
          "url": "/audio/themes/christmas/sfx-hohoho.mp3",
          "format": "mp3",
          "bytes": 83328,
          "durationMs": 3499,
          "openverseId": "7e158953-831c-47d2-90ac-512ecea19394",
          "title": "So-So Santa 'Ho Ho Ho Ho Merry Christmas Everyone!'",
          "creator": "qubodup",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/209/209412_71257-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/qubodup/sounds/209412"
        },
        "airhorn": {
          "id": "shared/sfx-airhorn",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-airhorn.mp3",
          "format": "mp3",
          "bytes": 56448,
          "durationMs": 2753,
          "openverseId": "02293712-953a-4f4b-b2e2-b20164acfbe0",
          "title": "Air Horn Hype.wav",
          "creator": "zar.265",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/581/581334_11304525-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/zar.265/sounds/581334"
        },
        "sad_trombone": {
          "id": "shared/sfx-sad_trombone",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-sad_trombone.mp3",
          "format": "mp3",
          "bytes": 120891,
          "durationMs": 5205,
          "openverseId": "8541b72b-f50e-496f-a2bb-5422fdb43258",
          "title": "wah wah sad trombone.wav",
          "creator": "kirbydx",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/175/175409_1326576-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/kirbydx/sounds/175409"
        },
        "drumroll": {
          "id": "shared/sfx-drumroll",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-drumroll.mp3",
          "format": "mp3",
          "bytes": 34650,
          "durationMs": 1470,
          "openverseId": "6041ee61-a363-46a3-ae03-1c5ce7c33485",
          "title": "Snare roll",
          "creator": "lucianodato",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/265/265179_1522435-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/lucianodato/sounds/265179"
        },
        "vine_boom": {
          "id": "shared/sfx-vine_boom",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-vine_boom.mp3",
          "format": "mp3",
          "bytes": 77736,
          "durationMs": 3935,
          "openverseId": "d946174b-650a-4ef5-ba65-2b11686aa732",
          "title": "Bass Impact - Ki_01.mp3",
          "creator": "Kievinay",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/512/512389_3997858-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Kievinay/sounds/512389"
        },
        "jingle_bell": {
          "id": "christmas/sfx-jingle_bell",
          "kind": "sfx",
          "url": "/audio/themes/christmas/sfx-jingle_bell.mp3",
          "format": "mp3",
          "bytes": 23808,
          "durationMs": 882,
          "openverseId": "81ded092-1577-4779-8d99-4e4dcb32df1a",
          "title": "Sleigh bells hit",
          "creator": "Selector",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/369/369506_270868-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Selector/sounds/369506"
        }
      }
    },
    "apple_studio": {
      "themeId": "apple_studio",
      "packName": "Apple Studio",
      "vibe": "Clean minimalist ambient electronic grooves, glass chimes & modern UI cues",
      "music": {
        "lobby": {
          "id": "apple_studio/music-lobby",
          "kind": "music",
          "url": "/audio/themes/apple_studio/music-lobby.mp3",
          "format": "mp3",
          "bytes": 1176240,
          "durationMs": 48951,
          "openverseId": "a5ed612b-49a9-46ff-a38f-9984f7bf0471",
          "title": "Electronic Ambient Loop",
          "creator": "tyops",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/484/484301_3914271-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/tyops/sounds/484301"
        },
        "question": {
          "id": "apple_studio/music-question",
          "kind": "music",
          "url": "/audio/themes/apple_studio/music-question.mp3",
          "format": "mp3",
          "bytes": 523433,
          "durationMs": 20571,
          "openverseId": "14682d95-cce9-4247-bd16-d63aebe3289a",
          "title": "Electronic Loop 'Bop'it' - 140bpm",
          "creator": "tukyo.eth",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/625/625530_13092367-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/tukyo.eth/sounds/625530"
        },
        "leaderboard": {
          "id": "apple_studio/music-leaderboard",
          "kind": "music",
          "url": "/audio/themes/apple_studio/music-leaderboard.mp3",
          "format": "mp3",
          "bytes": 761171,
          "durationMs": 32052,
          "openverseId": "b8d2f3dc-d124-434c-998f-64c6f4ac7991",
          "title": "Upbeat Funky Loop - Electronic",
          "creator": "ispeakwaves",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/384/384963_7190944-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/ispeakwaves/sounds/384963"
        },
        "finale": {
          "id": "apple_studio/music-finale",
          "kind": "music",
          "url": "/audio/themes/apple_studio/music-finale.mp3",
          "format": "mp3",
          "bytes": 1348979,
          "durationMs": 55000,
          "openverseId": "3bb1b867-cd9f-4d8b-94c2-91d759253d51",
          "title": "Uplifting Electronic Beats (60 sec)",
          "creator": "Alex Saym",
          "source": "jamendo",
          "license": "by-nc-nd",
          "licenseVersion": "3.0",
          "sourceUrl": "https://prod-1.storage.jamendo.com/?trackid=2065659&format=mp32",
          "foreignLandingUrl": "https://www.jamendo.com/track/2065659"
        }
      },
      "sfx": {
        "join": {
          "id": "apple_studio/sfx-join",
          "kind": "sfx",
          "url": "/audio/themes/apple_studio/sfx-join.mp3",
          "format": "mp3",
          "bytes": 13632,
          "durationMs": 500,
          "openverseId": "778a4c44-67dd-4941-a08c-a427bf27c3ef",
          "title": "Bubble pop",
          "creator": "daalvinz",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/367/367217_1847127-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/daalvinz/sounds/367217"
        },
        "reveal_correct": {
          "id": "apple_studio/sfx-reveal_correct",
          "kind": "sfx",
          "url": "/audio/themes/apple_studio/sfx-reveal_correct.mp3",
          "format": "mp3",
          "bytes": 35520,
          "durationMs": 1483,
          "openverseId": "8397f9af-8f61-4176-a661-df73d5ef5284",
          "title": "2022-01-14-crystal-bell-08.flac",
          "creator": "arseniiv",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/614/614832_1951924-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/arseniiv/sounds/614832"
        },
        "reveal_wrong": {
          "id": "apple_studio/sfx-reveal_wrong",
          "kind": "sfx",
          "url": "/audio/themes/apple_studio/sfx-reveal_wrong.mp3",
          "format": "mp3",
          "bytes": 17630,
          "durationMs": 1005,
          "openverseId": "5c770cf9-111b-4009-9df1-de3445bd93ae",
          "title": "Quiz Show Buzzer 2",
          "creator": "JapanYoshiTheGamer",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/423/423219_2901280-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/JapanYoshiTheGamer/sounds/423219"
        },
        "reroll": {
          "id": "apple_studio/sfx-reroll",
          "kind": "sfx",
          "url": "/audio/themes/apple_studio/sfx-reroll.mp3",
          "format": "mp3",
          "bytes": 53016,
          "durationMs": 2200,
          "openverseId": "97b90e48-7cc2-4221-9bac-86d48c07579a",
          "title": "Whoosh swoosh cloth.wav",
          "creator": "ryusa",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "3.0",
          "sourceUrl": "https://cdn.freesound.org/previews/531/531101_9892063-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/ryusa/sounds/531101"
        },
        "powerup": {
          "id": "apple_studio/sfx-powerup",
          "kind": "sfx",
          "url": "/audio/themes/apple_studio/sfx-powerup.mp3",
          "format": "mp3",
          "bytes": 33312,
          "durationMs": 1379,
          "openverseId": "0f92ddad-9fd7-46a3-92b5-10559d941ab4",
          "title": "2022-01-14-crystal-bell-01.flac",
          "creator": "arseniiv",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/614/614833_1951924-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/arseniiv/sounds/614833"
        },
        "podium_fanfare": {
          "id": "shared/sfx-podium_fanfare",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-podium_fanfare.mp3",
          "format": "mp3",
          "bytes": 28805,
          "durationMs": 1172,
          "openverseId": "4f22d357-4744-402d-9c38-032043c36fde",
          "title": "Definitely a real trumpet fanfare",
          "creator": "pfranzen",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "4.0",
          "sourceUrl": "https://cdn.freesound.org/previews/254/254049_3482490-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/pfranzen/sounds/254049"
        }
      },
      "soundboard": {
        "hohoho": {
          "id": "apple_studio/sfx-hohoho",
          "kind": "sfx",
          "url": "/audio/themes/apple_studio/sfx-hohoho.mp3",
          "format": "mp3",
          "bytes": 91161,
          "durationMs": 3703,
          "openverseId": "d4d056eb-d59d-4152-9a89-60ed93b1436b",
          "title": "small crowd cheering and clapping.wav",
          "creator": "Tomlija",
          "source": "freesound",
          "license": "by",
          "licenseVersion": "3.0",
          "sourceUrl": "https://cdn.freesound.org/previews/99/99634_1163166-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Tomlija/sounds/99634"
        },
        "airhorn": {
          "id": "shared/sfx-airhorn",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-airhorn.mp3",
          "format": "mp3",
          "bytes": 56448,
          "durationMs": 2753,
          "openverseId": "02293712-953a-4f4b-b2e2-b20164acfbe0",
          "title": "Air Horn Hype.wav",
          "creator": "zar.265",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/581/581334_11304525-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/zar.265/sounds/581334"
        },
        "sad_trombone": {
          "id": "shared/sfx-sad_trombone",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-sad_trombone.mp3",
          "format": "mp3",
          "bytes": 120891,
          "durationMs": 5205,
          "openverseId": "8541b72b-f50e-496f-a2bb-5422fdb43258",
          "title": "wah wah sad trombone.wav",
          "creator": "kirbydx",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/175/175409_1326576-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/kirbydx/sounds/175409"
        },
        "drumroll": {
          "id": "shared/sfx-drumroll",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-drumroll.mp3",
          "format": "mp3",
          "bytes": 34650,
          "durationMs": 1470,
          "openverseId": "6041ee61-a363-46a3-ae03-1c5ce7c33485",
          "title": "Snare roll",
          "creator": "lucianodato",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/265/265179_1522435-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/lucianodato/sounds/265179"
        },
        "vine_boom": {
          "id": "shared/sfx-vine_boom",
          "kind": "sfx",
          "url": "/audio/themes/shared/sfx-vine_boom.mp3",
          "format": "mp3",
          "bytes": 77736,
          "durationMs": 3935,
          "openverseId": "d946174b-650a-4ef5-ba65-2b11686aa732",
          "title": "Bass Impact - Ki_01.mp3",
          "creator": "Kievinay",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/512/512389_3997858-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/Kievinay/sounds/512389"
        },
        "jingle_bell": {
          "id": "apple_studio/sfx-jingle_bell",
          "kind": "sfx",
          "url": "/audio/themes/apple_studio/sfx-jingle_bell.mp3",
          "format": "mp3",
          "bytes": 36110,
          "durationMs": 1591,
          "openverseId": "dd1091f6-e08a-4b4d-b35f-5685047df46b",
          "title": "ANI - Wine Glass - Hard",
          "creator": "ani_music",
          "source": "freesound",
          "license": "cc0",
          "licenseVersion": "1.0",
          "sourceUrl": "https://cdn.freesound.org/previews/198/198401_3008343-hq.mp3",
          "foreignLandingUrl": "https://freesound.org/people/ani_music/sounds/198401"
        }
      }
    }
  }
};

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
  return THEME_AUDIO_MANIFEST.themes[id];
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
