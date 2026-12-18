/**
 * Router settings, metadata overrides and the decision log (Phase 2).
 *
 * Persisted so "Auto" stays on across restarts, pins survive, and the last
 * explanation is there when the app reopens. The log is capped: it answers
 * "why did it pick that?" for the recent past, it is not analytics.
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { safeJSONStorage } from '../lib/storage-quota'
import type { ModelMetaOverride, RouteDecision, RouterSettings, TaskClass } from '../lib/router/types'

export interface RouteLogEntry extends RouteDecision {
  at: number
}

export interface LastSwitch {
  from: string | null
  to: string
  at: number
  task: TaskClass
}

interface RouterState extends RouterSettings {
  /** Edits to registry metadata, keyed by full model name. */
  metaOverrides: Record<string, ModelMetaOverride>
  log: RouteLogEntry[]
  lastDecision: RouteDecision | null
  lastSwitch: LastSwitch | null

  setAutoMode: (on: boolean) => void
  setPin: (task: TaskClass, model: string | null) => void
  setVramMarginMib: (mib: number) => void
  setAlwaysOnModel: (model: string | null) => void
  setCloudFallback: (on: boolean) => void
  setMetaOverride: (name: string, patch: ModelMetaOverride | null) => void
  recordDecision: (
    decision: RouteDecision,
    opts?: { switched?: boolean; from?: string | null; at?: number },
  ) => void
  clearLog: () => void
  resetSettings: () => void
}

export const DEFAULT_VRAM_MARGIN_MIB = 1024
const LOG_LIMIT = 20

export const ROUTER_DEFAULTS: RouterSettings = {
  autoMode: true,
  pins: {},
  vramMarginMib: DEFAULT_VRAM_MARGIN_MIB,
  alwaysOnModel: null,
  cloudFallback: true,
}

export const useRouterStore = create<RouterState>()(
  persist(
    (set) => ({
      ...ROUTER_DEFAULTS,
      metaOverrides: {},
      log: [],
      lastDecision: null,
      lastSwitch: null,

      setAutoMode: (on) => set({ autoMode: on }),

      setPin: (task, model) =>
        set((state) => {
          const pins = { ...state.pins }
          if (model) pins[task] = model
          else delete pins[task]
          return { pins }
        }),

      setVramMarginMib: (mib) =>
        set({
          vramMarginMib: Math.min(8192, Math.max(0, Math.round(Number.isFinite(mib) ? mib : DEFAULT_VRAM_MARGIN_MIB))),
        }),

      setAlwaysOnModel: (model) => set({ alwaysOnModel: model || null }),

      setCloudFallback: (on) => set({ cloudFallback: on }),

      setMetaOverride: (name, patch) =>
        set((state) => {
          const next = { ...state.metaOverrides }
          if (patch) next[name] = { ...patch, name }
          else delete next[name]
          return { metaOverrides: next }
        }),

      recordDecision: (decision, opts = {}) =>
        set((state) => {
          const at = opts.at ?? Date.now()
          const switched = opts.switched ?? decision.changed
          const from = opts.from !== undefined ? opts.from : state.lastDecision?.model ?? null
          return {
            lastDecision: decision,
            lastSwitch:
              switched && decision.model
                ? { from, to: decision.model, at, task: decision.task }
                : state.lastSwitch,
            log: [{ ...decision, at }, ...state.log].slice(0, LOG_LIMIT),
          }
        }),

      clearLog: () => set({ log: [], lastDecision: null }),

      resetSettings: () =>
        set({
          ...ROUTER_DEFAULTS,
          pins: {},
          lastDecision: null,
          lastSwitch: null,
          log: [],
        }),
    }),
    {
      name: 'pny-assistant-router',
      version: 1,
      storage: safeJSONStorage(),
      partialize: (state) => ({
        autoMode: state.autoMode,
        pins: state.pins,
        vramMarginMib: state.vramMarginMib,
        alwaysOnModel: state.alwaysOnModel,
        cloudFallback: state.cloudFallback,
        metaOverrides: state.metaOverrides,
        log: state.log,
        lastDecision: state.lastDecision,
        lastSwitch: state.lastSwitch,
      }),
    },
  ),
)
