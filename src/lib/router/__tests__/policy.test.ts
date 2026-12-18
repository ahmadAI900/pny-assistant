import { describe, expect, it } from 'vitest'
import { classifyTask } from '../classify'
import { decideRoute } from '../policy'
import { buildRegistry } from '../registry'
import type { CardSnapshot, ModelMeta, RouteRequest, RouterSettings, TaskGuess } from '../types'

const MB = 1024 * 1024
const GB = 1024 * MB

const ROWS = [
  { name: 'llama3.2:3b', provider: 'ollama', size: Math.round(2.0 * GB) },
  { name: 'qwen2.5:1.5b', provider: 'ollama', size: Math.round(1.0 * GB) },
  { name: 'qwen2.5:7b', provider: 'ollama', size: Math.round(4.68 * GB) },
  { name: 'qwen2.5:14b', provider: 'ollama', size: Math.round(9.0 * GB) },
  { name: 'qwen2.5-coder:7b', provider: 'ollama', size: Math.round(4.4 * GB) },
  { name: 'qwen3:8b', provider: 'ollama', size: Math.round(4.7 * GB) },
  { name: 'gemma3:12b', provider: 'ollama', size: Math.round(8.1 * GB) },
  { name: 'openai:openrouter::qwen/qwen3-8b:free', provider: 'openai', providerName: 'OpenRouter' },
  { name: 'openai:openrouter::deepseek/deepseek-r1:free', provider: 'openai', providerName: 'OpenRouter' },
]

const CLOUD_FOR = (m: { name: string }) => m.name.startsWith('openai:openrouter::')

const META = buildRegistry(ROWS, { cloudFor: CLOUD_FOR })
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

function req(
  guess: TaskGuess,
  opts: {
    candidates?: readonly ModelMeta[]
    activeModel?: string | null
    settings?: Partial<RouterSettings>
    card?: CardSnapshot | null
    appMode?: string
    lastSwitch?: RouteRequest['lastSwitch']
    now?: number
    dwellMs?: number
  } = {},
): RouteRequest {
  return {
    guess,
    candidates: opts.candidates ?? META,
    activeModel: opts.activeModel ?? null,
    settings: { ...SETTINGS, ...opts.settings },
    card: opts.card === undefined ? CARD : opts.card,
    appMode: opts.appMode ?? 'local',
    lastSwitch: opts.lastSwitch ?? null,
    now: opts.now,
    dwellMs: opts.dwellMs,
  }
}

const simple = classifyTask({ text: 'hi there' })
const complex = classifyTask({ text: 'Explain step by step why the sky is blue and compare the theories' })
const code = classifyTask({ text: 'Write a Python function that sorts a list of dicts' })

describe('routing policy (A3/A4)', () => {
  it('picks the fast small model for simple chat', () => {
    const d = decideRoute(req(simple))
    expect(d.model).toBe('llama3.2:3b')
    expect(d.source).toBe('auto')
    expect(d.changed).toBe(true)
    expect(d.fits).toBe(true)
    expect(d.task).toBe('chat-simple')
    expect(d.reason).toMatch(/^Chose Llama 3 3B: simple chat, .* fits/)
    expect(d.why.some((line) => line.includes('Task: simple chat'))).toBe(true)
    expect(d.fallbackChain).not.toContain('llama3.2:3b')
  })

  it('picks the strongest model that fits for a detailed question', () => {
    const d = decideRoute(req(complex))
    expect(d.model).toBe('qwen3:8b')
    expect(d.source).toBe('auto')
    expect(d.cloud).toBe(false)
    expect(d.needMib).toBeGreaterThan(5000)
    expect(d.availableMib).toBe(8000)
  })

  it('prefers a coder model for code', () => {
    const d = decideRoute(req(code))
    expect(d.model).toBe('qwen2.5-coder:7b')
    expect(d.source).toBe('auto')
  })

  it('never picks a model that does not fit with the VRAM margin', () => {
    const tight: CardSnapshot = { freeMib: 5000, totalMib: 12288, usedMib: 7288 }
    const d = decideRoute(req(complex, { card: tight }))
    expect(d.model).toBe('llama3.2:3b')
    expect(d.fits).toBe(true)
    expect(d.needMib + d.marginMib).toBeLessThanOrEqual(5000)
  })

  it('counts the active model as freed VRAM when switching', () => {
    const tight: CardSnapshot = { freeMib: 5000, totalMib: 12288, usedMib: 7288 }
    const active = meta('llama3.2:3b')
    const d = decideRoute(req(complex, { card: tight, activeModel: active.name }))
    expect(d.model).toBe('qwen3:8b')
    expect(d.availableMib).toBe(5000 + active.vramMib)
    expect(d.changed).toBe(true)
  })

  it('uses a free cloud model as fallback when no local model fits', () => {
    const localOnly = META.filter((m) => m.name === 'qwen2.5:14b' || m.cloud)
    const tight: CardSnapshot = { freeMib: 5000, totalMib: 12288, usedMib: 7288 }
    const d = decideRoute(req(complex, { candidates: localOnly, card: tight }))
    expect(d.model).toBe('openai:openrouter::deepseek/deepseek-r1:free')
    expect(d.source).toBe('cloud-fallback')
    expect(d.cloud).toBe(true)
    expect(d.needMib).toBe(0)
    expect(d.changed).toBe(true)
    expect(d.reason).toMatch(/cloud/)
  })

  it('tries the smallest local model when nothing fits and cloud fallback is off', () => {
    const candidates = [meta('qwen2.5:14b'), meta('qwen2.5:7b')]
    const tight: CardSnapshot = { freeMib: 5000, totalMib: 12288, usedMib: 7288 }
    const d = decideRoute(
      req(complex, { candidates, card: tight, settings: { cloudFallback: false } }),
    )
    expect(d.model).toBe('qwen2.5:7b')
    expect(d.source).toBe('smallest')
    expect(d.fits).toBe(false)
    expect(d.reason).toMatch(/nothing fits/)
  })

  it('only considers cloud models in cloud mode', () => {
    const d = decideRoute(
      req(code, { appMode: 'cloud', activeModel: 'qwen3:8b' }),
    )
    expect(d.model).toBe('openai:openrouter::deepseek/deepseek-r1:free')
    expect(d.cloud).toBe(true)
    expect(d.needMib).toBe(0)
    expect(d.changed).toBe(true)
  })

  it('keeps the active model when it is within a point of the best fit', () => {
    const d = decideRoute(req(code, { activeModel: 'qwen3:8b' }))
    expect(d.model).toBe('qwen3:8b')
    expect(d.source).toBe('keep')
    expect(d.changed).toBe(false)
    expect(d.reason).toMatch(/^Kept Qwen3 8B/)
  })

  it('honours a per-task pin even over a better ranked model', () => {
    const d = decideRoute(req(code, { settings: { pins: { code: 'qwen3:8b' } } }))
    expect(d.model).toBe('qwen3:8b')
    expect(d.source).toBe('pin')
    expect(d.reason).toMatch(/^Pinned Qwen3 8B for code/)
  })

  it('ignores a pin that does not fit', () => {
    const tight: CardSnapshot = { freeMib: 1000, totalMib: 12288, usedMib: 11288 }
    const d = decideRoute(
      req(code, {
        card: tight,
        settings: { pins: { code: 'qwen3:8b' }, cloudFallback: false },
      }),
    )
    expect(d.source).toBe('smallest')
    expect(d.model).toBe('qwen2.5-coder:7b')
    expect(d.fits).toBe(false)
  })

  it('keeps the always-on model for simple chat only', () => {
    const chosen = decideRoute(req(simple, { settings: { alwaysOnModel: 'qwen2.5:1.5b' } }))
    expect(chosen.model).toBe('qwen2.5:1.5b')
    expect(chosen.source).toBe('always-on')
    expect(chosen.changed).toBe(true)

    // With headroom for both the pinned model and the code model (the pin
    // reserves its VRAM on the default 8 GB-free card).
    const roomy: CardSnapshot = { freeMib: 12000, totalMib: 12288, usedMib: 288 }
    const codePick = decideRoute(req(code, { card: roomy, settings: { alwaysOnModel: 'qwen2.5:1.5b' } }))
    expect(codePick.model).toBe('qwen2.5-coder:7b')
    expect(codePick.source).toBe('auto')
  })

  it('does not flip models for the same task inside the dwell window', () => {
    const candidates = [meta('qwen2.5:7b'), meta('qwen2.5-coder:7b')]
    const recent = { from: null, to: 'qwen2.5:7b', at: 1000, task: 'code' as const }
    const held = decideRoute(
      req(code, { candidates, activeModel: 'qwen2.5:7b', lastSwitch: recent, now: 3000, dwellMs: 10000 }),
    )
    expect(held.model).toBe('qwen2.5:7b')
    expect(held.source).toBe('dwell')
    expect(held.changed).toBe(false)

    const otherTask = decideRoute(
      req(code, {
        candidates,
        activeModel: 'qwen2.5:7b',
        lastSwitch: { ...recent, task: 'chat-complex' },
        now: 3000,
        dwellMs: 10000,
      }),
    )
    expect(otherTask.model).toBe('qwen2.5-coder:7b')
    expect(otherTask.source).toBe('auto')

    const later = decideRoute(
      req(code, { candidates, activeModel: 'qwen2.5:7b', lastSwitch: recent, now: 12000, dwellMs: 10000 }),
    )
    expect(later.model).toBe('qwen2.5-coder:7b')
    expect(later.source).toBe('auto')
  })

  it('relaxes capability requirements when no candidate has them', () => {
    const candidates = [meta('llama3.2:3b')]
    const d = decideRoute(req(code, { candidates }))
    expect(d.model).toBe('llama3.2:3b')
    expect(d.why.some((line) => line.includes('requirements relaxed'))).toBe(true)
  })

  it('does not reduce the choice to requirements alone: vision is required for screenshots', () => {
    const candidates = [meta('qwen2.5:7b'), meta('gemma3:12b')]
    const screenshot = classifyTask({ text: 'What is on this screen?', images: 1 })
    const d = decideRoute(req(screenshot, { candidates, card: { freeMib: 12000, totalMib: 12288, usedMib: 288 } }))
    expect(d.model).toBe('gemma3:12b')
    expect(d.why.some((line) => line.includes('vision'))).toBe(true)
  })

  it('leaves the model alone for media pipelines', () => {
    const image = classifyTask({ text: 'a teal robot', tab: 'create' })
    const d = decideRoute(req(image, { activeModel: 'qwen3:8b' }))
    expect(d.model).toBe('qwen3:8b')
    expect(d.changed).toBe(false)
    expect(d.source).toBe('none')
    expect(d.why[0]).toMatch(/image pipeline/)
  })

  it('reports unknown VRAM without blocking the decision', () => {
    const d = decideRoute(req(complex, { card: null }))
    expect(d.model).toBe('qwen3:8b')
    expect(d.availableMib).toBeNull()
    expect(d.fits).toBe(true)
    expect(d.why.some((line) => line.includes('VRAM unknown'))).toBe(true)
  })

  it('switches away from an active model that is not eligible in the current mode', () => {
    const d = decideRoute(req(complex, { appMode: 'cloud', activeModel: 'qwen3:8b' }))
    expect(d.cloud).toBe(true)
    expect(d.changed).toBe(true)
    expect(d.model).toBe('openai:openrouter::deepseek/deepseek-r1:free')
  })

  it('returns no model when no candidate exists', () => {
    const d = decideRoute(req(simple, { candidates: [] }))
    expect(d.model).toBeNull()
    expect(d.source).toBe('none')
    expect(d.changed).toBe(false)
    expect(d.reason).toMatch(/No chat model/)
  })
})

describe('always-on model reservation (VRAM pin)', () => {
  const tight: CardSnapshot = { freeMib: 5000, totalMib: 12288, usedMib: 7288 }

  it('reserves the pinned model its VRAM when another model loads', () => {
    const active = meta('llama3.2:3b')
    const always = meta('qwen2.5:14b')
    const candidates = [meta('qwen2.5-coder:7b'), active, always]
    const base = decideRoute(req(code, {
      candidates, card: tight, activeModel: active.name, settings: { cloudFallback: false },
    }))
    expect(base.model).toBe('qwen2.5-coder:7b')
    expect(base.source).toBe('auto')
    expect(base.fits).toBe(true)
    expect(base.availableMib).toBe(5000 + active.vramMib)

    const withPin = decideRoute(req(code, {
      candidates, card: tight, activeModel: active.name,
      settings: { cloudFallback: false, alwaysOnModel: always.name },
    }))
    expect(withPin.source).toBe('smallest')
    expect(withPin.fits).toBe(false)
    expect(withPin.availableMib).toBe(0)
  })

  it('does not reserve twice when the pinned model is already the active one', () => {
    const always = meta('qwen2.5:1.5b')
    const card: CardSnapshot = { freeMib: 7000, totalMib: 12288, usedMib: 5288 }
    const d = decideRoute(req(code, {
      card, activeModel: always.name, settings: { alwaysOnModel: always.name },
    }))
    expect(d.model).toBe('qwen2.5-coder:7b')
    expect(d.fits).toBe(true)
    expect(d.availableMib).toBe(7000)
  })

  it('keeps the pinned model chosen for simple chat while it is already loaded, even with no free VRAM', () => {
    const always = meta('qwen2.5:1.5b')
    const card: CardSnapshot = { freeMib: 200, totalMib: 12288, usedMib: 12088 }
    const d = decideRoute(req(simple, {
      card, activeModel: always.name, settings: { alwaysOnModel: always.name },
    }))
    expect(d.model).toBe(always.name)
    expect(d.source).toBe('always-on')
    expect(d.fits).toBe(true)
  })

  it('reserves the pinned model on a total-only reading too', () => {
    const always = meta('qwen2.5:7b')
    const candidates = [meta('qwen2.5-coder:7b'), always]
    const card: CardSnapshot = { freeMib: null, totalMib: 12288, usedMib: null }
    const base = decideRoute(req(code, { candidates, card, settings: { cloudFallback: false } }))
    expect(base.model).toBe('qwen2.5-coder:7b')

    const withPin = decideRoute(req(code, {
      candidates, card, settings: { cloudFallback: false, alwaysOnModel: always.name },
    }))
    expect(withPin.model).toBe(always.name)
    expect(withPin.availableMib).toBe(12288 - 1024)
  })
})
