import { useState } from 'react';
import type {
  Player,
  PlayerPrivatePowerUpState,
  PublicQuestionView,
} from '@shared/types';
import { ModalDialog } from '../ui/ModalDialog';
import { PlayerGridPicker } from './PlayerGridPicker';
import { getThemedPowerUp, useTheme } from '../../theme';
import { playerTactileAudio } from '../../audio/playerTactileAudio';
import { emitPixelFx } from '../../vfx/pixelfx/pixelFxBus';
import { SakugaButton, triggerSakuga } from '../../vfx/sakuga';
import {
  getPlayerSecondaryBtnClass,
  getPlayerSubtleWellClass,
  getSemanticToneClass,
  isOffensivePowerUp,
} from './playerThemeStyles';

interface PowerUpBarProps {
  powerUpState: PlayerPrivatePowerUpState | null;
  question: PublicQuestionView;
  players: Player[];
  currentPlayerId: string;
  hasSubmittedAnswer: boolean;
  disabled?: boolean;
  onActivate: (targetPlayerId?: string) => void;
  onCancel: () => void;
}

export function PowerUpBar({
  powerUpState,
  question,
  players,
  currentPlayerId,
  hasSubmittedAnswer,
  disabled = false,
  onActivate,
  onCancel,
}: PowerUpBarProps) {
  const { themeId, appleColorMode, isLightMode } = useTheme();
  const [pickingTarget, setPickingTarget] = useState(false);

  if (!powerUpState || !powerUpState.enabled || !powerUpState.chosenPowerUp) {
    return null;
  }

  const def = getThemedPowerUp(powerUpState.chosenPowerUp, themeId);

  const isUnsupportedQuestion =
    question.type === 'word_cloud' ||
    ((question.type === 'player_vote' || question.type === 'player_ranking') &&
      question.playerVoteConfig?.scoringMode === 'fun_only');

  const isActiveOnThisQuestion =
    powerUpState.activeOnQuestionId === question.id;

  const fireActivationFx = (shouldTriggerSakugaCenter: boolean) => {
    playerTactileAudio.trigger('powerup', themeId);
    emitPixelFx({
      type: isOffensivePowerUp(def.id) ? 'powerup_attack' : 'powerup_shield',
      surface: 'mobile',
    });
    if (shouldTriggerSakugaCenter) {
      triggerSakuga('powerup', 'center', themeId, appleColorMode, {
        scale: 0.9,
      });
    }
  };

  // Already spent on an earlier question in this round
  if (powerUpState.usedInRound && !isActiveOnThisQuestion) {
    return (
      <div
        className={`rounded-2xl px-3.5 py-2 text-center text-xs font-semibold ${getPlayerSubtleWellClass(
          isLightMode
        )}`}
      >
        ✓ Power-up ({def.icon} {def.name}) al ingezet in deze ronde
      </div>
    );
  }

  // Active on this question
  if (isActiveOnThisQuestion) {
    const targetName = powerUpState.activeTargetPlayerId
      ? players.find((p) => p.id === powerUpState.activeTargetPlayerId)?.name
      : null;

    const canCancel =
      !disabled && !hasSubmittedAnswer && def.id !== 'fifty_fifty';

    return (
      <div
        className={`rounded-2xl border-2 px-3.5 py-2.5 shadow-lg ${
          isLightMode
            ? 'border-purple-600/45 bg-purple-500/12 text-purple-950'
            : 'border-purple-400/70 bg-gradient-to-r from-purple-950/90 via-indigo-950/90 to-theme-surface/90 text-theme-primary'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="shrink-0 text-2xl">{def.icon}</span>
            <div className="min-w-0">
              <div
                className={`text-xs font-extrabold tracking-wide ${
                  isLightMode ? 'text-purple-900' : 'text-purple-200'
                }`}
              >
                {def.name} actief!
              </div>
              <div className="truncate text-xs text-theme-secondary">
                {targetName
                  ? def.id === 'spy_copy'
                    ? `Je lift stiekem mee met ${targetName}`
                    : `Doelwit: ${targetName}`
                  : def.id === 'fifty_fifty'
                  ? 'Hint hieronder bij de vraag zichtbaar!'
                  : def.description}
              </div>
            </div>
          </div>

          {canCancel && (
            <button
              type="button"
              onClick={() => {
                playerTactileAudio.trigger('tap', themeId);
                onCancel();
              }}
              className={`inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition ${getPlayerSecondaryBtnClass(
                isLightMode
              )}`}
            >
              Annuleer
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isUnsupportedQuestion) {
    return null;
  }

  const blockedByAnswered = hasSubmittedAnswer && def.replacesOwnAnswer;

  return (
    <>
      <div
        className={`rounded-2xl border p-3 backdrop-blur-sm ${getSemanticToneClass(
          'power',
          isLightMode
        )}`}
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl ${
                isLightMode ? 'bg-purple-600/12' : 'bg-purple-500/25'
              }`}
            >
              {def.icon}
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold text-theme-primary">
                {def.name}
              </div>
              <div className="truncate text-xs text-theme-secondary">
                {def.description}
              </div>
            </div>
          </div>

          <SakugaButton
            type="button"
            sakugaPreset={def.needsTarget ? 'click' : 'powerup'}
            themeId={themeId}
            appleMode={appleColorMode}
            fxScale={0.85}
            disabled={disabled || blockedByAnswered}
            onClick={() => {
              if (def.needsTarget) {
                playerTactileAudio.trigger('tap', themeId);
                setPickingTarget(true);
              } else {
                fireActivationFx(false);
                onActivate();
              }
            }}
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl px-3.5 py-2 text-xs font-extrabold shadow transition disabled:opacity-40 ${
              isLightMode
                ? 'bg-purple-600 text-white hover:bg-purple-700'
                : 'bg-gradient-to-r from-purple-500 to-fuchsia-600 text-white hover:brightness-110'
            }`}
          >
            ⚡ Zet in
          </SakugaButton>
        </div>
      </div>

      {def.needsTarget && (
        <ModalDialog
          open={pickingTarget}
          onClose={() => setPickingTarget(false)}
          variant="sheet"
          title={`${def.icon} ${def.name} — Kies doelwit`}
        >
          <div className="space-y-3">
            <p className="text-xs font-bold text-theme-secondary">
              {themeId === 'christmas'
                ? 'Kies stiekem 1 familielid als doelwit:'
                : 'Kies stiekem 1 speler als doelwit:'}
            </p>
            <PlayerGridPicker
              players={players}
              excludePlayerId={currentPlayerId}
              mode="single"
              disabled={disabled}
              onSelectSingle={(targetId) => {
                setPickingTarget(false);
                fireActivationFx(true);
                onActivate(targetId);
              }}
              emptyMessage="Er zijn geen andere spelers om te kiezen."
            />
          </div>
        </ModalDialog>
      )}
    </>
  );
}
