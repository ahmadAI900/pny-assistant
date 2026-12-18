/**
 * Router controls shared by the header popover and Settings > Models & Routing
 * (01-REQUIREMENTS A4): Auto toggle, per-task pins, always-on model, VRAM
 * margin and the free cloud fallback switch. All values live in
 * stores/routerStore and persist across restarts.
 */

import { useEffect, useMemo, useState } from 'react'
import { Pin } from 'lucide-react'
import { displayModelName } from '../../api/providers/model-name'
import { isTauri } from '../../api/backend'
import { lastCardReading } from '../../lib/router/monitor'
import { taskLabel } from '../../lib/router/policy'
import type { TaskClass } from '../../lib/router/types'
import { useModelStore } from '../../stores/modelStore'
import { useRouterStore } from '../../stores/routerStore'

const PIN_TASKS: readonly TaskClass[] = ['chat-simple', 'chat-complex', 'code', 'agent-tool']

const SELECT_CLASS =
  'max-w-[10.5rem] rounded-md border border-black/10 dark:border-white/10 bg-white dark:bg-pny-panel px-1.5 py-1 text-[0.65rem] text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-pny-accent/40'

const HEADING_CLASS =
  'text-[0.58rem] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400'

function gib(mib: number | null | undefined): string {
  return mib == null ? '?' : `${(mib / 1024).toFixed(1)} GB`
}

export function RouterSettingsControls() {
  const autoMode = useRouterStore((s) => s.autoMode)
  const pins = useRouterStore((s) => s.pins)
  const vramMarginMib = useRouterStore((s) => s.vramMarginMib)
  const alwaysOnModel = useRouterStore((s) => s.alwaysOnModel)
  const cloudFallback = useRouterStore((s) => s.cloudFallback)
  const setAutoMode = useRouterStore((s) => s.setAutoMode)
  const setPin = useRouterStore((s) => s.setPin)
  const setVramMarginMib = useRouterStore((s) => s.setVramMarginMib)
  const setAlwaysOnModel = useRouterStore((s) => s.setAlwaysOnModel)
  const setCloudFallback = useRouterStore((s) => s.setCloudFallback)

  const models = useModelStore((s) => s.models)
  const textModels = useMemo(() => models.filter((m) => m.type === 'text'), [models])

  // Keep the VRAM line live while these controls are on screen; RouterBridge
  // does the single per-second read and this only re-renders from the cache.
  const [, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  const reading = lastCardReading()?.reading ?? null

  return (
    <>
      <label className="flex cursor-pointer items-center gap-2 rounded-md bg-black/[0.03] dark:bg-white/[0.04] px-2 py-1.5">
        <input
          type="checkbox"
          role="switch"
          aria-checked={autoMode}
          checked={autoMode}
          onChange={(e) => setAutoMode(e.target.checked)}
          className="accent-pny-accent"
        />
        <span className="flex-1">
          <span className="font-medium text-gray-800 dark:text-gray-200">Auto-route each message</span>
          <span className="block text-[0.62rem] text-gray-500 dark:text-gray-400">
            Off = always keep the model you picked.
          </span>
        </span>
      </label>

      <div className="space-y-1.5">
        <p className={HEADING_CLASS}>Pin a model per task</p>
        {PIN_TASKS.map((task) => (
          <label key={task} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 capitalize">
              <Pin size={10} className="text-gray-400" />
              {taskLabel(task)}
            </span>
            <select
              aria-label={`Model for ${taskLabel(task)}`}
              value={pins[task] ?? ''}
              onChange={(e) => setPin(task, e.target.value || null)}
              className={SELECT_CLASS}
            >
              <option value="">Auto</option>
              {pins[task] && !textModels.some((m) => m.name === pins[task]) && (
                <option value={pins[task]}>{displayModelName(pins[task])} (missing)</option>
              )}
              {textModels.map((m) => (
                <option key={m.name} value={m.name}>
                  {displayModelName(m.name)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <div className="space-y-1.5">
        <p className={HEADING_CLASS}>Simple chat always-on model</p>
        <select
          aria-label="Always-on model for simple chat"
          value={alwaysOnModel ?? ''}
          onChange={(e) => setAlwaysOnModel(e.target.value || null)}
          className={`${SELECT_CLASS} w-full max-w-none`}
        >
          <option value="">Off — let the router choose</option>
          {alwaysOnModel && !textModels.some((m) => m.name === alwaysOnModel) && (
            <option value={alwaysOnModel}>{displayModelName(alwaysOnModel)} (missing)</option>
          )}
          {textModels.map((m) => (
            <option key={m.name} value={m.name}>
              {displayModelName(m.name)}
            </option>
          ))}
        </select>
        <p className="text-[0.6rem] text-gray-500 dark:text-gray-400">
          A small model reserved for simple chat and kept loaded in VRAM: idle unloads and memory
          hand-overs leave it alone, and other models only get the rest of the memory.
        </p>
      </div>

      <div className="space-y-1.5">
        <p className={HEADING_CLASS}>Memory &amp; fallback</p>
        <label className="flex items-center justify-between gap-2">
          <span>Keep free VRAM (margin)</span>
          <span className="flex items-center gap-1">
            <input
              type="number"
              aria-label="VRAM margin in MiB"
              min={0}
              max={8192}
              step={256}
              value={vramMarginMib}
              onChange={(e) => setVramMarginMib(Number(e.target.value))}
              className="w-20 rounded-md border border-black/10 dark:border-white/10 bg-white dark:bg-pny-panel px-1.5 py-1 text-right text-[0.65rem] text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-pny-accent/40"
            />
            <span className="text-[0.6rem] text-gray-500 dark:text-gray-400">MiB</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            checked={cloudFallback}
            onChange={(e) => setCloudFallback(e.target.checked)}
            className="mt-0.5 accent-pny-accent"
          />
          <span>
            Free cloud fallback
            <span className="block text-[0.62rem] text-gray-500 dark:text-gray-400">
              If no local model fits, use a free cloud model. Paid models are never picked automatically in Local mode.
            </span>
          </span>
        </label>
        <p className="text-[0.62rem] text-gray-500 dark:text-gray-400">
          {reading
            ? `VRAM: ${gib(reading.freeMib)} free of ${gib(reading.totalMib)}${reading.unified ? ' (unified memory)' : ''}.`
            : isTauri()
              ? 'VRAM reading: waiting for the GPU…'
              : 'VRAM reading: not available in the browser build.'}
        </p>
      </div>
    </>
  )
}
