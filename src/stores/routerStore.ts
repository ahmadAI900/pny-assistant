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
  /** Models a provider just refused with 429, and until when (epoch ms).
   *  Session-only: a rate limit outlives no restart worth keeping. */
  rateLimitedUntil: Record<string, number>

  setAutoMode: (on: boolean) => void
  setPin: (task: TaskClass, model: string | null) => void
  setVramMarginMib: (mib: number) => void
  setAlwaysOnModel: (model: string | null) => void
  setCloudFallback: (on: boolean) => void
  setMetaOverride: (name: string, patch: ModelMetaOverride | null) => void
  /** Remember that `model` answered 429. `waitMs` comes from the server's
   *  Retry-After when it sent one; otherwise a short default window. */
  noteRateLimit: (model: string, waitMs?: number, now?: number) => void
  recordDecision: (
    decision: RouteDecision,
    opts?: { switched?: boolean; from?: string | null; at?: number },
  ) => void
  clearLog: () => void
  resetSettings: () => void
}

export const DEFAULT_VRAM_MARGIN_MIB = 1024
const LOG_LIMIT = 20
/** The wait when a 429 carried no Retry-After: one minute, the usual burst window. */
export const DEFAULT_RATE_LIMIT_WAIT_MS = 60_000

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
      rateLimitedUntil: {},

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

      noteRateLimit: (model, waitMs, now = Date.now()) =>
        set((state) => {
          const wait = typeof waitMs === 'number' && Number.isFinite(waitMs) && waitMs > 0
            ? Math.min(waitMs, 60 * 60_000)
            : DEFAULT_RATE_LIMIT_WAIT_MS
          // Drop windows that already ran out, so the map cannot grow forever.
          const kept = Object.fromEntries(
            Object.entries(state.rateLimitedUntil).filter(([, until]) => until > now),
          )
          kept[model] = now + wait
          return { rateLimitedUntil: kept }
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
          rateLimitedUntil: {},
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
