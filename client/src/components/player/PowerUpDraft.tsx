import type {
  PlayerPrivatePowerUpState,
  PowerUpId,
} from '@shared/types';
import { getThemedPowerUp, useTheme } from '../../theme';
import { playerTactileAudio } from '../../audio/playerTactileAudio';
import { emitPixelFx } from '../../vfx/pixelfx/pixelFxBus';
import { SakugaButton } from '../../vfx/sakuga';
import {
  getPlayerCardClass,
  getSemanticToneClass,
  isOffensivePowerUp,
} from './playerThemeStyles';

interface PowerUpDraftProps {
  powerUpState: PlayerPrivatePowerUpState;
  onPick: (choice: PowerUpId | 'random') => void;
  busy?: boolean;
}

export function PowerUpDraft({
  powerUpState,
  onPick,
  busy = false,
}: PowerUpDraftProps) {
  const { themeId, appleColorMode, theme, isLightMode } = useTheme();

  if (!powerUpState.enabled) return null;

  const chosenDef = powerUpState.chosenPowerUp
    ? getThemedPowerUp(powerUpState.chosenPowerUp, themeId)
    : null;

  const handleChoose = (choice: PowerUpId | 'random') => {
    playerTactileAudio.trigger('powerup', themeId);
    emitPixelFx({
      type: isOffensivePowerUp(choice) ? 'powerup_attack' : 'powerup_shield',
      surface: 'mobile',
    });
    onPick(choice);
  };

  if (chosenDef) {
    return (
      <div
        className={`border-2 border-theme-accent/60 p-5 text-center ${getPlayerCardClass(
          themeId,
          isLightMode,
          true
        )}`}
      >
        <div
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-extrabold tracking-wide ${getSemanticToneClass(
            'success',
            isLightMode
          )}`}
        >
          🔒 Geheime power-up gekozen
        </div>
        <div className="mt-3 text-4xl">{chosenDef.icon}</div>
        <h3 className="mt-1.5 font-display text-xl font-extrabold text-theme-accent">
          {chosenDef.name}
          {powerUpState.wasRandomPick && (
            <span
              className={`ml-2 inline-block rounded-full border px-2 py-0.5 text-sm font-bold align-middle ${getSemanticToneClass(
                'power',
                isLightMode
              )}`}
            >
              🎲 Verrassing!
            </span>
          )}
        </h3>
        <p className="mt-1 text-base leading-relaxed text-theme-secondary">
          {chosenDef.description}
        </p>
        <p className="mt-2.5 text-sm font-semibold text-theme-secondary">
          Je ziet deze kaart straks bij elke vraag. Tik op Gebruik wanneer jij
          wilt. Dat kan één keer deze ronde.
        </p>
      </div>
    );
  }

  const options = powerUpState.draftOptions.map((id) =>
    getThemedPowerUp(id, themeId)
  );

  return (
    <div
      className={`space-y-3 p-4 ${getPlayerCardClass(
        themeId,
        isLightMode,
        true
      )}`}
    >
      <div className="text-center">
        <span
          className={`inline-block rounded-full border px-3 py-1 text-sm font-extrabold tracking-wide ${getSemanticToneClass(
            'power',
            isLightMode
          )}`}
        >
          ⚡ {theme.copy.powerUpTitle}
        </span>
        <p className="mt-1.5 text-base text-theme-secondary">
          Kies 1 kaart voor deze ronde. Niemand ziet wat jij kiest.
        </p>
      </div>

      <div className="space-y-2">
        {options.map((card) => (
          <SakugaButton
            key={card.id}
            type="button"
            sakugaPreset="powerup"
            themeId={themeId}
            appleMode={appleColorMode}
            fxScale={0.85}
            disabled={busy}
            onClick={() => handleChoose(card.id)}
            className={`flex min-h-[54px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-50 ${
              isLightMode
                ? 'border-black/12 bg-white/88 shadow-sm hover:border-theme-accent/60 hover:bg-white'
                : 'border-[var(--border-subtle)] bg-theme-deep/80 hover:border-theme-accent/60 hover:bg-theme-elevated/80'
            }`}
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl ${
                isLightMode ? 'bg-theme-accent/10' : 'bg-theme-elevated/80'
              }`}
            >
              {card.icon}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-base font-extrabold text-theme-accent">
                {card.name}
              </div>
              <div className="text-sm leading-snug text-theme-secondary">
                {card.description}
              </div>
            </div>
          </SakugaButton>
        ))}

        {powerUpState.draftMode !== 'all_7' && (
          <SakugaButton
            type="button"
            sakugaPreset="powerup"
            themeId={themeId}
            appleMode={appleColorMode}
            fxScale={0.85}
            disabled={busy}
            onClick={() => handleChoose('random')}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-3 text-sm font-extrabold transition-colors disabled:opacity-50 ${getSemanticToneClass(
              'power',
              isLightMode
            )}`}
          >
            <span className="text-base">🎲</span>
            <span>Verrassing! Kies er één voor mij</span>
          </SakugaButton>
        )}
      </div>
    </div>
  );
}
