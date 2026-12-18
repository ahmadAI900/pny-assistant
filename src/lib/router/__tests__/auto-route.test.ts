import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AIModel } from '../../../types/models'
import { useModelStore } from '../../../stores/modelStore'
import { useProviderStore } from '../../../stores/providerStore'
import { useRouterStore } from '../../../stores/routerStore'
import { autoRouteForSend } from '../auto-route'
import { refreshCardReading, resetCardReadingCacheForTests } from '../monitor'
import { registerModelSwitcher } from '../switch-model'
import type { RegistryModelInput } from '../registry'

function localRow(name: string, size = 0): RegistryModelInput {
  return {
    name,
    type: 'text',
    provider: 'ollama',
    providerName: 'Ollama',
    size,
    details: {
      parameter_size: '',
      quantization_level: 'Q4_K_M',
    },
  }
}

function cloudRow(name: string, provider: string, providerName: string): RegistryModelInput {
  return {
    name,
    type: 'text',
    provider,
    providerName,
  }
}

const originalSetActiveModel = useModelStore.getState().setActiveModel
const originalOpenaiEntries = useProviderStore.getState().openaiEntries

function setupModels(rows: RegistryModelInput[], activeModel: string | null, setActiveModel = vi.fn()) {
  useModelStore.setState({
    models: rows as unknown as AIModel[],
    activeModel,
    setActiveModel,
  })
  return setActiveModel
}

function resetRouter(overrides: Partial<ReturnType<typeof useRouterStore.getState>> = {}) {
  useRouterStore.setState({
    autoMode: true,
    pins: {},
    vramMarginMib: 1024,
    alwaysOnModel: null,
    cloudFallback: true,
    metaOverrides: {},
    log: [],
    lastDecision: null,
    lastSwitch: null,
    ...overrides,
  })
}

describe('autoRouteForSend', () => {
  beforeEach(() => {
    resetRouter()
    resetCardReadingCacheForTests()
  })

  afterEach(() => {
    useModelStore.setState({ setActiveModel: originalSetActiveModel })
    useProviderStore.setState({ openaiEntries: originalOpenaiEntries })
    resetCardReadingCacheForTests()
  })

  it('switches from a general model to the coder model for a code request', async () => {
    const setActiveModel = setupModels(
      [localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b')],
      'qwen2.5:7b',
      vi.fn((name: string | null) => {
        useModelStore.setState({ activeModel: name })
      }),
    )

    const outcome = await autoRouteForSend({
      text: 'Fix this bug: TypeError in src/app.ts',
      activeModel: 'qwen2.5:7b',
      appMode: 'local',
      now: 1000,
    })

    expect(outcome?.guess.task).toBe('code')
    expect(outcome?.decision.model).toBe('qwen2.5-coder:7b')
    expect(outcome?.decision.source).toBe('auto')
    expect(outcome?.switched).toBe(true)
    expect(setActiveModel).toHaveBeenCalledWith('qwen2.5-coder:7b')
    expect(useModelStore.getState().activeModel).toBe('qwen2.5-coder:7b')
    expect(useRouterStore.getState().log[0]).toMatchObject({
      model: 'qwen2.5-coder:7b',
      task: 'code',
      changed: true,
    })
    expect(useRouterStore.getState().lastSwitch).toMatchObject({
      from: 'qwen2.5:7b',
      to: 'qwen2.5-coder:7b',
      at: 1000,
      task: 'code',
    })
  })

  it('keeps the active model for a short simple message', async () => {
    const setActiveModel = setupModels([localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b')], 'qwen2.5:7b')

    const outcome = await autoRouteForSend({
      text: 'hey there, how are you?',
      activeModel: 'qwen2.5:7b',
      appMode: 'local',
      now: 2000,
    })

    expect(outcome?.guess.task).toBe('chat-simple')
    expect(outcome?.decision.source).toBe('keep')
    expect(outcome?.decision.model).toBe('qwen2.5:7b')
    expect(outcome?.switched).toBe(false)
    expect(setActiveModel).not.toHaveBeenCalled()
    expect(useRouterStore.getState().lastDecision?.model).toBe('qwen2.5:7b')
    expect(useRouterStore.getState().lastSwitch).toBeNull()
  })

  it('does nothing when Auto mode is off', async () => {
    resetRouter({ autoMode: false })
    const setActiveModel = setupModels([localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b')], 'qwen2.5:7b')

    const outcome = await autoRouteForSend({
      text: 'Fix this bug: TypeError in src/app.ts',
      activeModel: 'qwen2.5:7b',
      appMode: 'local',
    })

    expect(outcome).toBeNull()
    expect(setActiveModel).not.toHaveBeenCalled()
    expect(useRouterStore.getState().log).toEqual([])
    expect(useRouterStore.getState().lastDecision).toBeNull()
  })

  it('leaves image, video and voice sends to their own pipelines', async () => {
    const setActiveModel = setupModels([localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b')], 'qwen2.5:7b')

    const image = await autoRouteForSend({ text: 'draw a cat in space', activeModel: 'qwen2.5:7b' })
    const video = await autoRouteForSend({ text: 'generate me a short video of rain', activeModel: 'qwen2.5:7b' })
    const voice = await autoRouteForSend({ text: 'hello', tab: 'voice', activeModel: 'qwen2.5:7b' })

    expect(image).toBeNull()
    expect(video).toBeNull()
    expect(voice).toBeNull()
    expect(setActiveModel).not.toHaveBeenCalled()
    expect(useRouterStore.getState().log).toEqual([])
  })

  it('does not route without an active model or with only one candidate', async () => {
    const setActiveModel = setupModels([localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b')], null)
    expect(await autoRouteForSend({ text: 'Fix this bug in src/app.ts', activeModel: null })).toBeNull()

    setupModels([localRow('qwen2.5:7b')], 'qwen2.5:7b', setActiveModel)
    expect(await autoRouteForSend({ text: 'Fix this bug in src/app.ts', activeModel: 'qwen2.5:7b' })).toBeNull()

    expect(setActiveModel).not.toHaveBeenCalled()
    expect(useRouterStore.getState().log).toEqual([])
  })

  it('falls back to a free cloud model when no local model fits the VRAM reading', async () => {
    useProviderStore.setState({
      openaiEntries: [
        {
          id: 'openai',
          entryId: 'openrouter',
          name: 'OpenRouter',
          baseUrl: 'https://openrouter.ai/api/v1',
          isLocal: false,
          enabled: true,
          apiKey: '',
        },
      ],
    })
    const cloudName = 'openai:openrouter::deepseek/deepseek-r1:free'
    const setActiveModel = setupModels(
      [
        localRow('qwen3:14b'),
        localRow('qwen3:30b-a3b'),
        cloudRow(cloudName, 'openai', 'OpenRouter'),
      ],
      'qwen3:14b',
      vi.fn((name: string | null) => {
        useModelStore.setState({ activeModel: name })
      }),
    )
    await refreshCardReading({
      read: async () => ({ freeMib: 1000, totalMib: 12288, usedMib: 11288, unified: false }),
      now: 5000,
    })

    const outcome = await autoRouteForSend({
      text: 'Write a function that reverses a linked list in TypeScript',
      activeModel: 'qwen3:14b',
      appMode: 'local',
      now: 5000,
    })

    expect(outcome?.decision.model).toBe(cloudName)
    expect(outcome?.decision.source).toBe('cloud-fallback')
    expect(outcome?.decision.cloud).toBe(true)
    expect(outcome?.switched).toBe(true)
    expect(setActiveModel).toHaveBeenCalledWith(cloudName)
  })

  it('never picks a paid cloud model as fallback behind the Local switch', async () => {
    const paidName = 'pny-cloud::claude-sonnet-4'
    const setActiveModel = setupModels(
      [localRow('qwen3:14b'), localRow('qwen3:30b-a3b'), cloudRow(paidName, 'pny-cloud', 'PNY Cloud')],
      'qwen3:14b',
      vi.fn((name: string | null) => {
        useModelStore.setState({ activeModel: name })
      }),
    )
    await refreshCardReading({
      read: async () => ({ freeMib: 1000, totalMib: 12288, usedMib: 11288, unified: false }),
      now: 6000,
    })

    const outcome = await autoRouteForSend({
      text: 'Write a function that reverses a linked list in TypeScript',
      activeModel: 'qwen3:14b',
      appMode: 'local',
      now: 6000,
    })

    expect(outcome?.decision.cloud).toBe(false)
    expect(outcome?.decision.source).toBe('smallest')
    expect(setActiveModel).not.toHaveBeenCalledWith(paidName)
  })

  it('uses the registered switcher instead of the store fallback', async () => {
    const setActiveModel = setupModels([localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b')], 'qwen2.5:7b')
    const switcher = vi.fn(async (name: string) => {
      useModelStore.setState({ activeModel: name })
    })
    const unregister = registerModelSwitcher(switcher)
    try {
      const outcome = await autoRouteForSend({
        text: 'Fix this bug: TypeError in src/app.ts',
        activeModel: 'qwen2.5:7b',
        appMode: 'local',
        now: 7000,
      })

      expect(outcome?.switched).toBe(true)
      expect(switcher).toHaveBeenCalledWith('qwen2.5-coder:7b')
      expect(setActiveModel).not.toHaveBeenCalled()
    } finally {
      unregister()
    }
  })

  it('stays on the previous model and reports the failure when the switch throws', async () => {
    const setActiveModel = setupModels([localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b')], 'qwen2.5:7b')
    const unregister = registerModelSwitcher(async () => {
      throw new Error('engine busy')
    })
    try {
      const outcome = await autoRouteForSend({
        text: 'Fix this bug: TypeError in src/app.ts',
        activeModel: 'qwen2.5:7b',
        appMode: 'local',
        now: 9000,
      })

      expect(outcome).not.toBeNull()
      expect(outcome?.switched).toBe(false)
      expect(outcome?.decision.model).toBe('qwen2.5-coder:7b')
      expect(outcome?.decision.changed).toBe(false)
      expect(outcome?.decision.why.join(' ')).toContain('switch failed')
      expect(setActiveModel).not.toHaveBeenCalled()
      expect(useModelStore.getState().activeModel).toBe('qwen2.5:7b')
      expect(useRouterStore.getState().lastSwitch).toBeNull()
      expect(useRouterStore.getState().lastDecision?.changed).toBe(false)
    } finally {
      unregister()
    }
  })

  it('falls back to the next ranked model when the first switch throws', async () => {
    setupModels(
      [localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b'), localRow('qwen3:8b')],
      'qwen2.5:7b',
    )
    const attempts: string[] = []
    const unregister = registerModelSwitcher(async (name) => {
      attempts.push(name)
      if (name === 'qwen2.5-coder:7b') throw new Error('engine busy')
      useModelStore.setState({ activeModel: name })
    })
    try {
      const outcome = await autoRouteForSend({
        text: 'Fix this bug: TypeError in src/app.ts',
        activeModel: 'qwen2.5:7b',
        appMode: 'local',
        now: 8000,
      })

      expect(attempts).toEqual(['qwen2.5-coder:7b', 'qwen3:8b'])
      expect(outcome?.switched).toBe(true)
      expect(outcome?.decision.model).toBe('qwen3:8b')
      expect(outcome?.decision.changed).toBe(true)
      expect(outcome?.decision.reason).toContain('fallback')
      expect(outcome?.decision.why.join(' ')).toContain('could not be activated')
      expect(outcome?.decision.needMib).toBe(6144)
      expect(outcome?.decision.fallbackChain).not.toContain('qwen3:8b')
      expect(useModelStore.getState().activeModel).toBe('qwen3:8b')
      expect(useRouterStore.getState().lastSwitch).toMatchObject({
        from: 'qwen2.5:7b',
        to: 'qwen3:8b',
        at: 8000,
      })
    } finally {
      unregister()
    }
  })

  it('treats a switch that resolves without activating the model as failed and uses the fallback', async () => {
    setupModels(
      [localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b'), localRow('qwen3:8b')],
      'qwen2.5:7b',
    )
    const attempts: string[] = []
    const unregister = registerModelSwitcher(async (name) => {
      attempts.push(name)
      // The built-in engine path reports a failed start to the user and rolls
      // the store back instead of rejecting the promise.
      if (name === 'qwen2.5-coder:7b') return
      useModelStore.setState({ activeModel: name })
    })
    try {
      const outcome = await autoRouteForSend({
        text: 'Fix this bug: TypeError in src/app.ts',
        activeModel: 'qwen2.5:7b',
        appMode: 'local',
        now: 8500,
      })

      expect(attempts).toEqual(['qwen2.5-coder:7b', 'qwen3:8b'])
      expect(outcome?.switched).toBe(true)
      expect(outcome?.decision.model).toBe('qwen3:8b')
      expect(useModelStore.getState().activeModel).toBe('qwen3:8b')
    } finally {
      unregister()
    }
  })

  it('reports the failure on the primary model when every fallback also fails', async () => {
    setupModels(
      [localRow('qwen2.5:7b'), localRow('qwen2.5-coder:7b'), localRow('qwen3:8b')],
      'qwen2.5:7b',
    )
    const attempts: string[] = []
    const unregister = registerModelSwitcher(async (name) => {
      attempts.push(name)
      throw new Error('engine busy')
    })
    try {
      const outcome = await autoRouteForSend({
        text: 'Fix this bug: TypeError in src/app.ts',
        activeModel: 'qwen2.5:7b',
        appMode: 'local',
        now: 9000,
      })

      expect(attempts).toEqual(['qwen2.5-coder:7b', 'qwen3:8b'])
      expect(outcome?.switched).toBe(false)
      expect(outcome?.decision.model).toBe('qwen2.5-coder:7b')
      expect(outcome?.decision.changed).toBe(false)
      expect(outcome?.decision.why.join(' ')).toContain('switch failed')
      expect(useModelStore.getState().activeModel).toBe('qwen2.5:7b')
      expect(useRouterStore.getState().lastSwitch).toBeNull()
    } finally {
      unregister()
    }
  })

  it('does not route to a free cloud model whose provider entry is switched off', async () => {
    useProviderStore.setState({
      openaiEntries: [
        {
          id: 'openai',
          entryId: 'openrouter',
          name: 'OpenRouter',
          baseUrl: 'https://openrouter.ai/api/v1',
          isLocal: false,
          enabled: false,
          apiKey: '',
        },
      ],
    })
    const cloudName = 'openai:openrouter::deepseek/deepseek-r1:free'
    const setActiveModel = setupModels(
      [localRow('qwen3:14b'), localRow('qwen3:30b-a3b'), cloudRow(cloudName, 'openai', 'OpenRouter')],
      'qwen3:14b',
    )
    await refreshCardReading({
      read: async () => ({ freeMib: 1000, totalMib: 12288, usedMib: 11288, unified: false }),
      now: 9500,
    })

    const outcome = await autoRouteForSend({
      text: 'Write a function that reverses a linked list in TypeScript',
      activeModel: 'qwen3:14b',
      appMode: 'local',
      now: 9500,
    })

    expect(outcome?.decision.cloud).toBe(false)
    expect(outcome?.decision.source).toBe('smallest')
    expect(outcome?.decision.model).toBe('qwen3:14b')
    expect(outcome?.switched).toBe(false)
    expect(setActiveModel).not.toHaveBeenCalled()
  })
})
