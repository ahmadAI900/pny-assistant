/**
 * Header chip + "why this model" panel for the auto-router (01-REQUIREMENTS A4).
 *
 * The chip always shows whether Auto is on. The panel explains the last
 * decision sentence by sentence, hosts the shared router controls
 * (RouterSettingsControls) and lists recent decisions. Everything reads
 * persisted state from stores/routerStore, so nothing here needs the backend.
 */

import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Sparkles } from 'lucide-react'
import { displayModelName } from '../../api/providers/model-name'
import { usePopoverPlatz } from '../../hooks/usePopoverPlatz'
import { taskLabel } from '../../lib/router/policy'
import { useModelStore } from '../../stores/modelStore'
import { useRouterStore } from '../../stores/routerStore'
import { RouterSettingsControls } from './RouterSettingsControls'

function clock(at: number): string {
  const d = new Date(at)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}

const HEADING_CLASS =
  'text-[0.58rem] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400'

export function RouterIndicator() {
  const autoMode = useRouterStore((s) => s.autoMode)
  const lastDecision = useRouterStore((s) => s.lastDecision)
  const log = useRouterStore((s) => s.log)
  const clearLog = useRouterStore((s) => s.clearLog)
  const resetSettings = useRouterStore((s) => s.resetSettings)
  const activeModel = useModelStore((s) => s.activeModel)

  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const place = usePopoverPlatz(panelRef, open, { anker: triggerRef, abstand: 6, breiteDeckeln: true })

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={lastDecision ? `Model router: ${lastDecision.reason}` : 'Model router: Auto is on'}
        className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[0.65rem] font-medium transition-colors ${
          autoMode
            ? 'text-pny-accent-ink dark:text-pny-accent bg-pny-accent/10 hover:bg-pny-accent/15'
            : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5'
        }`}
      >
        <Sparkles size={11} />
        <span>{autoMode ? 'Auto' : 'Manual'}</span>
        <ChevronDown size={10} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Model router"
          style={place.style}
          className={`absolute right-0 w-[23rem] max-w-[calc(100vw-1rem)] pny-elevated z-50 rounded-lg p-3 text-[0.7rem] text-gray-700 dark:text-gray-300 overflow-y-auto scrollbar-thin ${
            place.nachOben ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[0.75rem] font-semibold text-gray-900 dark:text-gray-100">Model router</p>
              <p className="mt-0.5 truncate text-[0.62rem] text-gray-500 dark:text-gray-400">
                Active: {activeModel ? displayModelName(activeModel) : 'no model selected'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetSettings()}
              className="shrink-0 rounded px-1.5 py-0.5 text-[0.62rem] text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
              title="Reset router settings to defaults"
            >
              Reset
            </button>
          </div>

          <div className="mt-3 space-y-3">
            <RouterSettingsControls />
          </div>

          <div className="mt-3">
            <p className={HEADING_CLASS}>Last decision</p>
            {lastDecision ? (
              <div className="mt-1 rounded-md bg-black/[0.03] dark:bg-white/[0.04] px-2 py-1.5">
                <p className="font-medium text-gray-800 dark:text-gray-200">{lastDecision.reason}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[0.62rem] text-gray-500 dark:text-gray-400">
                  {lastDecision.why.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
                {lastDecision.fallbackChain.length > 0 && (
                  <p className="mt-1 text-[0.6rem] text-gray-500 dark:text-gray-400">
                    Next: {lastDecision.fallbackChain.map((n) => displayModelName(n)).join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-1 text-[0.65rem] text-gray-500 dark:text-gray-400">
                Send a message while Auto is on and the choice will be explained here.
              </p>
            )}
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between">
              <p className={HEADING_CLASS}>Recent decisions</p>
              {log.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearLog()}
                  className="rounded px-1 text-[0.6rem] text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
            {log.length === 0 ? (
              <p className="mt-1 text-[0.65rem] text-gray-500 dark:text-gray-400">No routed messages yet.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {log.slice(0, 6).map((entry, i) => (
                  <li key={`${entry.at}-${i}`} className="rounded-md bg-black/[0.03] dark:bg-white/[0.04] px-2 py-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-gray-800 dark:text-gray-200">
                        {entry.model ? displayModelName(entry.model) : 'No model'}
                      </span>
                      <span className="shrink-0 text-[0.58rem] text-gray-500 dark:text-gray-400">
                        {taskLabel(entry.task)} · {clock(entry.at)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[0.62rem] text-gray-500 dark:text-gray-400" title={entry.reason}>
                      {entry.reason}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
