import { X } from 'lucide-react';
import type { Player } from '@shared/types';
import { AvatarBadge } from '../festive/AvatarBadge';
import { useTheme } from '../../theme';
import { playerTactileAudio } from '../../audio/playerTactileAudio';
import { SakugaButton } from '../../vfx/sakuga';
import { getPlayerSubtleWellClass } from './playerThemeStyles';

interface PlayerGridPickerProps {
  players: Player[];
  excludePlayerId?: string;
  mode: 'single' | 'top3';
  selectedId?: string | null;
  selectedIds?: string[];
  onSelectSingle?: (playerId: string) => void;
  onChangeTop3?: (playerIds: string[]) => void;
  disabled?: boolean;
  emptyMessage?: string;
}

const MEDALS = ['🥇', '🥈', '🥉'];

export function PlayerGridPicker({
  players,
  excludePlayerId,
  mode,
  selectedId = null,
  selectedIds = [],
  onSelectSingle,
  onChangeTop3,
  disabled = false,
  emptyMessage = 'Nog geen andere spelers beschikbaar.',
}: PlayerGridPickerProps) {
  const { themeId, appleColorMode, isLightMode } = useTheme();
  const candidates = players.filter((p) => p.id !== excludePlayerId);
  const maxSlots = Math.min(3, candidates.length);

  if (candidates.length === 0) {
    return (
      <div
        className={`rounded-2xl p-4 text-center text-sm font-semibold ${getPlayerSubtleWellClass(
          isLightMode
        )}`}
      >
        {emptyMessage}
      </div>
    );
  }

  const handleTapCandidate = (pid: string) => {
    if (disabled) return;
    playerTactileAudio.trigger('select', themeId);
    if (mode === 'single') {
      onSelectSingle?.(pid);
      return;
    }

    const idx = selectedIds.indexOf(pid);
    if (idx !== -1) {
      const next = selectedIds.filter((id) => id !== pid);
      onChangeTop3?.(next);
      return;
    }
    if (selectedIds.length < maxSlots) {
      onChangeTop3?.([...selectedIds, pid]);
    } else {
      // Replace #3 if already full
      onChangeTop3?.([...selectedIds.slice(0, maxSlots - 1), pid]);
    }
  };

  return (
    <div className="space-y-2.5">
      {mode === 'top3' && (
        <div className="space-y-1.5">
          <div
            className={`grid grid-cols-3 gap-1.5 rounded-2xl p-2 ${getPlayerSubtleWellClass(
              isLightMode
            )}`}
          >
            {Array.from({ length: maxSlots }).map((_, slotIdx) => {
              const pid = selectedIds[slotIdx];
              const pickedPlayer = pid
                ? candidates.find((c) => c.id === pid)
                : null;
              return (
                <button
                  key={slotIdx}
                  type="button"
                  disabled={disabled || !pickedPlayer}
                  aria-label={
                    pickedPlayer
                      ? `Verwijder ${pickedPlayer.name} van plaats ${slotIdx + 1}`
                      : `Plaats ${slotIdx + 1} leeg`
                  }
                  onClick={() => {
                    if (!disabled && pid) {
                      playerTactileAudio.trigger('tap', themeId);
                      onChangeTop3?.(selectedIds.filter((id) => id !== pid));
                    }
                  }}
                  className={`flex min-h-[44px] min-w-0 items-center justify-between gap-1 rounded-xl border px-2 py-1 text-left text-sm font-bold transition ${
                    pickedPlayer
                      ? isLightMode
                        ? 'border-theme-accent/45 bg-theme-accent/12 text-theme-primary hover:bg-theme-accent/20'
                        : 'border-theme-accent/55 bg-theme-accent/18 text-theme-primary hover:bg-theme-accent/28'
                      : isLightMode
                      ? 'border-dashed border-black/15 bg-white/60 text-theme-muted'
                      : 'border-dashed border-[var(--border-subtle)] bg-theme-deep/45 text-theme-muted'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="shrink-0 text-base">{MEDALS[slotIdx]}</span>
                    <span className="truncate">
                      {pickedPlayer ? pickedPlayer.name : slotIdx + 1}
                    </span>
                  </span>
                  {pickedPlayer && !disabled && (
                    <X
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-theme-secondary"
                    />
                  )}
                </button>
              );
            })}
          </div>
          {maxSlots > 0 && selectedIds.length >= maxSlots && !disabled && (
            <p className="text-center text-sm font-medium text-theme-muted">
              Tik een gekozen plek om te wissen
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {candidates.map((player) => {
          const singleActive = mode === 'single' && selectedId === player.id;
          const top3Idx = mode === 'top3' ? selectedIds.indexOf(player.id) : -1;
          const isSelected = singleActive || top3Idx !== -1;
          const dimmed =
            disabled &&
            !isSelected &&
            ((mode === 'single' && Boolean(selectedId)) ||
              (mode === 'top3' && selectedIds.length > 0));

          return (
            <SakugaButton
              key={player.id}
              type="button"
              sakugaPreset="select"
              themeId={themeId}
              appleMode={appleColorMode}
              fxScale={0.75}
              disabled={disabled}
              onClick={() => handleTapCandidate(player.id)}
              className={`relative flex min-h-[50px] min-w-0 items-center gap-2 rounded-2xl border px-2.5 py-1.5 text-left transition-colors ${
                isSelected
                  ? isLightMode
                    ? 'border-theme-accent bg-theme-accent/12 ring-2 ring-theme-accent/45 shadow-sm'
                    : 'border-theme-accent bg-theme-accent/20 ring-2 ring-theme-accent/55 shadow-glow'
                  : isLightMode
                  ? 'border-black/12 bg-white/85 hover:border-black/25'
                  : 'border-[var(--border-subtle)] bg-theme-card/85 hover:border-[var(--border-strong)]'
              } ${dimmed ? 'opacity-45' : ''}`}
            >
              <AvatarBadge avatar={player.avatar} size="xs" />
              <span className="min-w-0 flex-1 truncate text-sm font-extrabold text-theme-primary sm:text-sm">
                {player.name}
              </span>
              {singleActive && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-theme-accent text-sm font-black text-theme-on-accent">
                  ✓
                </span>
              )}
              {top3Idx !== -1 && (
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-base ${
                    isLightMode
                      ? 'border-theme-accent/40 bg-white'
                      : 'border-theme-accent/50 bg-theme-deep/90'
                  }`}
                >
                  {MEDALS[top3Idx]}
                </span>
              )}
            </SakugaButton>
          );
        })}
      </div>
    </div>
  );
}
