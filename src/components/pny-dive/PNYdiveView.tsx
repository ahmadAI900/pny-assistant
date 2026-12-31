/**
 * The PNYdive screen: start and stop our DeskDive fork and say what it may do.
 *
 * No new design here - the app's own panels, type and controls. The HUD itself
 * is PNYdive's own overlay; this screen only owns the process and the settings
 * it starts with.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Monitor, Play, ShieldCheck, Square } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { ModalActions, ModalButton } from '../ui/ModalActions'
import {
  PNYDIVE_DEFAULT_MODEL, PNYDIVE_MODEL_HINT,   PNYDIVE_OPENCODE_ENDPOINT, PNYDIVE_OPENCODE_HINT,
  PNYDIVE_OPENROUTER_ENDPOINT, PNYDIVE_OPENROUTER_HINT,
  pnyDiveStart, pnyDiveStatus, pnyDiveStop, type PnyDiveProvider,
} from '../../api/pny-dive'
import { usePnyDiveStore } from '../../stores/pnyDiveStore'
import { useProviderStore } from '../../stores/providerStore'
import { useUIStore } from '../../stores/uiStore'
import { hostnameOf } from '../../api/backend'
import { detailOf } from '../../lib/error-text'

/** How often the screen asks whether the HUD session is still alive (the user
 *  can end it with Escape twice, or the model can stop it). */
const STATUS_POLL_MS = 5_000

type HostedProvider = Exclude<PnyDiveProvider, 'local'>

/** What each brain is called, and where it listens. */
const PROVIDER_LABEL: Record<PnyDiveProvider, string> = {
  local: 'Local (Ollama)',
  openrouter: 'OpenRouter',
  opencode: 'OpenCode Zen',
}
const HOSTED_ENDPOINT: Record<HostedProvider, string> = {
  openrouter: PNYDIVE_OPENROUTER_ENDPOINT,
  opencode: PNYDIVE_OPENCODE_ENDPOINT,
}
/** The host a saved key belongs to, whatever path the entry was given. */
const HOSTED_HOST: Record<HostedProvider, string> = {
  openrouter: 'openrouter.ai',
  opencode: 'opencode.ai',
}
const MODEL_PLACEHOLDER: Record<PnyDiveProvider, string> = {
  local: 'qwen3-vl:8b',
  openrouter: 'vendor/name',
  opencode: 'nemotron-3.5-super-vl-free',
}
const PROVIDER_HINT: Record<PnyDiveProvider, string> = {
  local: PNYDIVE_MODEL_HINT,
  openrouter: PNYDIVE_OPENROUTER_HINT,
  opencode: PNYDIVE_OPENCODE_HINT,
}

/**
 * The key the provider store holds for a hosted brain. It lives either in the
 * shared `openai` slot (when that slot serves the provider) or in one extra
 * entry - and an entry's vault name is dynamic, which is why Rust gets the key
 * from here instead of looking it up itself.
 */
function hostedKey(provider: HostedProvider): string {
  const st = useProviderStore.getState()
  // By host, not by full address: the entry may have been saved with the
  // catalogue's /inference/openai/v1 path, or with no path at all.
  const host = HOSTED_HOST[provider]
  const matches = (url?: string) => !!url && hostnameOf(url) === host
  if (matches(st.providers.openai?.baseUrl)) {
    return st.getProviderApiKey('openai')
  }
  const entry = st.openaiEntries.find((e) => matches(e.baseUrl))
  return entry?.entryId ? st.getOpenAIEntryApiKey(entry.entryId) : ''
}

export function PNYdiveView() {
  const enabled = usePnyDiveStore((s) => s.enabled)
  const provider = usePnyDiveStore((s) => s.provider)
  const model = usePnyDiveStore((s) => s.model)
  const endpoint = usePnyDiveStore((s) => s.endpoint)
  const consentAt = usePnyDiveStore((s) => s.consentAt)
  const setEnabled = usePnyDiveStore((s) => s.setEnabled)
  const setProvider = usePnyDiveStore((s) => s.setProvider)
  const setModel = usePnyDiveStore((s) => s.setModel)
  const setEndpoint = usePnyDiveStore((s) => s.setEndpoint)
  const giveConsent = usePnyDiveStore((s) => s.giveConsent)

  const [running, setRunning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [askConsent, setAskConsent] = useState(false)
  const startedOnce = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const status = await pnyDiveStatus()
      setRunning(status.running)
      return status.running
    } catch {
      return false
    }
  }, [])

  const start = useCallback(async () => {
    const hosted = provider !== 'local'
    const key = hosted ? hostedKey(provider) : ''
    if (hosted && !key) {
      setError(`No ${PROVIDER_LABEL[provider]} key is saved. Add one in Settings > Providers.`)
      setEnabled(false)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const status = await pnyDiveStart(
        provider,
        model,
        hosted ? HOSTED_ENDPOINT[provider] : endpoint,
        key,
      )
      setRunning(status.running)
      setEnabled(true)
    } catch (e) {
      setError(detailOf(e) || 'PNYdive did not start.')
      setEnabled(false)
    } finally {
      setBusy(false)
    }
  }, [provider, model, endpoint, setEnabled])

  /** Switching the brain: the model names of the providers do not overlap,
   *  so a default that belongs to another one is cleared honestly. */
  const switchProvider = (next: PnyDiveProvider) => {
    if (running || next === provider) return
    setProvider(next)
    if (next !== 'local' && model === PNYDIVE_DEFAULT_MODEL) setModel('')
    if (next === 'local' && !model.trim()) setModel(PNYDIVE_DEFAULT_MODEL)
  }

  const stop = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      await pnyDiveStop()
      setRunning(false)
      setEnabled(false)
    } catch (e) {
      setError(detailOf(e) || 'PNYdive did not stop.')
    } finally {
      setBusy(false)
    }
  }, [setEnabled])

  // Coming back to the screen with the switch on starts the session once.
  useEffect(() => {
    void (async () => {
      const alive = await refresh()
      if (!alive && enabled && consentAt && !startedOnce.current) {
        startedOnce.current = true
        await start()
      }
    })()
  }, [enabled, consentAt, refresh, start])

  useEffect(() => {
    const timer = setInterval(() => { void refresh() }, STATUS_POLL_MS)
    return () => clearInterval(timer)
  }, [refresh])

  const toggle = () => {
    if (busy) return
    if (running) { void stop(); return }
    if (!consentAt) { setAskConsent(true); return }
    void start()
  }

  return (
    <div className="h-full overflow-y-auto scrollbar-thin" data-testid="pny-dive-view">
      <div className="max-w-2xl mx-auto p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Monitor size={16} className="text-pny-accent" />
          <h1 className="text-base font-semibold text-gray-900 dark:text-white">PNYdive</h1>
          <span
            data-testid="pny-dive-status"
            className={`t-micro px-1.5 py-0.5 rounded ${running
              ? 'bg-green-500/10 text-green-700 dark:text-green-400'
              : 'bg-white/5 text-gray-500'}`}
          >
            {running ? 'Running' : 'Stopped'}
          </span>
        </div>

        <p className="text-xs text-gray-500 leading-relaxed">
          Computer control for this desktop: PNYdive sees the screen and moves the mouse and
          keyboard for you. The HUD shows what it does. This is our build of DeskDive, driven
          by a model on this machine.
        </p>

        <div className="rounded-lg border border-white/8 bg-white/[0.02] p-4 space-y-3">
          <div className="space-y-1">
            <span className="t-micro uppercase tracking-wide text-gray-500">Brain</span>
            <div className="flex items-center gap-1 p-0.5 rounded bg-white/5 border border-white/8 w-fit" role="group" aria-label="Brain provider">
              {(['local', 'openrouter', 'opencode'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => switchProvider(p)}
                  disabled={running}
                  aria-pressed={provider === p}
                  className={`px-2 py-0.5 rounded text-[0.6rem] transition-colors disabled:opacity-50 ${provider === p
                    ? 'bg-white/10 text-gray-900 dark:text-white'
                    : 'text-gray-500 hover:text-gray-300'}`}
                >
                  {PROVIDER_LABEL[p]}
                </button>
              ))}
            </div>
          </div>
          <label className="block space-y-1">
            <span className="t-micro uppercase tracking-wide text-gray-500">Model</span>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              disabled={running}
              spellCheck={false}
              placeholder={MODEL_PLACEHOLDER[provider]}
              className="w-full px-2 py-1 rounded bg-white/5 border border-white/8 text-[0.7rem] text-gray-300 font-mono focus:outline-none focus:border-pny-accent/50"
            />
          </label>
          {provider === 'local' ? (
            <label className="block space-y-1">
              <span className="t-micro uppercase tracking-wide text-gray-500">Model address (OpenAI-compatible)</span>
              <input
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                disabled={running}
                spellCheck={false}
                className="w-full px-2 py-1 rounded bg-white/5 border border-white/8 text-[0.7rem] text-gray-300 font-mono focus:outline-none focus:border-pny-accent/50"
              />
            </label>
          ) : (
            <div className="space-y-1">
              <span className="t-micro uppercase tracking-wide text-gray-500">Model address</span>
              <p className="t-mono text-[0.7rem] text-gray-400">{HOSTED_ENDPOINT[provider as HostedProvider]}</p>
            </div>
          )}
          <p className="text-[0.55rem] text-gray-600 leading-snug">
            {PROVIDER_HINT[provider]}
          </p>
        </div>

        <div className="rounded-lg border border-white/8 bg-white/[0.02] p-4 space-y-1.5">
          <div className="text-xs font-medium text-gray-700 dark:text-gray-200">If it stops answering or does nothing</div>
          <ul className="list-disc pl-4 text-[0.65rem] text-gray-500 space-y-1 leading-snug">
            <li>Ollama must be running (<span className="t-mono">ollama serve</span>) with the model you named.</li>
            <li>A full screenshot needs a model with more than 4096 tokens of context, or the HUD reports HTTP 400.</li>
            <li>Small vision models sometimes write a tool call the server cannot parse; the HUD then says "Invalid model response". Try another vision model.</li>
            <li>Log: <span className="t-mono">%APPDATA%\com.pny.assistant\pnydive\pnydive.log</span></li>
          </ul>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2 text-[0.65rem] text-red-500 dark:text-red-400 leading-snug">
            <span className="flex-1">{error}</span>
            {error.includes('Settings > Providers') && (
              <button
                onClick={() => useUIStore.getState().openSettingsAt({ tab: 'backends' })}
                className="shrink-0 text-pny-accent underline underline-offset-2"
              >
                Open settings
              </button>
            )}
          </div>
        )}

        <button
          onClick={toggle}
          disabled={busy}
          data-testid="pny-dive-toggle"
          className={`flex items-center gap-2 px-3 py-1.5 rounded text-[0.7rem] font-medium transition-colors ${running
            ? 'bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-300 hover:bg-red-500/15'
            : 'bg-pny-accent/10 border border-pny-accent/25 text-pny-accent hover:bg-pny-accent/15'} disabled:opacity-50`}
        >
          {busy ? <Loader2 size={11} className="animate-spin" /> : running ? <Square size={11} /> : <Play size={11} />}
          {busy ? 'Working…' : running ? 'Stop PNYdive' : 'Start PNYdive'}
        </button>

        <div className="rounded-lg border border-white/8 bg-white/[0.02] p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-200">
            <ShieldCheck size={12} className="text-pny-accent" /> What it may do
          </div>
          <ul className="list-disc pl-4 text-[0.65rem] text-gray-500 space-y-1 leading-snug">
            <li>It stays off until you start it, and the HUD shows while it runs.</li>
            <li>Destructive clicks wait for a local Confirm button that you yourself must click.</li>
            <li>Moving the mouse or pressing a key pauses it; Escape twice or the HUD's Stop ends it.</li>
            <li>The model you name above runs on this machine; the default address is local.</li>
          </ul>
        </div>
      </div>

      <Modal open={askConsent} onClose={() => setAskConsent(false)} title="Let PNYdive control this desktop?">
        <div className="space-y-3">
          <p className="text-[12px] text-gray-400 leading-relaxed">
            PNYdive can see your screen and move the mouse and keyboard while it runs. Your chats,
            files and models are not changed by it; it does what you ask, in the apps you show it.
          </p>
          <p className="text-[12px] text-gray-400 leading-relaxed">
            You can pause it by touching the mouse or keyboard, and end it with Escape twice.
          </p>
          <ModalActions>
            <ModalButton variant="quiet" onClick={() => setAskConsent(false)}>Cancel</ModalButton>
            <ModalButton
              variant="primary"
              onClick={() => {
                giveConsent(Date.now())
                setAskConsent(false)
                void start()
              }}
            >
              Allow and start
            </ModalButton>
          </ModalActions>
        </div>
      </Modal>
    </div>
  )
}
