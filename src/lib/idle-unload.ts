// GH #235: one setting unloads a chat model nobody uses, on every local
// backend. The PNY Engine's watch lives in Rust (engine-idle-unload.ts); Ollama
// and LM Studio each have a timer of their own, and PNY hands them the minutes:
// Ollama as `keep_alive` on every request, LM Studio as `--ttl` when PNY loads a
// model and as `ttl` on every request (a model LM Studio loaded by itself).
//
// The always-on model pinned in Settings > Models & Routing is exempt: Ollama
// gets `keep_alive: -1` (forever) and LM Studio no `ttl` at all, whatever this
// setting says. The Rust side of the pin (vram_room, engine_idle, /api/ps
// offloads) does the same for its holders.
import { useSettingsStore } from '../stores/settingsStore'
import { alwaysOnLmStudioPinned, alwaysOnOllamaPinned } from './always-on-pin'

/** The stored minutes, 0 for never (same reading as engine-idle-unload.ts). */
export function idleMinutesSetting(): number {
  const v = useSettingsStore.getState().settings.engineIdleUnloadMinutes
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0
}

/** Ollama's `keep_alive` for a request. With no time set, the value the call
 *  always sent (PNY keeps a model warm 30 minutes for a long agent step).
 *  The model pinned as always-on gets -1 (keep forever) instead. */
export function ollamaKeepAlive(usual: string, model?: string): string | number {
  if (model && alwaysOnOllamaPinned(model)) return -1
  const minutes = idleMinutesSetting()
  return minutes > 0 ? `${minutes}m` : usual
}

/** LM Studio's idle time in seconds, undefined when none is set (LM Studio
 *  then keeps the model as it always did), and undefined for the model pinned
 *  as always-on (no `ttl` keeps it loaded). */
export function lmStudioTtlSeconds(model?: string): number | undefined {
  if (model && alwaysOnLmStudioPinned(model)) return undefined
  const minutes = idleMinutesSetting()
  return minutes > 0 ? minutes * 60 : undefined
}

/** The `ttlSeconds` argument of `lmstudio_load_model`, or nothing. */
export function lmsTtlArg(model?: string): { ttlSeconds?: number } {
  const ttl = lmStudioTtlSeconds(model)
  return ttl ? { ttlSeconds: ttl } : {}
}
