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
      className={`flex gap-3 rounded-2xl p-3.5 ${getPlayerSubtleWellClass(
        isLightMode
      )}`}
    >
      <span aria-hidden="true" className="text-3xl leading-none">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-extrabold leading-snug text-theme-accent">
          {title}
        </h2>
        <p className="mt-0.5 text-base leading-snug text-theme-primary">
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
      <ul className="space-y-2.5">
        {rule(
          '👆',
          'Tik op je antwoord',
          <>
            De vraag staat op de TV én op je telefoon. Zie je een knop{' '}
            <strong>Verstuur</strong>? Tik daar dan ook op.
          </>
        )}
        {settings.speedBonusEnabled
          ? rule(
              '⏱️',
              'Snel én goed = meer punten',
              'Hoe sneller je goed antwoordt, hoe meer punten je krijgt.'
            )
          : rule(
              '⭐',
              'Goed = punten',
              'Neem rustig de tijd: sneller antwoorden levert niets extra’s op.'
            )}
        {settings.defaultRerolls > 0 &&
          rule(
            '🎲',
            'Dobbelsteen = andere vraag',
            <>
              Vraag niks voor jou? Geef <strong>iedereen</strong> een andere. Je
              krijgt {diceLabel(settings.defaultRerolls)} voor de hele quiz.
            </>
          )}
        {settings.powerUpsEnabled !== false &&
          rule(
            '⚡',
            'Power-up = geheim extraatje',
            <>
              Kies elke ronde één kaart, zoals {exampleCard.name}. Tik bij een
              vraag op <strong>Gebruik</strong>. Dat kan één keer per ronde.
            </>
          )}
      </ul>

      <button
        type="button"
        onClick={onClose}
        className={`mt-3 w-full min-h-[56px] rounded-2xl px-5 py-3 text-lg font-extrabold ${getPlayerPrimaryCtaClass(
          themeId,
          isLightMode
        )}`}
      >
        Ik snap het!
      </button>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-sm text-theme-secondary">
          Nog eens lezen? Tik bovenaan op het vraagteken.
        </p>
        <PlayerTactileToggle showLabel />
      </div>
    </ModalDialog>
  );
}
