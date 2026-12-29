import { diceLabel } from '../../lib/labels';
import { memo } from 'react';
import { AnimatePresence, motion, useReducedMotionConfig } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { Globe, Wifi, Users, Sparkles } from 'lucide-react';
import type { Player, PublicGameState } from '@shared/types';
import { formatPlayerJoinUrl, pluralizeNl } from '../../lib/labels';
import { useTheme } from '../../theme';
import {
  BlurFade,
  BorderBeam,
  MagicCard,
  Marquee,
  NumberTicker,
  SparklesText,
} from '../magic';
import { AvatarBadge } from '../festive/AvatarBadge';
import {
  getMagicCardGradientColor,
  getThemeBeamColors,
  getThemeSparkleColors,
  getTvCardClass,
  getTvCopy,
  getTvInsetClass,
  getTvTonePillClass,
} from './tvThemeStyles';

interface TvLobbyProps {
  state: PublicGameState;
}

function PlayerLobbyTile({
  player,
  isLightMode,
  insetClass,
  compact = false,
}: {
  player: Player;
  isLightMode: boolean;
  insetClass: string;
  compact?: boolean;
}) {
  const disconnectedClass = isLightMode
    ? 'border-rose-500/35 bg-rose-50/85 opacity-75'
    : 'border-rose-500/35 bg-rose-950/35 opacity-65';

  return (
    <div
      className={`flex flex-col items-center gap-2 border p-3 text-center shadow-md ${
        compact ? 'w-36 shrink-0 rounded-2xl' : 'rounded-2xl'
      } ${player.connected ? insetClass : disconnectedClass}`}
    >
      <AvatarBadge avatar={player.avatar} size={compact ? 'md' : 'lg'} />
      <div className="w-full truncate text-sm font-bold text-theme-primary">
        {player.name}
      </div>
      <div
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${getTvTonePillClass(
          'sky',
          isLightMode
        )}`}
      >
        <span aria-hidden="true">🎲</span>
        <span>×{player.rerollsLeft}</span>
      </div>
    </div>
  );
}

export const TvLobby = memo(function TvLobby({ state }: TvLobbyProps) {
  const prefersReducedMotion = useReducedMotionConfig();
  const { themeId, theme, isLightMode } = useTheme();
  const tvCopy = getTvCopy(themeId, theme);
  const beamColors = getThemeBeamColors(themeId, isLightMode);
  const sparkleColors = getThemeSparkleColors(themeId, isLightMode);
  const heroCardClass = getTvCardClass(themeId, isLightMode, 'hero');
  const panelCardClass = getTvCardClass(themeId, isLightMode, 'default');
  const insetClass = getTvInsetClass(themeId, isLightMode);

  const joinUrl = formatPlayerJoinUrl(
    state.networkInfo,
    window.location.origin
  );
  const isTunnel = Boolean(state.networkInfo.tunnelUrl);
  const displayTitle =
    state.quizTitle?.trim() || `${theme.brandTitle} — ${theme.brandSubtitle}`;
  const useMarqueeLayout = state.players.length > 12;
  const marqueeSplit = Math.ceil(state.players.length / 2);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col justify-between gap-3 lg:gap-4 overflow-y-auto px-6 py-2 lg:px-10">
      {/* Title Banner */}
      <BlurFade duration={0.45} className="text-center">
        <div
          className={`mb-1.5 inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs sm:text-sm font-bold tracking-wide ${getTvTonePillClass(
            'accent',
            isLightMode
          )}`}
        >
          <span aria-hidden="true">{theme.badgeEmoji}</span>
          <span>{theme.copy.lobbyBadge}</span>
          {themeId !== 'apple_studio' && (
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </div>

        <h1 className="font-display text-3xl font-extrabold tracking-tight text-theme-primary theme-text-glow md:text-5xl lg:text-6xl">
          {themeId === 'apple_studio' || themeId === 'pub_chalkboard' ? (
            displayTitle
          ) : (
            <SparklesText sparklesCount={7} colors={sparkleColors}>
              {displayTitle}
            </SparklesText>
          )}
        </h1>

        <p className="mt-1 text-base text-theme-secondary md:text-lg">
          {theme.copy.lobbySubtitle}
        </p>
      </BlurFade>

      {/* Main Split: QR Join Card + Players Grid */}
      <div className="grid flex-1 grid-cols-1 items-stretch gap-4 lg:gap-5 lg:grid-cols-12">
        {/* Left: Hero QR Code Join Panel */}
        <BlurFade delay={0.08} className="lg:col-span-5 flex">
          <MagicCard
            gradientColor={getMagicCardGradientColor(themeId, isLightMode)}
            className={`relative flex w-full flex-col ${heroCardClass}`}
          >
            <BorderBeam
              size={240}
              duration={12}
              colorFrom={beamColors.from}
              colorTo={beamColors.to}
            />

            <div className="flex h-full flex-col items-center justify-center p-4 text-center md:p-6">
              <div
                className={`mb-3 inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs sm:text-sm font-bold tracking-wide ${getTvTonePillClass(
                  isTunnel ? 'sky' : 'accent',
                  isLightMode
                )}`}
              >
                {isTunnel ? (
                  <Globe className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Wifi className="h-4 w-4" aria-hidden="true" />
                )}
                {isTunnel
                  ? 'Cloudflare Tunnel Actief (Overal Speelbaar)'
                  : 'Lokale Wi-Fi Verbinding'}
              </div>

              <div
                className={`rounded-3xl bg-white p-3.5 ${
                  isLightMode
                    ? 'shadow-[0_12px_32px_rgba(15,23,42,0.12)] ring-1 ring-black/[0.08]'
                    : 'shadow-glow ring-4 ring-theme-accent/45'
                }`}
              >
                <QRCodeSVG
                  value={joinUrl}
                  size={200}
                  bgColor="#FFFFFF"
                  fgColor="#0F172A"
                  level="M"
                  includeMargin={false}
                  className="h-[170px] w-[170px] md:h-[200px] md:w-[200px]"
                />
              </div>

              <div className={`mt-3.5 w-full px-4 py-2.5 ${insetClass}`}>
                <p className="text-xs sm:text-sm font-medium text-theme-muted">
                  Of ga in je browser naar
                </p>
                <p className="mt-0.5 break-all font-mono text-sm font-bold text-theme-accent md:text-base">
                  {joinUrl}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 text-xs sm:text-sm">
                <span
                  className={`rounded-full border px-3 py-1 font-semibold ${getTvTonePillClass(
                    'sky',
                    isLightMode
                  )}`}
                >
                  🎲 {diceLabel(state.settings.defaultRerolls)} per speler
                </span>
                <span
                  className={`rounded-full border px-3 py-1 font-semibold ${getTvTonePillClass(
                    'neutral',
                    isLightMode
                  )}`}
                >
                  ⚡ Snelheidsbonus {state.settings.speedBonusEnabled ? 'Aan' : 'Uit'}
                </span>
              </div>
            </div>
          </MagicCard>
        </BlurFade>

        {/* Right: Joined Players Grid / Marquee */}
        <BlurFade delay={0.14} className="lg:col-span-7 flex">
          <div className={`flex w-full flex-col p-5 md:p-6 ${panelCardClass}`}>
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    isLightMode
                      ? 'bg-[#0071E3]/12 text-[#0071E3]'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold text-theme-primary">
                    Spelers in de Lobby
                  </h2>
                  <p className="text-xs sm:text-sm text-theme-muted">
                    {theme.copy.waitingForHost}
                  </p>
                </div>
              </div>

              <div
                className={`rounded-2xl border px-4 py-2 text-right ${getTvTonePillClass(
                  'accent',
                  isLightMode
                )}`}
              >
                <NumberTicker
                  value={state.players.length}
                  className="text-2xl font-extrabold"
                />
                <span className="ml-1.5 text-sm font-semibold text-theme-secondary">
                  {pluralizeNl(state.players.length, 'speler', 'spelers')}
                </span>
              </div>
            </div>

            {state.players.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                <motion.div
                  animate={
                    prefersReducedMotion ? undefined : { scale: [1, 1.08, 1] }
                  }
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : { duration: 2.2, repeat: Infinity }
                  }
                  className="mb-4 text-6xl"
                  aria-hidden="true"
                >
                  {theme.badgeEmoji}
                </motion.div>
                <p className="text-xl font-semibold text-theme-primary">
                  Nog niemand ingecheckt!
                </p>
                <p className="mt-1 max-w-md text-sm text-theme-muted">
                  {tvCopy.emptyLobbyHint}
                </p>
              </div>
            ) : useMarqueeLayout ? (
              <div className="flex flex-1 flex-col justify-center gap-3 overflow-hidden">
                <Marquee repeat={2} durationSec={28} pauseOnHover gap="0.75rem">
                  {state.players.slice(0, marqueeSplit).map((player) => (
                    <PlayerLobbyTile
                      key={player.id}
                      player={player}
                      isLightMode={isLightMode}
                      insetClass={insetClass}
                      compact
                    />
                  ))}
                </Marquee>
                <Marquee repeat={2} reverse durationSec={32} pauseOnHover gap="0.75rem">
                  {state.players.slice(marqueeSplit).map((player) => (
                    <PlayerLobbyTile
                      key={player.id}
                      player={player}
                      isLightMode={isLightMode}
                      insetClass={insetClass}
                      compact
                    />
                  ))}
                </Marquee>
              </div>
            ) : (
              <div className="grid max-h-[26.875rem] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                <AnimatePresence mode="popLayout">
                  {state.players.map((player) => (
                    <motion.div
                      key={player.id}
                      layout={!prefersReducedMotion}
                      initial={{ opacity: 0, scale: 0.55, y: 20 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.65 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                    >
                      <PlayerLobbyTile
                        player={player}
                        isLightMode={isLightMode}
                        insetClass={insetClass}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </BlurFade>
      </div>
    </div>
  );
});
