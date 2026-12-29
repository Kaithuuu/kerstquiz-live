import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { playerTactileAudio } from '../../audio/playerTactileAudio';
import { useTheme } from '../../theme';

export interface PlayerTactileToggleProps {
  /** Show compact text label alongside icon (e.g. on Join screen). */
  showLabel?: boolean;
  className?: string;
}

/**
 * Opt-in phone tactile audio + haptics toggle (default OFF, persisted in localStorage).
 * TV keeps full music & big SFX; phones stay silent unless the player opts in.
 */
export function PlayerTactileToggle({
  showLabel = false,
  className = '',
}: PlayerTactileToggleProps) {
  const { isLightMode } = useTheme();
  const [enabled, setEnabled] = useState<boolean>(() =>
    playerTactileAudio.isEnabled()
  );

  useEffect(() => {
    setEnabled(playerTactileAudio.isEnabled());
    return playerTactileAudio.subscribe(setEnabled);
  }, []);

  const label = enabled ? 'Geluid & trillen: Aan' : 'Geluid & trillen: Uit';

  const handleToggle = () => {
    playerTactileAudio.toggle();
  };

  const activeCls = isLightMode
    ? 'border-theme-accent/45 bg-theme-accent/12 text-theme-accent'
    : 'border-theme-accent/55 bg-theme-accent/20 text-theme-accent';

  const inactiveCls = isLightMode
    ? 'border-black/12 bg-white/75 text-theme-muted hover:text-theme-primary'
    : 'border-[var(--border-subtle)] bg-theme-deep/75 text-theme-muted hover:text-theme-primary';

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={enabled}
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border transition-all active:scale-95 ${
        showLabel ? 'min-h-[44px] px-3 py-1.5 text-sm font-bold' : 'h-11 w-11'
      } ${enabled ? activeCls : inactiveCls} ${className}`}
    >
      {enabled ? (
        <Volume2 aria-hidden="true" className="h-4 w-4 shrink-0" />
      ) : (
        <VolumeX aria-hidden="true" className="h-4 w-4 shrink-0" />
      )}
      {showLabel && (
        <span className="whitespace-nowrap">
          {enabled ? 'Tikgeluid aan' : 'Tikgeluid uit'}
        </span>
      )}
    </button>
  );
}

export default PlayerTactileToggle;
