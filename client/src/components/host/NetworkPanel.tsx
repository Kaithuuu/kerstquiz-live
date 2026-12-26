import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  QrCode,
  ShieldCheck,
  Square,
  Tv,
  Wifi,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { HostGameState, NetworkInfo } from '@shared/types';
import { formatPlayerJoinUrl } from '../../lib/labels';
import { BorderBeam } from '../magic';

interface NetworkPanelProps {
  hostState: HostGameState;
  networkExtra: (NetworkInfo & { isLocalRequest?: boolean }) | null;
  onNetworkUpdated: (info: NetworkInfo) => void;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

export function NetworkPanel({
  hostState,
  networkExtra,
  onNetworkUpdated,
  onNotify,
}: NetworkPanelProps) {
  const [tunnelBusy, setTunnelBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const info: NetworkInfo = {
    ...hostState.networkInfo,
    ...(networkExtra || {}),
    hostPin: networkExtra?.hostPin || hostState.networkInfo.hostPin,
  };

  const playerJoinUrl = formatPlayerJoinUrl(info, window.location.origin);

  const hostBaseOrigin = info.tunnelUrl || info.preferredLocalUrl || window.location.origin;
  const hostRemoteUrl = `${hostBaseOrigin.replace(/\/$/, '')}/host`;

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        setCopiedKey(null);
      }, 1800);
      onNotify?.('Link gekopieerd naar klembord!', 'success');
    } catch {
      onNotify?.('Kopiëren mislukt — selecteer de link handmatig.', 'error');
    }
  };

  const handleToggleTunnel = async () => {
    setTunnelBusy(true);
    try {
      const endpoint = info.tunnelRunning ? '/api/tunnel/stop' : '/api/tunnel/start';
      const resp = await fetch(endpoint, { method: 'POST' });
      const data: NetworkInfo & { error?: string } = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || data.tunnelError || 'Tunnel actie mislukt');
      }
      onNetworkUpdated(data);
      onNotify?.(
        data.tunnelRunning
          ? 'Cloudflare Quick Tunnel gestart!'
          : 'Cloudflare Quick Tunnel gestopt.',
        'success'
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Kon Cloudflare Tunnel niet schakelen.',
        'error'
      );
    } finally {
      setTunnelBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Publieksscherm /tv CTA */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-gold)] bg-theme-surface/95 p-5 shadow-glass">
        <BorderBeam
          size={170}
          duration={13}
          borderWidth={1.4}
          colorFrom="var(--theme-accent)"
          colorTo="rgb(var(--theme-accent-rgb) / 0.25)"
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-theme-primary flex items-center gap-2">
              <Tv className="h-5 w-5 text-theme-accent" aria-hidden="true" />
              <span>Publieksscherm (TV / Beamer)</span>
            </h2>
            <p className="mt-1 text-sm text-theme-secondary">
              Open het publieksscherm op je TV of tweede scherm. Antwoorden en het Spiekbriefje blijven verborgen voor spelers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.open('/tv', '_blank', 'noopener,noreferrer')}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-theme-accent hover:brightness-105 active:scale-[0.98] px-5 py-3.5 text-sm sm:text-base font-extrabold text-theme-on-accent shadow-lg transition"
          >
            <ExternalLink className="h-5 w-5" aria-hidden="true" />
            <span>Open Publieksscherm (/tv)</span>
          </button>
        </div>
      </section>

      {/* Cloudflare Quick Tunnel */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-theme-surface/90 p-4 sm:p-5 shadow-glass">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-sky-300" aria-hidden="true" />
              <h3 className="font-display text-lg font-bold text-white">
                1-Klik Cloudflare Quick Tunnel
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  info.tunnelRunning
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-white/10 text-festive-secondary'
                }`}
              >
                {info.tunnelRunning ? 'Online (HTTPS)' : 'Uitgeschakeld'}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-festive-secondary">
              Handig als gasten op 4G/5G zitten of als het gasten-wifi apparaten onderling afschermt. Geen account nodig!
            </p>
          </div>

          <button
            type="button"
            disabled={tunnelBusy}
            onClick={() => void handleToggleTunnel()}
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition min-w-[190px] ${
              info.tunnelRunning
                ? 'border border-rose-400/50 bg-rose-600/85 hover:bg-rose-500 text-white'
                : 'bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-lg'
            } disabled:opacity-60`}
          >
            {tunnelBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Bezig...</span>
              </>
            ) : info.tunnelRunning ? (
              <>
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Stop Quick Tunnel</span>
              </>
            ) : (
              <>
                <Globe className="h-4 w-4" aria-hidden="true" />
                <span>Start Quick Tunnel</span>
              </>
            )}
          </button>
        </div>

        {info.tunnelUrl && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-400/40 bg-emerald-950/40 p-3.5">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Actieve HTTPS Tunnel URL
              </p>
              <p className="truncate font-mono text-sm sm:text-base font-bold text-white">
                {info.tunnelUrl}
              </p>
            </div>
            <button
              type="button"
              aria-label="Kopieer spelerslink"
              onClick={() => void copyText('tunnel', `${info.tunnelUrl}/play`)}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 hover:bg-emerald-500/30 px-3.5 py-2 text-xs font-bold text-emerald-200"
            >
              {copiedKey === 'tunnel' ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" /> Gekopieerd
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" /> Kopieer spelerslink
                </>
              )}
            </button>
          </div>
        )}

        {info.tunnelError && (
          <div className="mt-3 rounded-xl border border-rose-400/40 bg-rose-950/40 p-3 text-xs sm:text-sm text-rose-200">
            <strong>Tunnel melding:</strong> {info.tunnelError}
          </div>
        )}
      </section>

      {/* QR Codes: Spelers vs Host Remote */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Local Wi-Fi + Player QR */}
        <section className="rounded-2xl border border-white/15 bg-festive-pine/75 p-4 sm:p-5">
          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
            <Wifi className="h-5 w-5 text-emerald-300" aria-hidden="true" />
            <h3 className="font-display text-lg font-bold text-white">
              Spelers verbinden (Wi-Fi / Tunnel)
            </h3>
          </div>

          <div className="mt-4 flex flex-col sm:flex-row items-center gap-5">
            <div className="rounded-2xl bg-white p-3 shadow-lg shrink-0">
              <QRCodeSVG value={playerJoinUrl} size={148} level="M" />
            </div>

            <div className="min-w-0 flex-1 space-y-3 w-full">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-festive-gold">
                  Actieve Spelers-URL
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-black/40 px-2.5 py-1.5 text-xs text-white border border-white/10">
                    {playerJoinUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText('player', playerJoinUrl)}
                    className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 p-2 text-festive-champagne"
                    aria-label="Kopieer spelerslink"
                    title="Kopieer spelerslink"
                  >
                    {copiedKey === 'player' ? (
                      <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-festive-secondary mb-1">
                  Lokale Wi-Fi adressen (poort {info.port}):
                </p>
                {info.localUrls.length === 0 ? (
                  <p className="text-xs text-festive-muted">Geen LAN IP gedetecteerd.</p>
                ) : (
                  <div className="space-y-1">
                    {info.localUrls.map((url) => (
                      <div
                        key={url}
                        className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-2.5 py-1 text-xs font-mono text-festive-champagne"
                      >
                        <span className="truncate">{url}/play</span>
                        <button
                          type="button"
                          aria-label={`Kopieer lokale spelerslink ${url}/play`}
                          onClick={() => void copyText(url, `${url}/play`)}
                          className="text-festive-gold hover:underline shrink-0"
                        >
                          {copiedKey === url ? 'Gekopieerd' : 'Kopieer'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Host Remote QR + 4-digit PIN */}
        <section className="rounded-2xl border border-festive-gold/30 bg-festive-evergreen/90 p-4 sm:p-5">
          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
            <QrCode className="h-5 w-5 text-festive-gold" aria-hidden="true" />
            <h3 className="font-display text-lg font-bold text-festive-gold">
              Host Afstandsbediening (Mobiel / Tablet)
            </h3>
          </div>

          <div className="mt-4 flex flex-col sm:flex-row items-center gap-5">
            <div className="rounded-2xl bg-white p-3 shadow-lg shrink-0">
              <QRCodeSVG value={hostRemoteUrl} size={148} level="M" />
            </div>

            <div className="min-w-0 flex-1 space-y-3 w-full">
              <p className="text-xs sm:text-sm text-festive-secondary">
                Scan deze QR-code met je eigen telefoon of tablet om de quiz als Quizmaster op afstand te besturen (incl. Spiekbriefje!).
              </p>

              <div className="rounded-xl border border-festive-gold/40 bg-black/40 p-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-festive-gold">
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    4-cijferige Host-PIN
                  </span>
                  <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                </div>
                <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.35em] text-white tabular-nums">
                  {info.hostPin || '••••'}
                </p>
                {!info.hostPin && (
                  <p className="mt-1 text-xs text-festive-muted">
                    De Host-PIN wordt om veiligheidsredenen alleen getoond op localhost of na PIN-verificatie.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded-lg bg-black/40 px-2.5 py-1.5 text-xs text-white border border-white/10">
                  {hostRemoteUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('hostRemote', hostRemoteUrl)}
                  className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 p-2 text-festive-champagne"
                  aria-label="Kopieer host-link"
                  title="Kopieer host-link"
                >
                  {copiedKey === 'hostRemote' ? (
                    <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default NetworkPanel;
