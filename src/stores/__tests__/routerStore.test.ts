import { beforeEach, describe, expect, it } from 'vitest'
import { ROUTER_DEFAULTS, useRouterStore } from '../routerStore'
import type { RouteDecision } from '../../lib/router/types'

function decision(patch: Partial<RouteDecision> = {}): RouteDecision {
  return {
    model: 'qwen3:8b',
    task: 'code',
    changed: true,
    needMib: 5710,
    availableMib: 8000,
    marginMib: 1024,
    fits: true,
    cloud: false,
    source: 'auto',
    reason: 'Chose Qwen3 8B: code, 5.6 GB fits (quality 4/5, speed 3/5).',
    why: ['Task: code.'],
    fallbackChain: [],
    ...patch,
  }
}

beforeEach(() => {
  useRouterStore.setState({
    ...ROUTER_DEFAULTS,
    pins: {},
    metaOverrides: {},
    log: [],
    lastDecision: null,
    lastSwitch: null,
  })
})

describe('router store', () => {
  it('starts in Auto mode with a 1 GB margin and cloud fallback on', () => {
    const s = useRouterStore.getState()
    expect(s.autoMode).toBe(true)
    expect(s.vramMarginMib).toBe(1024)
    expect(s.alwaysOnModel).toBeNull()
    expect(s.cloudFallback).toBe(true)
    expect(s.pins).toEqual({})
  })

  it('sets and clears per-task pins', () => {
    useRouterStore.getState().setPin('code', 'qwen2.5-coder:7b')
    useRouterStore.getState().setPin('chat-simple', 'llama3.2:3b')
    expect(useRouterStore.getState().pins).toEqual({
      code: 'qwen2.5-coder:7b',
      'chat-simple': 'llama3.2:3b',
    })
    useRouterStore.getState().setPin('code', null)
    expect(useRouterStore.getState().pins).toEqual({ 'chat-simple': 'llama3.2:3b' })
    useRouterStore.getState().setPin('code', '')
    expect(useRouterStore.getState().pins).toEqual({ 'chat-simple': 'llama3.2:3b' })
  })

  it('clamps the VRAM margin and treats garbage as the default', () => {
    const s = useRouterStore.getState()
    s.setVramMarginMib(-50)
    expect(useRouterStore.getState().vramMarginMib).toBe(0)
    s.setVramMarginMib(99_999)
    expect(useRouterStore.getState().vramMarginMib).toBe(8192)
    s.setVramMarginMib(Number.NaN)
    expect(useRouterStore.getState().vramMarginMib).toBe(1024)
    s.setVramMarginMib(1536.6)
    expect(useRouterStore.getState().vramMarginMib).toBe(1537)
  })

  it('stores an always-on model and clears it on an empty value', () => {
    useRouterStore.getState().setAlwaysOnModel('qwen2.5:1.5b')
    expect(useRouterStore.getState().alwaysOnModel).toBe('qwen2.5:1.5b')
    useRouterStore.getState().setAlwaysOnModel('')
    expect(useRouterStore.getState().alwaysOnModel).toBeNull()
  })

  it('edits and clears registry metadata overrides', () => {
    useRouterStore.getState().setMetaOverride('qwen3:8b', { name: 'qwen3:8b', vramMib: 6000, qualityTier: 5 })
    expect(useRouterStore.getState().metaOverrides['qwen3:8b']).toEqual({
      name: 'qwen3:8b',
      vramMib: 6000,
      qualityTier: 5,
    })
    useRouterStore.getState().setMetaOverride('qwen3:8b', null)
    expect(useRouterStore.getState().metaOverrides).toEqual({})
  })

  it('records a switched decision as the last switch and logs the reason', () => {
    const at = 1_700_000_000_000
    useRouterStore.getState().recordDecision(decision(), { from: 'llama3.2:3b', at })
    const s = useRouterStore.getState()
    expect(s.lastDecision?.model).toBe('qwen3:8b')
    expect(s.lastSwitch).toEqual({ from: 'llama3.2:3b', to: 'qwen3:8b', at, task: 'code' })
    expect(s.log).toHaveLength(1)
    expect(s.log[0].at).toBe(at)
    expect(s.log[0].reason).toContain('Qwen3 8B')
  })

  it('does not move the last switch when the decision kept the active model', () => {
    const at = 1000
    useRouterStore.getState().recordDecision(decision(), { from: 'llama3.2:3b', at })
    useRouterStore
      .getState()
      .recordDecision(decision({ changed: false, source: 'keep', model: 'qwen3:8b' }), {
        from: 'qwen3:8b',
        at: 2000,
      })
    const s = useRouterStore.getState()
    expect(s.lastSwitch?.at).toBe(1000)
    expect(s.log).toHaveLength(2)
    expect(s.log[0].source).toBe('keep')
  })

  it('keeps the decision log bounded to the newest 20 entries', () => {
    for (let i = 0; i < 25; i++) {
      useRouterStore.getState().recordDecision(decision({ model: `model-${i}` }), { at: i, from: null })
    }
    const log = useRouterStore.getState().log
    expect(log).toHaveLength(20)
    expect(log[0].model).toBe('model-24')
    expect(log[19].model).toBe('model-5')
  })

  it('clears the log and resets settings but keeps metadata overrides', () => {
    const s = useRouterStore.getState()
    s.setAutoMode(false)
    s.setPin('code', 'qwen3:8b')
    s.setCloudFallback(false)
    s.setVramMarginMib(2048)
    s.setMetaOverride('qwen3:8b', { name: 'qwen3:8b', qualityTier: 5 })
    s.recordDecision(decision(), { at: 5000, from: null })

    useRouterStore.getState().resetSettings()
    const after = useRouterStore.getState()
    expect(after.autoMode).toBe(true)
    expect(after.pins).toEqual({})
    expect(after.cloudFallback).toBe(true)
    expect(after.vramMarginMib).toBe(1024)
    expect(after.log).toEqual([])
    expect(after.lastDecision).toBeNull()
    expect(after.lastSwitch).toBeNull()
    expect(after.metaOverrides['qwen3:8b']).toEqual({ name: 'qwen3:8b', qualityTier: 5 })
  })
})
