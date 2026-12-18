import { describe, expect, it } from 'vitest'
import { isChatModelName, isNonChatModelName } from '../non-chat-models'

describe('isNonChatModelName', () => {
  it('knows the non-chat rows Groq lists beside its chat models', () => {
    expect(isNonChatModelName('whisper-large-v3')).toBe(true)
    expect(isNonChatModelName('whisper-large-v3-turbo')).toBe(true)
    expect(isNonChatModelName('canopylabs/orpheus-v1-english')).toBe(true)
    expect(isNonChatModelName('canopylabs/orpheus-arabic-saudi')).toBe(true)
    expect(isNonChatModelName('meta-llama/llama-prompt-guard-2-86m')).toBe(true)
    expect(isNonChatModelName('meta-llama/llama-prompt-guard-2-22m')).toBe(true)
    expect(isNonChatModelName('tts-1')).toBe(true)
    expect(isNonChatModelName('cohere/rerank-3')).toBe(true)
  })

  it('keeps real chat models, including ones with a special-sounding name', () => {
    expect(isNonChatModelName('llama3.2:3b')).toBe(false)
    expect(isNonChatModelName('openai/gpt-oss-20b')).toBe(false)
    expect(isNonChatModelName('qwen/qwen3.8-27b')).toBe(false)
    expect(isNonChatModelName('allam-2-7b')).toBe(false)
    expect(isNonChatModelName('openai/gpt-oss-safeguard-20b')).toBe(false)
    expect(isNonChatModelName('my-tts-finetuned-chat')).toBe(false)
    expect(isNonChatModelName('')).toBe(false)
  })
})

describe('isChatModelName', () => {
  it('drops embeddings and non-chat rows with one call', () => {
    const isEmbedding = (n: string) => n.includes('embed')
    expect(isChatModelName('llama3.2:3b', isEmbedding)).toBe(true)
    expect(isChatModelName('nomic-embed-text', isEmbedding)).toBe(false)
    expect(isChatModelName('whisper-large-v3', isEmbedding)).toBe(false)
  })
})
