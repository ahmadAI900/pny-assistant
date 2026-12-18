import { afterEach, describe, expect, it, vi } from 'vitest'
import { useModelStore } from '../../../stores/modelStore'
import { hasModelSwitcher, registerModelSwitcher, switchModelForRoute } from '../switch-model'

const originalSetActiveModel = useModelStore.getState().setActiveModel

describe('router model switch bridge', () => {
  afterEach(() => {
    useModelStore.setState({ setActiveModel: originalSetActiveModel })
  })

  it('falls back to the model store when no bridge is registered', async () => {
    const setActiveModel = vi.fn()
    useModelStore.setState({ setActiveModel })
    expect(hasModelSwitcher()).toBe(false)

    await switchModelForRoute('ollama::qwen3:8b')

    expect(setActiveModel).toHaveBeenCalledWith('ollama::qwen3:8b')
  })

  it('uses the registered activation path until it is cleaned up', async () => {
    const setActiveModel = vi.fn()
    useModelStore.setState({ setActiveModel })
    const switcher = vi.fn(async () => {})
    const unregister = registerModelSwitcher(switcher)
    expect(hasModelSwitcher()).toBe(true)

    await switchModelForRoute('ollama::qwen3:8b')
    expect(switcher).toHaveBeenCalledWith('ollama::qwen3:8b')
    expect(setActiveModel).not.toHaveBeenCalled()

    unregister()
    expect(hasModelSwitcher()).toBe(false)
    await switchModelForRoute('openai::gpt-4o-mini')
    expect(setActiveModel).toHaveBeenCalledWith('openai::gpt-4o-mini')
  })

  it('ignores empty model names', async () => {
    const switcher = vi.fn()
    const unregister = registerModelSwitcher(switcher)

    await switchModelForRoute('')

    expect(switcher).not.toHaveBeenCalled()
    unregister()
  })

  it('does not let an older cleanup remove a newer registration', async () => {
    const first = vi.fn()
    const second = vi.fn()
    const unregisterFirst = registerModelSwitcher(first)
    const unregisterSecond = registerModelSwitcher(second)

    unregisterFirst()
    await switchModelForRoute('qwen3:8b')

    expect(second).toHaveBeenCalledWith('qwen3:8b')
    expect(first).not.toHaveBeenCalled()
    unregisterSecond()
  })
})
