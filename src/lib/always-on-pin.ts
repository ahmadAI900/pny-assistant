/**
 * Resolving the router's always-on model into the VRAM pin Rust keeps
 * (`commands/always_on.rs`).
 *
 * The router stores the full model name (`openai::<name>`, `openai:<entry>::<id>`
 * or Ollama's bare id). Rust pins by holder and the bare id that backend
 * reports: of the PNY Engine's GGUF, of Ollama's `/api/ps`, of LM Studio's
 * `/api/v0/models`. This module turns one into the other, answers whether a
 * model a backend just touched is the pinned one (idle-unload.ts) and pushes
 * the pin to Rust (RouterBridge.tsx).
 */

import { getProviderIdFromModel, openaiEntryOfModel } from '../api/providers/model-name'
import { backendCall, isTauri } from '../api/backend'
import { useModelStore } from '../stores/modelStore'
import { useProviderStore } from '../stores/providerStore'
import { useRouterStore } from '../stores/routerStore'
import { isPnyEngineName } from './engine-name'
import { log } from './logger'

export type AlwaysOnHolder = 'engine' | 'ollama' | 'lmstudio'

export interface AlwaysOnPin {
  holder: AlwaysOnHolder
  model: string
}

/** One comparable key, the twin of Rust's `always_on::model_key`: lower-case,
 *  provider prefix dropped, `.gguf` and Ollama's `:latest` dropped. */
export function normalizeAlwaysOnModel(raw: string | null | undefined): string {
  let s = (raw ?? '').trim().toLowerCase()
  const cut = s.indexOf('::')
  if (cut >= 0) s = s.slice(cut + 2).trim()
  s = s.replace(/\.gguf$/, '')
  s = s.replace(/:latest$/, '')
  return s.trim()
}

interface ModelRowLike {
  name?: string
  provider?: string
  providerName?: string
  providerEntry?: string
}

function findRow(fullName: string): ModelRowLike | undefined {
  try {
    const models = useModelStore.getState().models as unknown as ModelRowLike[]
    return models?.find((m) => m.name === fullName)
  } catch {
    return undefined
  }
}

function providerLabelFor(fullName: string, entryId: string | null): string | undefined {
  const row = findRow(fullName)
  if (row?.providerName) return row.providerName
  // A model the list does not have (yet): ask the provider store which backend
  // fills its slot/entry.
  try {
    const ps = useProviderStore.getState() as unknown as {
      providers?: Record<string, { name?: string } | undefined>
      openaiEntries?: Array<{ entryId?: string; name?: string }>
    }
    if (entryId) return ps.openaiEntries?.find((e) => e.entryId === entryId)?.name
    return ps.providers?.openai?.name
  } catch {
    return undefined
  }
}

const LM_STUDIO_NAME = /lm\s*studio/i

/**
 * The pin Rust should hold for a router `alwaysOnModel`, or null for a model
 * that lives in the cloud, on an own-key provider, or is not known yet.
 */
export function resolveAlwaysOnPin(fullName: string | null | undefined): AlwaysOnPin | null {
  const raw = (fullName ?? '').trim()
  if (!raw) return null
  const provider = getProviderIdFromModel(raw)
  // The pin is compared by the same key Rust uses: lower-case, no prefix,
  // no `.gguf`, no `:latest`.
  const model = normalizeAlwaysOnModel(raw)
  if (!model) return null
  if (provider === 'ollama') return { holder: 'ollama', model }
  if (provider !== 'openai') return null
  const entryId = openaiEntryOfModel(raw)
  const label = providerLabelFor(raw, entryId)
  if (isPnyEngineName(label)) {
    // The PNY Engine only ever lives in the shared `openai` slot.
    return entryId ? null : { holder: 'engine', model }
  }
  if (LM_STUDIO_NAME.test(label ?? '')) return { holder: 'lmstudio', model }
  return null
}

/** Is this bare id on `holder` the model currently pinned as always-on? */
export function alwaysOnPinned(holder: AlwaysOnHolder, bare: string): boolean {
  const key = normalizeAlwaysOnModel(bare)
  if (!key) return false
  const pin = resolveAlwaysOnPin(useRouterStore.getState().alwaysOnModel)
  return !!pin && pin.holder === holder && normalizeAlwaysOnModel(pin.model) === key
}

export const alwaysOnOllamaPinned = (bare: string): boolean => alwaysOnPinned('ollama', bare)
export const alwaysOnLmStudioPinned = (bare: string): boolean => alwaysOnPinned('lmstudio', bare)
export const alwaysOnEnginePinned = (bare: string): boolean => alwaysOnPinned('engine', bare)

/** What was last sent to Rust, so an unchanged pin is not pushed again. */
let lastSent: string | null = null

export function alwaysOnPinKey(pin: AlwaysOnPin | null): string {
  return pin ? `${pin.holder}\u0000${normalizeAlwaysOnModel(pin.model)}` : ''
}

/**
 * Tell Rust which model is pinned. Resolves the router store when no pin is
 * given. Outside Tauri, or when the resolved pin is unchanged since the last
 * successful call, nothing is sent. Never throws.
 */
export async function syncAlwaysOnPinToRust(
  pin: AlwaysOnPin | null = resolveAlwaysOnPin(useRouterStore.getState().alwaysOnModel),
): Promise<void> {
  if (!isTauri()) return
  const key = alwaysOnPinKey(pin)
  if (lastSent === key) return
  lastSent = key
  try {
    await backendCall('set_always_on_model', { pin })
  } catch (err) {
    if (lastSent === key) lastSent = null
    log.warn('always_on_pin.sync_failed', { err: String(err instanceof Error ? err.message : err) })
  }
}

/** Test seam: forget the last pushed pin. */
export function resetAlwaysOnPinSyncForTests(): void {
  lastSent = null
}
