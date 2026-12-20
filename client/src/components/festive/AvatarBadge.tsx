import type { PlayerAvatar } from '@shared/types';
import { resolvePresetAvatar, type PresetAvatarDef } from '../../theme/themes';

export type { PresetAvatarDef };

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', string> = {
  xs: 'w-6 h-6 text-xs',
  sm: 'w-8 h-8 text-base',
  md: 'w-11 h-11 text-xl',
  lg: 'w-16 h-16 text-3xl',
  xl: 'w-24 h-24 text-5xl',
};

export function AvatarBadge({
  avatar,
  size = 'md',
  className = '',
  decorative = true,
  label,
}: {
  avatar: PlayerAvatar;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  decorative?: boolean;
  label?: string;
}): JSX.Element {
  const sizeCls = SIZE_CLASSES[size];

  if (
    avatar?.kind === 'drawing' &&
    (avatar.value?.startsWith('data:image/') ||
      avatar.value?.startsWith('/uploads/'))
  ) {
    return (
      <div
        aria-hidden={decorative ? true : undefined}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-festive-night ring-2 ring-festive-gold/60 shadow-md ${sizeCls} ${className}`}
      >
        <img
          src={avatar.value}
          alt={decorative ? '' : label || 'Speler avatar'}
          className="h-full w-full object-cover"
          draggable={false}
        />
      </div>
    );
  }

  // Resolves ANY preset ID across ALL 5 theme packs so mid-game theme switches never break players
  const preset = resolvePresetAvatar(avatar?.value);
  const resolvedLabel = label || preset.label;

  return (
    <div
      style={{ background: preset.bg }}
      aria-hidden={decorative ? true : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : resolvedLabel}
      title={decorative ? undefined : resolvedLabel}
      className={`relative inline-flex shrink-0 select-none items-center justify-center rounded-full ring-2 ring-[var(--border-strong)] shadow-md ${sizeCls} ${className}`}
    >
      <span className="leading-none drop-shadow-sm">{preset.emoji}</span>
    </div>
  );
}
