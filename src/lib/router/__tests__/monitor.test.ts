import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CardReading } from '../../vram-room'
import {
  cardForRouting,
  CARD_FRESH_MS,
  freshCardReading,
  lastCardReading,
  refreshCardReading,
  resetCardReadingCacheForTests,
  snapshotFromReading,
} from '../monitor'

const card = (free: number, total = 12288): CardReading => ({
  freeMib: free,
  totalMib: total,
  usedMib: total - free,
  unified: false,
})

describe('VRAM reading cache for the router', () => {
  beforeEach(() => resetCardReadingCacheForTests())
  afterEach(() => resetCardReadingCacheForTests())

  it('uses a fresh cached reading without asking the backend again', async () => {
    const reading = card(6000)
    await refreshCardReading({ read: async () => reading, now: 1000 })
    const read = vi.fn(async () => card(1))

    const got = await cardForRouting({ read, now: 1000 + CARD_FRESH_MS })

    expect(got).toBe(reading)
    expect(read).not.toHaveBeenCalled()
  })

  it('reads again when the cached reading has gone stale', async () => {
    await refreshCardReading({ read: async () => card(6000), now: 1000 })
    const newer = card(9000)
    const read = vi.fn(async () => newer)

    const got = await cardForRouting({ read, now: 1000 + CARD_FRESH_MS + 1 })

    expect(read).toHaveBeenCalledTimes(1)
    expect(got).toBe(newer)
    expect(freshCardReading(CARD_FRESH_MS, 1000 + CARD_FRESH_MS + 1)).toBe(newer)
  })

  it('returns the last reading when a stale refresh takes longer than the wait', async () => {
    await refreshCardReading({ read: async () => card(6000), now: 0 })
    let finish: (value: CardReading) => void = () => {}
    const slow = new Promise<CardReading>((resolve) => {
      finish = resolve
    })
    const inputNow = 10_000

    const got = await cardForRouting({
      read: () => slow,
      now: inputNow,
      timeoutMs: 10,
    })

    expect(got?.freeMib).toBe(6000)
    const late = card(8000)
    finish(late)
    await vi.waitFor(() => expect(freshCardReading(CARD_FRESH_MS, inputNow)?.freeMib).toBe(8000))
    expect(lastCardReading()?.reading?.freeMib).toBe(8000)
  })

  it('shares one backend call between concurrent refreshes', async () => {
    const first = card(5000)
    const read = vi.fn(async () => first)

    const [a, b] = await Promise.all([refreshCardReading({ read, now: 50 }), refreshCardReading({ read, now: 50 })])

    expect(read).toHaveBeenCalledTimes(1)
    expect(a).toBe(first)
    expect(b).toBe(first)
  })

  it('resolves to null outside Tauri when no reading was cached', async () => {
    const got = await cardForRouting({ now: 1000, timeoutMs: 50 })

    expect(got).toBeNull()
  })

  it('turns a reading into the policy snapshot', () => {
    const snapshot = snapshotFromReading(card(7000, 12288))

    expect(snapshot).toEqual({ freeMib: 7000, totalMib: 12288, usedMib: 5288, unified: false })
    expect(snapshotFromReading(null)).toBeNull()
  })
})
