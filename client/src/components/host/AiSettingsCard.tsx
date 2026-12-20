import { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AiModelId, AiStatusResponse } from '@shared/types';
import {
  fetchAiStatus,
  testAiConnection,
  updateAiSettings,
} from '../../lib/aiApi';
import { AI_MODEL_LABELS } from '../../lib/labels';

interface AiSettingsCardProps {
  status: AiStatusResponse | null;
  onStatusChange: (next: AiStatusResponse) => void;
  onNotify?: (message: string, level?: 'info' | 'success' | 'error') => void;
}

const MODEL_IDS: AiModelId[] = ['gemini-4-hydrogen', 'gemini-4-neon'];

export function AiSettingsCard({
  status,
  onStatusChange,
  onNotify,
}: AiSettingsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const reactId = useId();
  const apiKeyId = `${reactId}-api-key`;
  const searchId = `${reactId}-search-grounding`;
  const autoGradeId = `${reactId}-auto-grade`;

  useEffect(() => {
    if (status && !status.configured) {
      setExpanded(true);
    }
  }, [status?.configured]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!status) {
      void fetchAiStatus()
        .then(onStatusChange)
        .catch(() => {});
    }
  }, [status, onStatusChange]);

  const handleSaveKey = async () => {
    const trimmed = apiKeyInput.trim();
    if (!trimmed) return;
    setSaving(true);
    setTestResult(null);
    try {
      const updated = await updateAiSettings({ apiKey: trimmed });
      onStatusChange(updated);
      setApiKeyInput('');
      setShowApiKey(false);
      onNotify?.('Gemini API-sleutel veilig opgeslagen op de server.', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Opslaan mislukt.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async () => {
    setSaving(true);
    setTestResult(null);
    try {
      const updated = await updateAiSettings({ apiKey: '' });
      onStatusChange(updated);
      onNotify?.('Opgeslagen API-sleutel gewist.', 'info');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Wissen mislukt.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAiConnection(apiKeyInput.trim() || undefined);
      setTestResult({ ok: true, message: res.message });
      onNotify?.(res.message, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Test mislukt.';
      setTestResult({ ok: false, message: msg });
      onNotify?.(msg, 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleUpdatePrefs = async (patch: {
    defaultModel?: AiModelId;
    defaultUseSearchGrounding?: boolean;
    autoGradeOpenAnswers?: boolean;
  }) => {
    try {
      const updated = await updateAiSettings(patch);
      onStatusChange(updated);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Instelling bijwerken mislukt.',
        'error'
      );
    }
  };

  const configured = Boolean(status?.configured);
  const currentDefaultModel: AiModelId =
    status?.defaultModel ?? 'gemini-4-hydrogen';

  return (
    <section
      aria-label="Gemini AI Instellingen"
      className="rounded-2xl border border-[var(--border-subtle)] bg-festive-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-festive-gold/35 bg-festive-gold/15 text-festive-gold">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-sans text-sm sm:text-base font-bold text-festive-champagne">
                Gemini AI Instellingen
              </h3>
              {configured ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Actief ({status?.maskedKey}) •{' '}
                  {status?.keySource === 'env'
                    ? 'via ENV/.env'
                    : 'lokaal opgeslagen'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-festive-amber/50 bg-festive-amber/15 px-2.5 py-0.5 text-xs font-semibold text-festive-gold">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  API-sleutel vereist
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-festive-muted">
              Sleutel blijft uitsluitend lokaal op jouw server — nooit zichtbaar voor spelers.
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-festive-evergreen px-3 py-1.5 text-xs font-bold text-festive-champagne transition hover:bg-festive-pine"
        >
          {expanded ? (
            <>
              Verberg <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Configureer <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div className="mt-4 space-y-4 border-t border-[var(--border-subtle)] pt-4">
          {/* API Key Input */}
          <div className="space-y-2">
            <label
              htmlFor={apiKeyId}
              className="block text-xs font-bold uppercase tracking-wider text-festive-secondary"
            >
              Gemini API-sleutel (server-side)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex flex-1 items-center">
                <input
                  id={apiKeyId}
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  autoComplete="off"
                  placeholder={
                    configured
                      ? `Huidige sleutel (${status?.maskedKey}) overschrijven...`
                      : 'Plak hier je Gemini API-sleutel (AQ... / AIza...) of gebruik GEMINI_API_KEY'
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-festive-sunken py-2 pl-3 pr-10 text-xs sm:text-sm text-festive-champagne placeholder:text-festive-muted focus:border-festive-gold focus:outline-none"
                />
                <button
                  type="button"
                  aria-pressed={showApiKey}
                  aria-label={
                    showApiKey ? 'Verberg API-sleutel' : 'Toon API-sleutel'
                  }
                  onClick={() => setShowApiKey((prev) => !prev)}
                  className="absolute right-2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-festive-secondary transition hover:bg-festive-pine hover:text-festive-champagne"
                >
                  {showApiKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving || !apiKeyInput.trim()}
                  onClick={() => void handleSaveKey()}
                  className="min-h-[38px] rounded-xl bg-festive-gold px-3.5 py-2 text-xs font-extrabold text-festive-canvas transition hover:brightness-105 disabled:opacity-45"
                >
                  {saving ? 'Opslaan...' : 'Opslaan'}
                </button>
                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTest()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-45"
                >
                  {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Test verbinding
                </button>
                {status?.keySource === 'settings' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleClearKey()}
                    aria-label="Wis lokaal opgeslagen API-sleutel"
                    title="Wis lokaal opgeslagen sleutel"
                    className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-2 text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-45"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            {testResult && (
              <p
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  testResult.ok ? 'text-emerald-200' : 'text-rose-200'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                )}
                {testResult.message}
              </p>
            )}
          </div>

          {/* Model Switch & Toggles */}
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/80 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-festive-gold">
                <Sparkles className="h-3.5 w-3.5" />
                Standaard Gemini Model
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {MODEL_IDS.map((modelId) => {
                  const active = currentDefaultModel === modelId;
                  const meta = AI_MODEL_LABELS[modelId];
                  return (
                    <button
                      key={modelId}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        void handleUpdatePrefs({ defaultModel: modelId })
                      }
                      className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? 'border-festive-gold bg-festive-gold text-festive-canvas font-bold'
                          : 'border-[var(--border-subtle)] bg-festive-evergreen text-festive-champagne font-semibold hover:bg-festive-pine'
                      }`}
                    >
                      <span className="block">{meta.title}</span>
                      <span
                        className={`mt-0.5 block text-xs font-normal ${
                          active ? 'text-festive-canvas/85' : 'text-festive-muted'
                        }`}
                      >
                        {modelId === 'gemini-4-hydrogen' ? 'Gratis & standaard' : 'Betaalde API'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label
              htmlFor={searchId}
              className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/80 p-3 cursor-pointer"
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-festive-reroll">
                  <Search className="h-3.5 w-3.5" />
                  Google Search Feitencheck
                </div>
                <p className="mt-1 text-xs text-festive-secondary">
                  Controleert feiten live met bronnen (alleen betaalde API-tier — uit laten op gratis sleutel).
                </p>
              </div>
              <input
                id={searchId}
                type="checkbox"
                checked={status?.defaultUseSearchGrounding ?? false}
                onChange={(e) =>
                  void handleUpdatePrefs({
                    defaultUseSearchGrounding: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-sky-400 shrink-0"
              />
            </label>

            <label
              htmlFor={autoGradeId}
              className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-festive-sunken/80 p-3 cursor-pointer"
            >
              <div>
                <div className="text-xs font-bold text-festive-gold">
                  Auto AI-nakijkhulp
                </div>
                <p className="mt-1 text-xs text-festive-secondary">
                  Haal automatisch advies op bij open vragen (jij beslist altijd).
                </p>
              </div>
              <input
                id={autoGradeId}
                type="checkbox"
                checked={status?.autoGradeOpenAnswers ?? false}
                onChange={(e) =>
                  void handleUpdatePrefs({
                    autoGradeOpenAnswers: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-amber-400 shrink-0"
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
}
