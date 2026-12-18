import { describe, expect, it } from 'vitest'
import {
  buildRegistry,
  inferMeta,
  metaFor,
  normalizeModelBase,
  parseParamsB,
  parseQuant,
} from '../registry'

const MB = 1024 * 1024
const GB = 1024 * MB

describe('model registry (A2)', () => {
  it('strips provider prefix, folder and .gguf for the bare base', () => {
    expect(normalizeModelBase('ollama::qwen3:8b')).toBe('qwen3:8b')
    expect(normalizeModelBase('openai::C:\\models\\qwen3-8b.gguf')).toBe('qwen3-8b')
    expect(normalizeModelBase('openai:openrouter::qwen/qwen3-8b:free')).toBe('qwen3-8b:free')
  })

  it('reads parameters from the name or Ollama details, details first', () => {
    expect(parseParamsB('qwen3:8b')).toBe(8)
    expect(parseParamsB('llama3.2:3b')).toBe(3)
    expect(parseParamsB('qwen2.5:0.5b')).toBe(0.5)
    expect(parseParamsB('Llama-3.1-8B-Instruct')).toBe(8)
    expect(parseParamsB('qwen3:8b', { parameter_size: '8.2B' })).toBe(8.2)
    expect(parseParamsB('my-model:latest')).toBeNull()
  })

  it('reads quantisation from details or the file name', () => {
    expect(parseQuant('qwen3:8b', { quantization_level: 'Q4_K_M' })).toBe('Q4_K_M')
    expect(parseQuant('qwen3-8b-q8_0')).toBe('Q8_0')
    expect(parseQuant('gemma3-12b-it-iq4_xs')).toBe('IQ4_XS')
    expect(parseQuant('gemma3:12b')).toBeNull()
  })

  it('infers a known local model from the seed table and its row size', () => {
    const meta = inferMeta({
      name: 'qwen3:8b',
      provider: 'ollama',
      size: Math.round(4.7 * GB),
      contextLength: 40960,
      supportsTools: true,
      details: { parameter_size: '8.2B', quantization_level: 'Q4_K_M' },
    })
    expect(meta.label).toBe('Qwen3 8B')
    expect(meta.family).toBe('Qwen3')
    expect(meta.paramsB).toBe(8)
    expect(meta.quant).toBe('Q4_K_M')
    expect(meta.vramMib).toBe(5710)
    expect(meta.speedTier).toBe(3)
    expect(meta.qualityTier).toBe(4)
    expect(meta.capabilities).toEqual(expect.arrayContaining(['tools', 'code', 'reasoning']))
    expect(meta.contextTokens).toBe(40960)
    expect(meta.cloud).toBe(false)
    expect(meta.free).toBe(false)
    expect(meta.source).toBe('seed')
  })

  it('infers a model outside the seed table from its own row', () => {
    const meta = inferMeta({
      name: 'my-fine-tune:latest',
      provider: 'ollama',
      size: 4200 * MB,
      details: { parameter_size: '7.6B' },
    })
    expect(meta.family).toBe('My Fine Tune')
    expect(meta.label).toBe('My Fine Tune 7.6B')
    expect(meta.paramsB).toBe(7.6)
    expect(meta.vramMib).toBe(Math.ceil(4200 * 1.08) + 512)
    expect(meta.qualityTier).toBe(3)
    expect(meta.speedTier).toBe(4)
    expect(meta.source).toBe('inferred')
  })

  it('flags a free cloud catalogue row as cloud, zero VRAM and free', () => {
    const [meta] = buildRegistry(
      [
        {
          name: 'openai:openrouter::qwen/qwen3-8b:free',
          provider: 'openai',
          providerName: 'OpenRouter',
          contextLength: 32768,
          supportsTools: true,
        },
      ],
      { cloudFor: () => true },
    )
    expect(meta.cloud).toBe(true)
    expect(meta.free).toBe(true)
    expect(meta.vramMib).toBe(0)
    expect(meta.label).toBe('Qwen3 8B')
    expect(meta.qualityTier).toBe(3)
    expect(meta.speedTier).toBe(5)
    expect(meta.contextTokens).toBe(32768)
  })

  it('treats Groq rows as free cloud models', () => {
    const meta = inferMeta({
      name: 'openai:groq-1a2b::llama-3.3-70b-versatile',
      provider: 'openai',
      providerName: 'Groq',
    }, { cloud: true })
    expect(meta.cloud).toBe(true)
    expect(meta.free).toBe(true)
    expect(meta.vramMib).toBe(0)
    expect(meta.family).toBe('Llama 3')
    expect(meta.qualityTier).toBe(4)
  })

  it('marks uncensored community models and honours explicit capability flags', () => {
    const dolphin = inferMeta({ name: 'dolphin3:8b', provider: 'ollama' })
    expect(dolphin.capabilities).toContain('uncensored')
    const noTools = inferMeta({ name: 'qwen3:8b', provider: 'ollama', supportsTools: false })
    expect(noTools.capabilities).not.toContain('tools')
    const vision = inferMeta({ name: 'some-model:7b', provider: 'ollama', supportsVision: true })
    expect(vision.capabilities).toContain('vision')
  })

  it('skips non-text rows and duplicates, and lets overrides win', () => {
    const metas = buildRegistry(
      [
        { name: 'qwen3:8b', type: 'text', size: 4.7 * GB },
        { name: 'qwen3:8b', type: 'text', size: 4.7 * GB },
        { name: 'flux-schnell:latest', type: 'image' },
      ],
      {
        overrides: {
          'qwen3:8b': {
            name: 'qwen3:8b',
            vramMib: 4096,
            qualityTier: 5,
            capabilities: ['code'],
            contextTokens: 16384,
          },
        },
      },
    )
    expect(metas).toHaveLength(1)
    const meta = metas[0]
    expect(meta.vramMib).toBe(4096)
    expect(meta.qualityTier).toBe(5)
    expect(meta.capabilities).toEqual(['code'])
    expect(meta.contextTokens).toBe(16384)
    expect(meta.source).toBe('override')
  })

  it('metaFor finds one row by exact name', () => {
    const rows = [{ name: 'qwen3:8b', provider: 'ollama' }]
    expect(metaFor(rows, 'qwen3:8b')?.family).toBe('Qwen3')
    expect(metaFor(rows, 'missing')).toBeNull()
  })
})
