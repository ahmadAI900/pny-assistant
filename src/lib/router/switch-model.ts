/**
 * The one door the router uses to change the active chat model.
 *
 * In the running app the bridge component (RouterBridge, mounted in AppShell)
 * registers `useModels().setActiveModel` here: that is the activation path
 * every picker uses, including the PNY Engine row swap, the bundled-engine
 * handover and the per-conversation model note. When no bridge is mounted
 * (Node tests, a plain web preview of a page) the store setter is the
 * fallback, so the router still does the basic switch without React.
 *
 * Keeping this out of auto-route.ts avoids importing the React hook layer
 * into the pure decision path and makes the switch a testable seam.
 */

import { useModelStore } from '../../stores/modelStore'

export type ModelSwitcher = (name: string) => Promise<void> | void

let activeSwitcher: ModelSwitcher | null = null

/** Register the real activation path; returns the cleanup for useEffect. */
export function registerModelSwitcher(fn: ModelSwitcher): () => void {
  activeSwitcher = fn
  return () => {
    if (activeSwitcher === fn) activeSwitcher = null
  }
}

export function hasModelSwitcher(): boolean {
  return activeSwitcher !== null
}

/** Activate a model for a routing decision. Empty names are ignored. */
export async function switchModelForRoute(name: string): Promise<void> {
  if (!name) return
  if (activeSwitcher) {
    await activeSwitcher(name)
    return
  }
  useModelStore.getState().setActiveModel(name)
}
