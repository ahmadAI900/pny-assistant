/**
 * Auto-routing for one outgoing message (01-REQUIREMENTS A1–A4).
 *
 * Called from useChat.sendMessage before the request is built. It is the only
 * impure part of the router: it reads the model and router stores, takes a
 * (cached) VRAM reading and asks the bridge to activate the chosen model.
 * Classification, registry metadata and the policy stay pure modules.
 *
 * Hard rules for the send path:
 *   - never throws, never blocks on the network; failures mean "keep the
 *     current model" and the message goes out as before,
 *   - does nothing without an active model or with fewer than two candidates,
 *     or for media/voice tasks that other pipelines handle,
 *   - in Auto-off mode it returns null and leaves everything untouched.
 */

import { getProviderIdFromModel, openaiEntryOfModel } from '../../api/providers/model-name'
import { useModelStore } from '../../stores/modelStore'
import { useProviderStore } from '../../stores/providerStore'
import { useRouterStore } from '../../stores/routerStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { log } from '../logger'
import { classifyTask } from './classify'
import { cardForRouting, snapshotFromReading } from './monitor'
import { decideRoute } from './policy'
import { buildRegistry, type RegistryModelInput } from './registry'
import { switchModelForRoute } from './switch-model'
import type { RouteDecision, RouterSettings, TaskGuess, TaskInput } from './types'

const MEDIA_TASKS = new Set(['image', 'video', 'voice'])

export interface AutoRouteInput extends TaskInput {
  /** The model the caller is about to use; defaults to the model store's. */
  activeModel?: string | null
  /** Settings.appMode: 'local' or 'cloud'. */
  appMode?: string
  /** Test seam. */
  now?: number
}

export interface AutoRouteOutcome {
  decision: RouteDecision
  guess: TaskGuess
  /** True when the bridge/fallback actually activated a different model. */
  switched: boolean
}

function isCloudRow(row: RegistryModelInput): boolean {
  const provider = row.provider || getProviderIdFromModel(row.name)
  if (provider === 'pny-cloud' || provider === 'anthropic') return true
  if (provider === 'ollama') return false
  const entryId = openaiEntryOfModel(row.name)
  try {
    const ps = useProviderStore.getState() as unknown as {
      providers?: Record<string, { isLocal?: boolean } | undefined>
      openaiEntries?: Array<{ entryId?: string; isLocal?: boolean }>
    }
    if (entryId) {
      const entry = ps.openaiEntries?.find((e) => e.entryId === entryId)
      if (entry && typeof entry.isLocal === 'boolean') return !entry.isLocal
    }
    const providerCfg = ps.providers?.[provider]
    if (providerCfg && typeof providerCfg.isLocal === 'boolean') return !providerCfg.isLocal
    if (provider === 'openai' && !entryId) {
      const slot = ps.providers?.openai
      if (slot && typeof slot.isLocal === 'boolean') return !slot.isLocal
      return false
    }
  } catch {
    // A partial test store is fine: fall through to the provider-name guess.
  }
  if (entryId) {
    return /openrouter|groq|together|deepseek|mistral|anthropic|openai/i.test(row.providerName ?? '')
  }
  return false
}

function cloudProviderEnabled(meta: { name: string; provider: string }): boolean {
  try {
    const ps = useProviderStore.getState() as unknown as {
      providers?: Record<string, { enabled?: boolean } | undefined>
      openaiEntries?: Array<{ entryId?: string; enabled?: boolean }>
    }
    const entryId = openaiEntryOfModel(meta.name)
    if (entryId) {
      const entry = ps.openaiEntries?.find((e) => e.entryId === entryId)
      return entry ? entry.enabled !== false : true
    }
    const provider = meta.provider || getProviderIdFromModel(meta.name)
    const cfg = ps.providers?.[provider]
    return cfg ? cfg.enabled !== false : true
  } catch {
    return true
  }
}

function routerSettings(): RouterSettings {
  const s = useRouterStore.getState()
  return {
    autoMode: s.autoMode,
    pins: s.pins,
    vramMarginMib: s.vramMarginMib,
    alwaysOnModel: s.alwaysOnModel,
    cloudFallback: s.cloudFallback,
  }
}

/**
 * Decide and (if needed) switch the model for a message that is about to be
 * sent. Null means "the router does not take part in this send".
 */
export async function autoRouteForSend(input: AutoRouteInput): Promise<AutoRouteOutcome | null> {
  try {
    const router = useRouterStore.getState()
    if (!router.autoMode) return null

    const guess = classifyTask(input)
    if (MEDIA_TASKS.has(guess.task)) return null

    const modelState = useModelStore.getState()
    const active = input.activeModel !== undefined ? input.activeModel : modelState.activeModel
    if (!active) return null

    const rows = modelState.models as unknown as RegistryModelInput[]
    if (rows.length < 2) return null
    if (!rows.some((r) => r.name === active)) return null

    const built = buildRegistry(rows, {
      cloudFor: isCloudRow,
      overrides: router.metaOverrides,
    })
    // The model list is refreshed when providers change; a stale cloud row
    // from a provider that has since been switched off must not be routed to.
    const usable = built.filter((m) => !m.cloud || cloudProviderEnabled(m))
    const appMode = input.appMode ?? useSettingsStore.getState().settings.appMode
    // In Local mode the optional cloud fallback may only use free cloud
    // models: paid PNY Cloud / paid entries must never be billed behind the
    // Local switch (the money gate in lib/modeGate.ts).
    const candidates = appMode === 'cloud' ? usable : usable.filter((m) => !m.cloud || m.free)
    if (candidates.length < 2) return null

    const reading = appMode === 'cloud' ? null : await cardForRouting({ now: input.now })
    const at = input.now ?? Date.now()

    const decision = decideRoute({
      guess,
      candidates,
      activeModel: active,
      settings: routerSettings(),
      card: snapshotFromReading(reading),
      appMode,
      lastSwitch: router.lastSwitch,
      rateLimitedUntil: router.rateLimitedUntil,
      now: at,
    })

    let switched = false
    let recorded: RouteDecision = decision

    if (decision.model && decision.model !== active) {
      const byName = new Map(candidates.map((m) => [m.name, m]))
      const primaryLabel = byName.get(decision.model)?.label ?? decision.model
      // Retry the policy's ranked fallbacks when the first activation fails:
      // try them in order, never switch "to" the model that is already active.
      const chain = [decision.model, ...decision.fallbackChain].filter(
        (name, index, all) => !!name && name !== active && all.indexOf(name) === index && byName.has(name),
      )

      for (const name of chain) {
        try {
          await switchModelForRoute(name)
          const nowActive = useModelStore.getState().activeModel
          // Some activation paths (the built-in engine) report a failed start
          // in the UI and roll the store back instead of rejecting.
          if (nowActive !== name) {
            throw new Error(`model did not become active (still on ${nowActive ?? 'none'})`)
          }
          switched = true
          if (name !== decision.model) {
            const fallback = byName.get(name)!
            recorded = {
              ...decision,
              model: name,
              changed: true,
              needMib: fallback.vramMib,
              fits: fallback.cloud ? true : decision.fits,
              cloud: fallback.cloud,
              reason: `Chose ${fallback.label} as fallback: ${primaryLabel} could not be activated.`,
              why: [
                ...decision.why,
                `The first choice, ${primaryLabel}, could not be activated — switched to ${fallback.label} instead.`,
              ],
              fallbackChain: decision.fallbackChain.filter((n) => n !== name),
            }
          }
          break
        } catch (err) {
          log.warn('router.switch_failed', {
            from: active,
            to: name,
            err: String(err instanceof Error ? err.message : err),
          })
        }
      }

      if (!switched) {
        recorded = {
          ...decision,
          changed: false,
          why: [...decision.why, 'The model switch failed — staying on the previous model.'],
        }
      }
    }

    useRouterStore.getState().recordDecision(recorded, { switched, from: active, at })
    return { decision: recorded, guess, switched }
  } catch (err) {
    log.warn('router.auto_route_failed', { err: String(err instanceof Error ? err.message : err) })
    return null
  }
}
