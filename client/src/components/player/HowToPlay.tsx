import type { ReactNode } from 'react';
import type { PublicGameState } from '@shared/types';
import { diceLabel } from '../../lib/labels';
import { getThemedPowerUp, useTheme } from '../../theme';
import { ModalDialog } from '../ui/ModalDialog';
import { PlayerTactileToggle } from './PlayerTactileToggle';
import {
  getPlayerPrimaryCtaClass,
  getPlayerSubtleWellClass,
} from './playerThemeStyles';

interface HowToPlayProps {
  open: boolean;
  onClose: () => void;
  settings: PublicGameState['settings'];
}

/** Plain-language rules: opens after joining, and any time via the "?" in the header. */
export function HowToPlay({ open, onClose, settings }: HowToPlayProps) {
  const { themeId, isLightMode } = useTheme();
  const exampleCard = getThemedPowerUp('double_or_nothing', themeId);

  const rule = (icon: string, title: string, text: ReactNode) => (
    <li
      className={`flex items-start gap-2.5 rounded-2xl p-2.5 ${getPlayerSubtleWellClass(
        isLightMode
      )}`}
    >
      <span aria-hidden="true" className="text-2xl leading-none">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-extrabold leading-snug text-theme-accent">
          {title}
        </h2>
        <p className="mt-0.5 text-sm leading-snug text-theme-primary">
          {text}
        </p>
      </div>
    </li>
  );

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Zo werkt de quiz"
      variant="sheet"
    >
      <ul className="space-y-2">
        {rule(
          '👆',
          'Tik op je antwoord',
          <>
            Zie je een knop <strong>Verstuur</strong>? Tik daar dan ook op.
          </>
        )}
        {settings.speedBonusEnabled
          ? rule(
              '⏱️',
              'Snel én goed = meer punten',
              'Hoe sneller je goed antwoordt, hoe meer punten.'
            )
          : rule(
              '⭐',
              'Goed = punten',
              'Neem rustig de tijd: snelheid telt niet extra.'
            )}
        {settings.defaultRerolls > 0 &&
          rule(
            '🎲',
            'Dobbelsteen = andere vraag',
            <>
              Geef <strong>iedereen</strong> een andere vraag ({diceLabel(settings.defaultRerolls)} totaal).
            </>
          )}
        {settings.powerUpsEnabled !== false &&
          rule(
            '⚡',
            'Power-up = extraatje',
            <>
              Kies elke ronde één kaart (zoals {exampleCard.name}) en tik op{' '}
              <strong>Gebruik</strong>.
            </>
          )}
      </ul>

      <button
        type="button"
        onClick={onClose}
        className={`mt-3 w-full min-h-[52px] rounded-2xl px-5 py-3 text-lg font-extrabold ${getPlayerPrimaryCtaClass(
          themeId,
          isLightMode
        )}`}
      >
        Ik snap het!
      </button>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-xs text-theme-secondary">
          Teruglezen? Tik bovenaan op <strong>?</strong>.
        </p>
        <PlayerTactileToggle showLabel />
      </div>
    </ModalDialog>
  );
}
