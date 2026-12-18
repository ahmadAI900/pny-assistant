/**
 * A provider that answered 429 must not be asked again inside the window
 * (01-REQUIREMENTS B4). The policy ranks a rate-limited model last, and the
 * dwell/keep rules stop protecting it.
 */
import { describe, expect, it } from 'vitest'
import { classifyTask } from '../classify'
import { decideRoute } from '../policy'
import { buildRegistry } from '../registry'
import type { CardSnapshot, ModelMeta, RouteRequest, RouterSettings } from '../types'

const MB = 1024 * 1024
const GB = 1024 * MB

const ROWS = [
  { name: 'llama3.2:3b', provider: 'ollama', size: Math.round(2.0 * GB) },
  { name: 'qwen2.5:1.5b', provider: 'ollama', size: Math.round(1.0 * GB) },
  { name: 'qwen3:8b', provider: 'ollama', size: Math.round(4.7 * GB) },
  { name: 'openai:openrouter::qwen/qwen3-8b:free', provider: 'openai', providerName: 'OpenRouter' },
]

const META = buildRegistry(ROWS, { cloudFor: (m) => m.name.startsWith('openai:openrouter::') })

function meta(name: string): ModelMeta {
  const found = META.find((m) => m.name === name)
  if (!found) throw new Error(`missing test meta ${name}`)
  return found
}

const CARD: CardSnapshot = { freeMib: 8000, totalMib: 12288, usedMib: 4288 }

const SETTINGS: RouterSettings = {
  autoMode: true,
  pins: {},
  vramMarginMib: 1024,
  alwaysOnModel: null,
  cloudFallback: true,
}

const NOW = 1_000_000

function req(
  opts: {
    activeModel?: string | null
    appMode?: string
    rateLimitedUntil?: Record<string, number>
    lastSwitch?: RouteRequest['lastSwitch']
  } = {},
): RouteRequest {
  return {
    guess: classifyTask({ text: 'hi there' }),
    candidates: META,
    activeModel: opts.activeModel ?? null,
    settings: SETTINGS,
    card: CARD,
    appMode: opts.appMode ?? 'local',
    lastSwitch: opts.lastSwitch ?? null,
    now: NOW,
    rateLimitedUntil: opts.rateLimitedUntil,
  }
}

describe('rate-limited models in the routing policy', () => {
  it('passes over the otherwise best model and says so', () => {
    const best = decideRoute(req()).model
    expect(best).toBeTruthy()

    const d = decideRoute(req({ rateLimitedUntil: { [best!]: NOW + 60_000 } }))
    expect(d.model).not.toBe(best)
    expect(d.why.some((line) => line.includes('rate-limited a moment ago'))).toBe(true)
  })

  it('does not keep the active model just because it was switched to recently', () => {
    const first = decideRoute(req())
    const active = first.model!

    const d = decideRoute(
      req({
        activeModel: active,
        // Dwell would normally keep the active model for ten seconds.
        lastSwitch: { from: null, to: active, at: NOW - 1_000, task: 'chat-simple' },
        rateLimitedUntil: { [active]: NOW + 60_000 },
      }),
    )
    expect(d.model).not.toBe(active)
    expect(d.source).not.toBe('dwell')
  })

  it('counts the model again once the window has run out', () => {
    const best = decideRoute(req()).model!
    const d = decideRoute(req({ rateLimitedUntil: { [best]: NOW - 1 } }))
    expect(d.model).toBe(best)
    expect(d.why.some((line) => line.includes('rate-limited'))).toBe(false)
  })

  it('still respects an explicit pin, the user asked for that model', () => {
    const pinned = meta('qwen3:8b').name
    const d = decideRoute({
      ...req({ rateLimitedUntil: { [pinned]: NOW + 60_000 } }),
      settings: { ...SETTINGS, pins: { 'chat-simple': pinned } },
    })
    expect(d.model).toBe(pinned)
    expect(d.source).toBe('pin')
  })
})
