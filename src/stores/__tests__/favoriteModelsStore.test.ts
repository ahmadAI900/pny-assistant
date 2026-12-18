import { beforeEach, describe, expect, it } from 'vitest'
import { FAVORITE_LIMIT, useFavoriteModelsStore } from '../favoriteModelsStore'

describe('favorite models (B3)', () => {
  beforeEach(() => {
    useFavoriteModelsStore.setState({ favorites: [] })
  })

  it('toggles a star on and off by full model name', () => {
    const s = () => useFavoriteModelsStore.getState()
    expect(s().isFavorite('openai:openrouter::qwen:free')).toBe(false)
    s().toggle('openai:openrouter::qwen:free')
    expect(s().isFavorite('openai:openrouter::qwen:free')).toBe(true)
    expect(s().favorites).toEqual(['openai:openrouter::qwen:free'])
    s().toggle('openai:openrouter::qwen:free')
    expect(s().isFavorite('openai:openrouter::qwen:free')).toBe(false)
    expect(s().favorites).toEqual([])
  })

  it('keeps the newest star first', () => {
    const s = () => useFavoriteModelsStore.getState()
    s().toggle('a')
    s().toggle('b')
    expect(s().favorites).toEqual(['b', 'a'])
  })

  it('does not grow past the limit', () => {
    const s = () => useFavoriteModelsStore.getState()
    for (let i = 0; i < FAVORITE_LIMIT + 5; i++) s().toggle(`model-${i}`)
    expect(s().favorites).toHaveLength(FAVORITE_LIMIT)
    expect(s().favorites[0]).toBe(`model-${FAVORITE_LIMIT + 4}`)
  })
})
