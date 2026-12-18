/**
 * Headless bridge between React and the auto-router (Phase 2).
 *
 * Mounted once inside the always-present header:
 *   - registers the app's real model activation path (`useModels().setActiveModel`)
 *     with the router, so an auto-switch does the same PNY Engine swap / backend
 *     handover / unload work a click in the picker does,
 *   - keeps the cached VRAM reading fresh with one poll per second while the
 *     desktop backend is there (01-REQUIREMENTS A3). Sends use the cache, so
 *     they never pay for more than one backend read; the poll is skipped in
 *     the browser build and in Node tests where there is no card to measure.
 *   - pushes the always-on model pinned in Settings to Rust (always-on-pin.ts),
 *     re-resolving when the router setting, the model list or the providers
 *     change, so Rust leaves that model's holder alone when making room.
 */

import { useEffect } from 'react'
import { isTauri } from '../../api/backend'
import { syncAlwaysOnPinToRust } from '../../lib/always-on-pin'
import { CARD_POLL_MS, refreshCardReading } from '../../lib/router/monitor'
import { registerModelSwitcher, type ModelSwitcher } from '../../lib/router/switch-model'
import { useModelStore } from '../../stores/modelStore'
import { useProviderStore } from '../../stores/providerStore'
import { useRouterStore } from '../../stores/routerStore'

export function RouterBridge({ setActiveModel }: { setActiveModel: ModelSwitcher }) {
  useEffect(() => registerModelSwitcher(setActiveModel), [setActiveModel])

  useEffect(() => {
    if (!isTauri()) return
    const sync = () => {
      void syncAlwaysOnPinToRust()
    }
    // The pin itself is the router's setting; its holder comes from the model
    // row (or provider slot) — so both stores matter, not just the router.
    let models = useModelStore.getState().models
    let providers = useProviderStore.getState().providers
    let entries = useProviderStore.getState().openaiEntries
    sync()
    const offRouter = useRouterStore.subscribe(sync)
    const offModels = useModelStore.subscribe(() => {
      const next = useModelStore.getState().models
      if (next === models) return
      models = next
      sync()
    })
    const offProviders = useProviderStore.subscribe(() => {
      const s = useProviderStore.getState()
      if (s.providers === providers && s.openaiEntries === entries) return
      providers = s.providers
      entries = s.openaiEntries
      sync()
    })
    return () => {
      offRouter()
      offModels()
      offProviders()
    }
  }, [])

  useEffect(() => {
    if (!isTauri()) return
    let alive = true
    const tick = () => {
      if (alive) void refreshCardReading()
    }
    tick()
    const timer = setInterval(tick, CARD_POLL_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  return null
}
