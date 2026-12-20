import type { CustomAudioMap, SoundboardSfxId } from '@shared/types';
import {
  getThemeAudioPack,
  normalizeAudioThemeId,
  type AudioThemeId,
  type MusicPhaseKey,
} from './themeAudioManifest';

export type MusicKey = MusicPhaseKey;
export type MusicSourceKind = 'custom' | 'openverse' | 'synth';

export interface ActivePhaseAudioSummary {
  phase: MusicKey;
  source: MusicSourceKind;
  title: string;
  creator: string | null;
  provider: string | null;
  url: string | null;
  durationSec: number | null;
}

export interface ActiveSoundboardAssetSummary {
  id: SoundboardSfxId;
  title: string;
  creator: string;
  provider: string;
  url: string;
  durationSec: number;
}

export interface ActiveAudioInfo {
  themeId: AudioThemeId;
  packName: string;
  vibe: string;
  activePhase: MusicKey | null;
  playbackSource: MusicSourceKind | 'idle';
  nowPlayingTitle: string | null;
  nowPlayingCreator: string | null;
  nowPlayingProvider: string | null;
  isPaused: boolean;
  isUrgent: boolean;
  isMuted: boolean;
  volume: number;
  unlocked: boolean;
  phases: Record<MusicKey, ActivePhaseAudioSummary>;
  soundboard: Record<SoundboardSfxId, ActiveSoundboardAssetSummary>;
}

export const MUSIC_PHASES: readonly MusicKey[] = [
  'lobby',
  'question',
  'leaderboard',
  'finale',
] as const;

export const SOUNDBOARD_IDS: readonly SoundboardSfxId[] = [
  'hohoho',
  'airhorn',
  'sad_trombone',
  'drumroll',
  'vine_boom',
  'jingle_bell',
] as const;

function extractFilenameLabel(url: string): string {
  try {
    const clean = url.split('?')[0].split('#')[0];
    const part = clean.substring(clean.lastIndexOf('/') + 1);
    return decodeURIComponent(part) || 'Eigen audiobestand';
  } catch {
    return 'Eigen audiobestand';
  }
}

export function buildThemeAudioSummary(
  themeOverride?: string,
  customAudio?: CustomAudioMap,
  failedMusicUrls?: ReadonlySet<string>
): Pick<ActiveAudioInfo, 'themeId' | 'packName' | 'vibe' | 'phases' | 'soundboard'> {
  const themeId = normalizeAudioThemeId(themeOverride);
  const pack = getThemeAudioPack(themeId);

  const phases = {} as Record<MusicKey, ActivePhaseAudioSummary>;
  for (const phase of MUSIC_PHASES) {
    const customUrl = customAudio?.[phase];
    const themeAsset = pack.music[phase];
    if (customUrl && !failedMusicUrls?.has(customUrl)) {
      phases[phase] = {
        phase,
        source: 'custom',
        title: extractFilenameLabel(customUrl),
        creator: 'Eigen upload',
        provider: 'upload',
        url: customUrl,
        durationSec: null,
      };
    } else if (themeAsset && !failedMusicUrls?.has(themeAsset.url)) {
      phases[phase] = {
        phase,
        source: 'openverse',
        title: themeAsset.title,
        creator: themeAsset.creator,
        provider: themeAsset.source,
        url: themeAsset.url,
        durationSec: Math.round((themeAsset.durationMs / 1000) * 10) / 10,
      };
    } else {
      phases[phase] = {
        phase,
        source: 'synth',
        title: 'Web Audio Synthesizer',
        creator: 'QuizLive',
        provider: 'synth',
        url: null,
        durationSec: null,
      };
    }
  }

  const soundboard = {} as Record<SoundboardSfxId, ActiveSoundboardAssetSummary>;
  for (const sfxId of SOUNDBOARD_IDS) {
    const entry = pack.soundboard[sfxId];
    soundboard[sfxId] = {
      id: sfxId,
      title: entry.title,
      creator: entry.creator,
      provider: entry.source,
      url: entry.url,
      durationSec: Math.round((entry.durationMs / 1000) * 10) / 10,
    };
  }

  return {
    themeId,
    packName: pack.packName,
    vibe: pack.vibe,
    phases,
    soundboard,
  };
}
