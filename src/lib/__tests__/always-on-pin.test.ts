/**
 * The always-on model pinned in Settings > Models & Routing must resolve to the
 * holder + bare id Rust pins (src-tauri/src/commands/always_on.rs):
 *   - `openai::<name>` with an engine row (or the default engine slot) → engine
 *   - `openai::<name>` / `openai:<entry>::<id>` with an LM Studio row or entry → lmstudio
 *   - Ollama's bare id (or `ollama::<id>`) → ollama
 *   - cloud / own-key models → no pin at all
 * and the helper predicates must recognize only that model.
 *
 * Run: npx vitest run src/lib/__tests__/always-on-pin.test.ts
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  alwaysOnEnginePinned,
  alwaysOnLmStudioPinned,
  alwaysOnOllamaPinned,
  normalizeAlwaysOnModel,
  resetAlwaysOnPinSyncForTests,
  resolveAlwaysOnPin,
  syncAlwaysOnPinToRust,
  type AlwaysOnPin,
} from '../always-on-pin'
import { PNY_ENGINE_NAME } from '../engine-name'
import { useModelStore } from '../../stores/modelStore'
import { useProviderStore } from '../../stores/providerStore'
import { useRouterStore } from '../../stores/routerStore'
import { vi } from 'vitest'

const PROVIDERS0 = useProviderStore.getState().providers
const ENTRIES0 = useProviderStore.getState().openaiEntries
const MODELS0 = useModelStore.getState().models

function rows(models: Array<Record<string, unknown>>): void {
  useModelStore.setState({ models: models as never })
}

function entry(entryId: string, name: string): void {
  useProviderStore.setState({ openaiEntries: [{ entryId, name }] as never })
}

beforeEach(() => {
  useRouterStore.setState({ alwaysOnModel: null })
  useModelStore.setState({ models: [] })
  useProviderStore.setState({ providers: PROVIDERS0, openaiEntries: [] })
})

afterEach(() => {
  resetAlwaysOnPinSyncForTests()
  useRouterStore.setState({ alwaysOnModel: null })
  useModelStore.setState({ models: MODELS0 })
  useProviderStore.setState({ providers: PROVIDERS0, openaiEntries: ENTRIES0 })
  vi.restoreAllMocks()
})

describe('normalizeAlwaysOnModel matches the Rust model_key', () => {
  it('folds prefix, case, .gguf and :latest', () => {
    expect(normalizeAlwaysOnModel('openai::Qwen3-8B.GGUF')).toBe('qwen3-8b')
    expect(normalizeAlwaysOnModel('openai:lmstudio-1::Qwen3-8B')).toBe('qwen3-8b')
    expect(normalizeAlwaysOnModel('ollama::qwen2.5:1.5b')).toBe('qwen2.5:1.5b')
    expect(normalizeAlwaysOnModel('qwen2.5:1.5b:latest')).toBe('qwen2.5:1.5b')
    expect(normalizeAlwaysOnModel('  Qwen3-8B.gguf  ')).toBe('qwen3-8b')
    expect(normalizeAlwaysOnModel('')).toBe('')
  })
})

describe('resolveAlwaysOnPin', () => {
  it('resolves Ollama, prefixed or bare', () => {
    expect(resolveAlwaysOnPin('qwen2.5:1.5b')).toEqual({ holder: 'ollama', model: 'qwen2.5:1.5b' })
    expect(resolveAlwaysOnPin('ollama::qwen2.5:1.5b:latest')).toEqual({ holder: 'ollama', model: 'qwen2.5:1.5b' })
  })

  it('resolves the PNY Engine from the model row, and from the default slot', () => {
    rows([{ name: 'openai::Qwen3-8B', provider: 'openai', providerName: PNY_ENGINE_NAME }])
    expect(resolveAlwaysOnPin('openai::Qwen3-8B')).toEqual({ holder: 'engine', model: 'qwen3-8b' })
    // No row yet: the default `openai` slot is the engine.
    useModelStore.setState({ models: [] })
    expect(resolveAlwaysOnPin('openai::Qwen3-8B')).toEqual({ holder: 'engine', model: 'qwen3-8b' })
  })

  it('never pins the engine for an additional OpenAI-compatible entry', () => {
    rows([{ name: 'openai:extra-1::Qwen3-8B', provider: 'openai', providerName: PNY_ENGINE_NAME, providerEntry: 'extra-1' }])
    expect(resolveAlwaysOnPin('openai:extra-1::Qwen3-8B')).toBeNull()
  })

  it('resolves LM Studio from an extra entry, or from the slot when it is LM Studio', () => {
    entry('lm-1', 'LM Studio')
    expect(resolveAlwaysOnPin('openai:lm-1::qwen3-8b')).toEqual({ holder: 'lmstudio', model: 'qwen3-8b' })

    useProviderStore.setState({ openaiEntries: [] })
    rows([{ name: 'openai::qwen3-8b', provider: 'openai', providerName: 'LM Studio' }])
    expect(resolveAlwaysOnPin('openai::qwen3-8b')).toEqual({ holder: 'lmstudio', model: 'qwen3-8b' })
  })

  it('gives cloud and own-key models no pin', () => {
    entry('openrouter', 'OpenRouter')
    expect(resolveAlwaysOnPin('openai:openrouter::qwen/qwen3-8b:free')).toBeNull()
    rows([{ name: 'openai:openrouter::qwen/qwen3-8b:free', provider: 'openai', providerName: 'OpenRouter' }])
    expect(resolveAlwaysOnPin('openai:openrouter::qwen/qwen3-8b:free')).toBeNull()
    rows([{ name: 'anthropic::claude-sonnet-4', provider: 'anthropic', providerName: 'Anthropic' }])
    expect(resolveAlwaysOnPin('anthropic::claude-sonnet-4')).toBeNull()
    expect(resolveAlwaysOnPin('')).toBeNull()
    expect(resolveAlwaysOnPin(null)).toBeNull()
  })
})

describe('the pinned-model predicates', () => {
  it('match only the pinned holder and bare id', () => {
    rows([{ name: 'openai::Qwen3-8B', provider: 'openai', providerName: PNY_ENGINE_NAME }])
    useRouterStore.setState({ alwaysOnModel: 'openai::Qwen3-8B' })
    expect(alwaysOnEnginePinned('qwen3-8b')).toBe(true)
    expect(alwaysOnEnginePinned('Qwen3-8B.gguf')).toBe(true)
    expect(alwaysOnEnginePinned('other-model')).toBe(false)
    expect(alwaysOnOllamaPinned('qwen3-8b')).toBe(false)
    expect(alwaysOnLmStudioPinned('qwen3-8b')).toBe(false)

    useRouterStore.setState({ alwaysOnModel: 'qwen2.5:1.5b' })
    expect(alwaysOnOllamaPinned('qwen2.5:1.5b')).toBe(true)
    expect(alwaysOnOllamaPinned('qwen2.5:1.5b:latest')).toBe(true)
    expect(alwaysOnEnginePinned('qwen3-8b')).toBe(false)
  })

  it('never match when nothing is pinned or the pin resolves to no holder', () => {
    expect(alwaysOnEnginePinned('qwen3-8b')).toBe(false)
    useRouterStore.setState({ alwaysOnModel: 'anthropic::claude-sonnet-4' })
    expect(alwaysOnOllamaPinned('qwen3-8b')).toBe(false)
    expect(alwaysOnLmStudioPinned('qwen3-8b')).toBe(false)
  })
})

describe('syncAlwaysOnPinToRust', () => {
  it('sends the resolved holder + model once and nothing outside Tauri', async () => {
    // Node has no Tauri: nothing is called (and nothing throws).
    await expect(syncAlwaysOnPinToRust({ holder: 'ollama', model: 'qwen2.5:1.5b' })).resolves.toBeUndefined()
    const pin: AlwaysOnPin = { holder: 'engine', model: 'qwen3-8b' }
    expect(resolveAlwaysOnPin('openai::Qwen3-8B')).toEqual(pin)
  })
})
