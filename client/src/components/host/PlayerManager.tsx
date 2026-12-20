import { useState } from 'react';
import { Dices, Flame, Minus, Plus, SlidersHorizontal, Trash2, Users } from 'lucide-react';
import type { HostGameState, QuizSettings } from '@shared/types';
import { socket } from '../../socket';
import { NumberTicker } from '../magic';
import { AvatarBadge } from '../festive/AvatarBadge';
import { ConfirmDialog } from '../ui/ModalDialog';
import { QuizSettingsFields } from '../ui/QuizSettingsFields';

interface PlayerManagerProps {
  hostState: HostGameState;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

export function PlayerManager({ hostState, onNotify }: PlayerManagerProps) {
  const [kickTarget, setKickTarget] = useState<{ id: string; name: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const players = [...hostState.players].sort((a, b) => a.rank - b.rank || b.score - a.score);

  const updateSettings = (patch: Partial<QuizSettings>) => {
    socket.emit('host:update_settings', patch, (res) => {
      if (!res?.ok) {
        onNotify?.(res?.error || 'Kon instellingen niet bijwerken.', 'error');
      }
    });
  };

  const adjustScore = (playerId: string, delta: number) => {
    setBusyKey(`score:${playerId}`);
    socket.emit('host:adjust_score', { playerId, delta }, (res) => {
      setBusyKey(null);
      if (!res?.ok) {
        onNotify?.(res?.error || 'Kon score niet aanpassen.', 'error');
      }
    });
  };

  const adjustRerolls = (playerId: string, delta: number) => {
    setBusyKey(`reroll:${playerId}`);
    socket.emit('host:adjust_rerolls', { playerId, delta }, (res) => {
      setBusyKey(null);
      if (!res?.ok) {
        onNotify?.(res?.error || 'Kon rerolls niet aanpassen.', 'error');
      }
    });
  };

  const kickPlayer = (playerId: string) => {
    setBusyKey(`kick:${playerId}`);
    socket.emit('host:kick_player', { playerId }, (res) => {
      setBusyKey(null);
      setKickTarget(null);
      if (!res?.ok) {
        onNotify?.(res?.error || 'Kon speler niet verwijderen.', 'error');
      } else {
        onNotify?.('Speler verwijderd uit de quiz.', 'info');
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Lobby & Spelinstellingen */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/90 p-4 sm:p-5 shadow-glass">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-theme-accent" aria-hidden="true" />
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-theme-primary">
              Spelinstellingen (Live sessie)
            </h2>
          </div>
          {hostState.phase !== 'LOBBY' && (
            <span className="rounded-full bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
              Spel is bezig — wijzigingen gelden direct
            </span>
          )}
        </div>

        <QuizSettingsFields
          settings={hostState.hostSettings}
          onChange={updateSettings}
          mode="live"
          idPrefix="live"
        />
      </section>

      {/* Spelerslijst */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-theme-card/90 p-4 sm:p-5 shadow-glass">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-theme-accent" aria-hidden="true" />
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-theme-primary">
              Spelers (<NumberTicker value={players.length} />)
            </h2>
          </div>
          <span className="text-xs text-theme-secondary tabular-nums">
            <NumberTicker value={players.filter((p) => p.connected).length} className="font-bold text-theme-primary" /> verbonden
          </span>
        </div>

        {players.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/15 bg-black/25 p-8 text-center">
            <p className="text-base font-semibold text-festive-secondary">
              Er zijn nog geen spelers binnengekomen.
            </p>
            <p className="mt-1 text-xs text-festive-muted">
              Deel de QR-code op het TV-scherm of via het tabblad Netwerk.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {players.map((player) => (
              <div
                key={player.id}
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3.5"
              >
                {/* Left: Avatar + Name + Stats */}
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <AvatarBadge avatar={player.avatar} size="md" />
                    <span
                      title={player.connected ? 'Online' : 'Verbinding verbroken'}
                      className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-festive-night ${
                        player.connected ? 'bg-emerald-400' : 'bg-slate-500'
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-festive-gold tabular-nums">
                        #{player.rank}
                      </span>
                      <span className="font-bold text-white truncate">{player.name}</span>
                      {player.streak >= 3 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 border border-orange-400/40 px-2 py-0.5 text-xs font-bold text-orange-300 tabular-nums">
                          <Flame className="h-3 w-3" aria-hidden="true" />
                          {player.streak}
                        </span>
                      )}
                      {!player.connected && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-festive-muted">
                          Offline
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-festive-secondary tabular-nums">
                      <span>
                        Score:{' '}
                        <strong className="font-mono text-festive-gold">{player.score}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        Rerolls:{' '}
                        <span className="inline-flex items-center gap-1 rounded-md border border-festive-reroll/35 bg-festive-reroll/15 px-1.5 py-0.5 font-mono font-bold text-festive-reroll">
                          <Dices className="h-3 w-3" aria-hidden="true" />
                          {player.rerollsLeft}
                        </span>
                      </span>
                      <span>Goed: {player.correctCount}</span>
                    </div>
                  </div>
                </div>

                {/* Right: Live Host Adjustments */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Score -100 / +100 */}
                  <div className="inline-flex items-center rounded-xl border border-white/15 bg-black/40 p-1">
                    <button
                      type="button"
                      disabled={busyKey === `score:${player.id}`}
                      aria-label={`Verlaag score van ${player.name} met 100 punten`}
                      onClick={() => adjustScore(player.id, -100)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20 transition"
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                      100
                    </button>
                    <span className="px-2 text-xs font-mono font-bold text-festive-gold">
                      pt
                    </span>
                    <button
                      type="button"
                      disabled={busyKey === `score:${player.id}`}
                      aria-label={`Verhoog score van ${player.name} met 100 punten`}
                      onClick={() => adjustScore(player.id, 100)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 transition"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      100
                    </button>
                  </div>

                  {/* Rerolls -1 / +1 */}
                  <div className="inline-flex items-center rounded-xl border border-festive-reroll/35 bg-sky-950/40 p-1">
                    <button
                      type="button"
                      disabled={busyKey === `reroll:${player.id}` || player.rerollsLeft <= 0}
                      aria-label={`Neem 1 reroll af van ${player.name}`}
                      onClick={() => adjustRerolls(player.id, -1)}
                      className="min-h-[36px] rounded-lg px-2.5 py-1.5 text-xs font-bold text-sky-100 hover:bg-festive-reroll/20 disabled:opacity-40 transition"
                    >
                      -1
                    </button>
                    <span className="px-1.5 text-xs font-mono font-bold text-festive-reroll">
                      <Dices className="h-3.5 w-3.5 inline" aria-hidden="true" />
                    </span>
                    <button
                      type="button"
                      disabled={busyKey === `reroll:${player.id}`}
                      aria-label={`Geef ${player.name} 1 extra reroll`}
                      onClick={() => adjustRerolls(player.id, 1)}
                      className="min-h-[36px] rounded-lg px-2.5 py-1.5 text-xs font-bold text-sky-100 hover:bg-festive-reroll/20 transition"
                    >
                      +1
                    </button>
                  </div>

                  {/* Kick button */}
                  <button
                    type="button"
                    aria-label={`Verwijder ${player.name} uit de quiz`}
                    onClick={() => setKickTarget({ id: player.id, name: player.name })}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-2 text-xs font-bold text-rose-200 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Kick</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={kickTarget !== null}
        onClose={() => setKickTarget(null)}
        onConfirm={() => {
          if (kickTarget) {
            kickPlayer(kickTarget.id);
          }
        }}
        title={kickTarget ? `${kickTarget.name} verwijderen?` : 'Speler verwijderen?'}
        description={
          kickTarget
            ? `Weet je zeker dat je ${kickTarget.name} uit deze quizsessie wilt verwijderen? De verbinding met hun scherm wordt verbroken.`
            : ''
        }
        confirmLabel="Ja, verwijder speler"
        tone="danger"
        busy={kickTarget !== null && busyKey === `kick:${kickTarget.id}`}
      />
    </div>
  );
}

export default PlayerManager;
