import { describe, it, expect } from 'vitest'
import { freeFirst, isFreeModel, isFreeRow, pricingIsFree } from '../free-models'

describe('pricingIsFree', () => {
  it('is free only when both prompt and completion are zero', () => {
    expect(pricingIsFree({ prompt: '0', completion: '0' })).toBe(true)
    expect(pricingIsFree({ prompt: 0, completion: 0 })).toBe(true)
    expect(pricingIsFree({ prompt: '0', completion: '0.000001' })).toBe(false)
    expect(pricingIsFree({ prompt: '0.000001', completion: '0' })).toBe(false)
  })

  it('treats a missing or unreadable price as unknown, not as zero', () => {
    expect(pricingIsFree(undefined)).toBe(false)
    expect(pricingIsFree({})).toBe(false)
    expect(pricingIsFree({ prompt: '0' })).toBe(false)
    expect(pricingIsFree({ prompt: '', completion: '' })).toBe(false)
    expect(pricingIsFree({ prompt: 'free', completion: 'free' })).toBe(false)
  })
})

describe('isFreeModel', () => {
  it('reads the provider suffix in the id or the name', () => {
    expect(isFreeModel({ id: 'qwen/qwen3-8b:free' })).toBe(true)
    expect(isFreeModel({ id: 'minimax-m2.5-free' })).toBe(true)
    expect(isFreeModel({ name: 'Something:free' })).toBe(true)
    expect(isFreeModel({ id: 'qwen/qwen3-8b' })).toBe(false)
  })

  it('does not take a word that merely contains "free" for the suffix', () => {
    expect(isFreeModel({ id: 'freenet-7b' })).toBe(false)
    expect(isFreeModel({ id: 'freeform-xl' })).toBe(false)
    expect(isFreeModel({ id: 'sugar-free-ish' })).toBe(false)
  })

  it('believes a zero price from the catalogue', () => {
    expect(isFreeModel({ id: 'vendor/model', pricing: { prompt: '0', completion: '0' } })).toBe(true)
    expect(isFreeModel({ id: 'vendor/model', pricing: { prompt: '0.0000005', completion: '0.000001' } })).toBe(false)
  })

  it('marks Groq rows free: its tier charges nothing per token', () => {
    expect(isFreeModel({ id: 'llama-3.3-70b', providerName: 'Groq' })).toBe(true)
    expect(isFreeModel({ id: 'gpt-4o', providerName: 'OpenAI' })).toBe(false)
  })
})

describe('freeFirst', () => {
  it('puts free rows first and keeps the order of the rest', () => {
    const rows = [
      { id: 'a' },
      { id: 'b', free: true },
      { id: 'c' },
      { id: 'd', free: true },
    ]
    expect(freeFirst(rows, isFreeRow).map((r) => r.id)).toEqual(['b', 'd', 'a', 'c'])
  })

  it('changes nothing when no row is free', () => {
    const rows: Array<{ id: string; free?: boolean }> = [{ id: 'a' }, { id: 'b' }]
    expect(freeFirst(rows, isFreeRow).map((r) => r.id)).toEqual(['a', 'b'])
  })
})
