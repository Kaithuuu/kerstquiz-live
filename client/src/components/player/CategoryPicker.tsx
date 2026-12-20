import { useEffect, useState } from 'react';
import type { ActiveRerollState } from '@shared/types';
import { AvatarBadge } from '../festive/AvatarBadge';
import { useTheme } from '../../theme';
import { playerTactileAudio } from '../../audio/playerTactileAudio';
import { emitPixelFx } from '../../vfx/pixelfx/pixelFxBus';
import { socket } from '../../socket';
import { SakugaButton } from '../../vfx/sakuga';
import {
  getPlayerCardClass,
  getSemanticToneClass,
} from './playerThemeStyles';

interface CategoryPickerProps {
  rerollState: ActiveRerollState;
  isPicker: boolean;
  onPickCategory: (category: string) => Promise<boolean>;
}

const DARK_CATEGORY_GRADIENTS = [
  'from-rose-700/90 via-red-800/90 to-rose-950/90 border-rose-400/60 text-white',
  'from-emerald-700/90 via-teal-800/90 to-emerald-950/90 border-emerald-400/60 text-white',
  'from-amber-600/90 via-orange-700/90 to-amber-950/90 border-amber-300/60 text-white',
  'from-sky-700/90 via-cyan-800/90 to-sky-950/90 border-theme-reroll/60 text-white',
];

const LIGHT_CATEGORY_ACCENTS = [
  'bg-[#FF3B30]',
  'bg-[#34C759]',
  'bg-[#FF9500]',
  'bg-[#007AFF]',
];

export function CategoryPicker({
  rerollState,
  isPicker,
  onPickCategory,
}: CategoryPickerProps) {
  const { themeId, appleColorMode, theme, isLightMode } = useTheme();
  const [pickingCategory, setPickingCategory] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, rerollState.expiresAt - Date.now())
  );

  useEffect(() => {
    setPickingCategory(null);
  }, [rerollState.expiresAt, rerollState.triggeredByPlayerId]);

  useEffect(() => {
    const onDisconnect = () => setPickingCategory(null);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  useEffect(() => {
    const update = () => {
      setRemainingMs(Math.max(0, rerollState.expiresAt - Date.now()));
    };
    update();
    const interval = window.setInterval(update, 100);
    return () => window.clearInterval(interval);
  }, [rerollState.expiresAt]);

  const totalDurationMs = 15000;
  const pct = Math.max(0, Math.min(100, (remainingMs / totalDurationMs) * 100));
  const secondsLeft = Math.ceil(remainingMs / 1000);

  const handleSelect = async (category: string) => {
    if (!isPicker || pickingCategory) return;
    playerTactileAudio.trigger('reroll', themeId);
    emitPixelFx({ type: 'reroll', surface: 'mobile' });
    setPickingCategory(category);
    const ok = await onPickCategory(category);
    if (!ok) {
      setPickingCategory(null);
    }
  };

  return (
    <div
      className={`space-y-4 border-2 border-theme-reroll/45 p-5 ${getPlayerCardClass(
        themeId,
        isLightMode,
        true
      )}`}
    >
      {/* Countdown bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold tracking-wide text-theme-secondary">
          <span>🎲 {theme.copy.rerollTitle}</span>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-extrabold ${getSemanticToneClass(
              'info',
              isLightMode
            )}`}
          >
            {secondsLeft}s
          </span>
        </div>
        <div
          className={`h-2.5 w-full overflow-hidden rounded-full ${
            isLightMode ? 'bg-black/10' : 'bg-black/45'
          }`}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-theme-accent via-theme-accent2 to-theme-reroll transition-all duration-100"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {isPicker ? (
        <div className="space-y-3.5">
          <div className="text-center">
            <h2 className="font-display text-2xl font-extrabold text-theme-accent">
              Kies een nieuwe categorie!
            </h2>
            <p className="mt-1 text-sm text-theme-secondary">
              Tik snel op een categorie voor de vervangende vraag
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {rerollState.categories.map((cat, idx) => {
              const isChosen = pickingCategory === cat;
              const darkStyle =
                DARK_CATEGORY_GRADIENTS[idx % DARK_CATEGORY_GRADIENTS.length];
              const lightDot =
                LIGHT_CATEGORY_ACCENTS[idx % LIGHT_CATEGORY_ACCENTS.length];
              return (
                <SakugaButton
                  key={cat}
                  type="button"
                  sakugaPreset="reroll"
                  themeId={themeId}
                  appleMode={appleColorMode}
                  disabled={Boolean(pickingCategory)}
                  onClick={() => handleSelect(cat)}
                  className={`flex min-h-[78px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 px-4 py-4 text-center font-display text-lg font-extrabold shadow-lg transition-all ${
                    isLightMode
                      ? 'border-black/12 bg-white/92 text-theme-primary hover:border-theme-accent/55 hover:bg-white'
                      : `bg-gradient-to-br ${darkStyle}`
                  } ${
                    isChosen
                      ? 'ring-4 ring-theme-accent border-theme-accent scale-[1.02]'
                      : pickingCategory
                      ? 'opacity-45'
                      : 'hover:brightness-105'
                  }`}
                >
                  {isLightMode && (
                    <span
                      aria-hidden="true"
                      className={`h-3 w-3 shrink-0 rounded-full ${lightDot}`}
                    />
                  )}
                  <span className="break-words">{cat}</span>
                </SakugaButton>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <div className="relative">
            <div className="absolute -inset-2 animate-ping rounded-full bg-theme-reroll/25 motion-reduce:hidden" />
            <AvatarBadge avatar={rerollState.triggeredByAvatar} size="lg" />
          </div>

          <div>
            <h2 className="font-display text-xl font-extrabold text-theme-primary">
              🎲 {rerollState.triggeredByPlayerName} kiest een nieuwe categorie...
            </h2>
            <p className="mt-1 text-sm text-theme-secondary">
              Kosten betaald: {rerollState.costPaid}{' '}
              {rerollState.costPaid === 1 ? 'reroll' : 'rerolls'} • Even geduld!
            </p>
          </div>

          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {rerollState.categories.map((cat) => (
              <span
                key={cat}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${getSemanticToneClass(
                  'info',
                  isLightMode
                )}`}
              >
                {cat}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
