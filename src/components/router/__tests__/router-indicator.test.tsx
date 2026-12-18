// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { AIModel } from '../../../types/models'
import type { RouteDecision } from '../../../lib/router/types'
import { useModelStore } from '../../../stores/modelStore'
import { ROUTER_DEFAULTS, useRouterStore } from '../../../stores/routerStore'
import { RouterIndicator } from '../RouterIndicator'

function textModel(name: string): AIModel {
  return {
    name,
    model: name,
    size: 0,
    digest: '',
    modified_at: '',
    details: { parent_model: '', format: 'gguf', family: '', families: [], parameter_size: '', quantization_level: 'Q4_K_M' },
    type: 'text',
    provider: 'ollama',
    providerName: 'Ollama',
  }
}

const lastDecision: RouteDecision = {
  model: 'ollama::qwen2.5-coder:7b',
  task: 'code',
  changed: true,
  needMib: 5632,
  availableMib: 9000,
  marginMib: 1024,
  fits: true,
  cloud: false,
  source: 'auto',
  reason: 'Chose Qwen2.5 Coder 7B: code, 5.5 GB fits (quality 4/5, speed 3/5).',
  why: ['Task: code — programming request.', 'Fits: 5.5 GB needed, 8.8 GB available.'],
  fallbackChain: ['ollama::qwen3:8b'],
}

describe('RouterIndicator', () => {
  beforeEach(() => {
    useRouterStore.setState({
      ...ROUTER_DEFAULTS,
      pins: {},
      metaOverrides: {},
      log: [],
      lastDecision: null,
      lastSwitch: null,
    })
    useModelStore.setState({
      models: [textModel('ollama::qwen3:8b'), textModel('ollama::qwen2.5-coder:7b')],
      activeModel: 'ollama::qwen3:8b',
    })
  })

  afterEach(() => cleanup())

  it('opens the why panel and turns Auto off from the switch', () => {
    useRouterStore.setState({ lastDecision, log: [{ ...lastDecision, at: 1000 }] })
    render(<RouterIndicator />)

    const chip = screen.getByRole('button', { name: /Auto/i })
    fireEvent.click(chip)

    expect(screen.getByRole('dialog', { name: 'Model router' })).toBeTruthy()
    expect(screen.getAllByText(lastDecision.reason).length).toBeGreaterThan(0)
    expect(screen.getByText('Next: qwen3:8b')).toBeTruthy()
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('switch'))

    expect(useRouterStore.getState().autoMode).toBe(false)
    expect(screen.getByRole('button', { name: /Manual/i })).toBeTruthy()
  })

  it('pins a model for one task and clears the pin again', () => {
    render(<RouterIndicator />)
    fireEvent.click(screen.getByRole('button', { name: /Auto/i }))

    const select = screen.getByLabelText('Model for code')
    fireEvent.change(select, { target: { value: 'ollama::qwen2.5-coder:7b' } })
    expect(useRouterStore.getState().pins.code).toBe('ollama::qwen2.5-coder:7b')

    fireEvent.change(select, { target: { value: '' } })
    expect(useRouterStore.getState().pins.code).toBeUndefined()
  })

  it('applies the VRAM margin and the cloud fallback toggle', () => {
    render(<RouterIndicator />)
    fireEvent.click(screen.getByRole('button', { name: /Auto/i }))

    const margin = screen.getByLabelText('VRAM margin in MiB')
    fireEvent.change(margin, { target: { value: '2048' } })
    expect(useRouterStore.getState().vramMarginMib).toBe(2048)

    fireEvent.change(margin, { target: { value: '-50' } })
    expect(useRouterStore.getState().vramMarginMib).toBe(0)

    const fallback = screen.getByRole('checkbox', { name: /Free cloud fallback/i })
    fireEvent.click(fallback)
    expect(useRouterStore.getState().cloudFallback).toBe(false)
  })

  it('resets the router settings from the panel', () => {
    useRouterStore.setState({ autoMode: false, pins: { code: 'ollama::qwen3:8b' }, vramMarginMib: 4096 })
    render(<RouterIndicator />)
    fireEvent.click(screen.getByRole('button', { name: /Manual/i }))

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

    const state = useRouterStore.getState()
    expect(state.autoMode).toBe(true)
    expect(state.pins).toEqual({})
    expect(state.vramMarginMib).toBe(ROUTER_DEFAULTS.vramMarginMib)
    expect(screen.getByRole('button', { name: /Auto/i })).toBeTruthy()
  })
})
