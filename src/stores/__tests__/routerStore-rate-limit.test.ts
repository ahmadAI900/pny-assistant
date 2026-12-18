import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_RATE_LIMIT_WAIT_MS, useRouterStore } from '../routerStore'

describe('routerStore.noteRateLimit', () => {
  beforeEach(() => {
    useRouterStore.setState({ rateLimitedUntil: {} })
  })

  it('remembers the wait the server named', () => {
    const now = 1_000_000
    useRouterStore.getState().noteRateLimit('openai:openrouter::a', 30_000, now)
    expect(useRouterStore.getState().rateLimitedUntil['openai:openrouter::a']).toBe(now + 30_000)
  })

  it('uses the default window when no Retry-After came, and caps absurd ones', () => {
    const now = 1_000_000
    useRouterStore.getState().noteRateLimit('a', undefined, now)
    expect(useRouterStore.getState().rateLimitedUntil['a']).toBe(now + DEFAULT_RATE_LIMIT_WAIT_MS)
    useRouterStore.getState().noteRateLimit('b', 30 * 24 * 60 * 60_000, now)
    expect(useRouterStore.getState().rateLimitedUntil['b']).toBe(now + 60 * 60_000)
  })

  it('drops windows that already ran out', () => {
    const now = 1_000_000
    useRouterStore.getState().noteRateLimit('old', 1_000, now)
    useRouterStore.getState().noteRateLimit('new', 60_000, now + 5_000)
    const map = useRouterStore.getState().rateLimitedUntil
    expect(map['old']).toBeUndefined()
    expect(map['new']).toBe(now + 65_000)
  })
})
