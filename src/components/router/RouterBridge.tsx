/**
 * Headless bridge between React and the auto-router (Phase 2).
 *
 * Mounted once inside the always-present header:
 *   - registers the app's real model activation path (`useModels().setActiveModel`)
 *     with the router, so an auto-switch does the same LU Engine swap / backend
 *     handover / unload work a click in the picker does,
 *   - keeps the cached VRAM reading fresh with one poll per second while the
 *     desktop backend is there (01-REQUIREMENTS A3). Sends use the cache, so
 *     they never pay for more than one backend read; the poll is skipped in
 *     the browser build and in Node tests where there is no card to measure.
 */

import { useEffect } from 'react'
import { isTauri } from '../../api/backend'
import { CARD_POLL_MS, refreshCardReading } from '../../lib/router/monitor'
import { registerModelSwitcher, type ModelSwitcher } from '../../lib/router/switch-model'

export function RouterBridge({ setActiveModel }: { setActiveModel: ModelSwitcher }) {
  useEffect(() => registerModelSwitcher(setActiveModel), [setActiveModel])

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
