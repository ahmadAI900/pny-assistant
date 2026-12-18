/**
 * VRAM reading cache for the auto-router (01-REQUIREMENTS A1/A3).
 *
 * `readCard` is one backend call into `vram_reading` (nvidia-smi parse on
 * Windows, unified memory on a Mac). The router needs a reading on the send
 * path without adding a visible delay, so:
 *   - RouterBridge polls every second and refreshes this cache,
 *   - a send uses the cached value while it is fresh,
 *   - a send with a stale cache asks once, but only waits a short moment for
 *     the answer; a late reading still lands in the cache for the next send.
 * Outside Tauri (web build, tests) there is nothing to measure and the
 * function resolves to null at once.
 */

import { isTauri } from '../../api/backend'
import { readCard, type CardReading } from '../vram-room'
import type { CardSnapshot } from './types'

export const CARD_POLL_MS = 1000
/** A polled reading older than this is not trusted for a switch decision. */
export const CARD_FRESH_MS = 3000
/** How long a send waits for a fresh reading before deciding without one. */
export const CARD_WAIT_MS = 350

interface CacheEntry {
  reading: CardReading | null
  at: number
}

let cache: CacheEntry | null = null
let inflight: Promise<CardReading | null> | null = null

export interface CardReadDeps {
  read?: () => Promise<CardReading | null>
  now?: number
}

/** Last reading whose age is within `maxAgeMs`, or null. */
export function freshCardReading(maxAgeMs = CARD_FRESH_MS, now = Date.now()): CardReading | null {
  if (!cache || !cache.reading) return null
  return now - cache.at <= maxAgeMs ? cache.reading : null
}

/** The cache entry, fresh or stale, for diagnostics and the UI. */
export function lastCardReading(): { reading: CardReading | null; at: number } | null {
  return cache ? { reading: cache.reading, at: cache.at } : null
}

/** Ask the backend once; concurrent callers share the same call. */
export async function refreshCardReading(deps: CardReadDeps = {}): Promise<CardReading | null> {
  if (inflight) return inflight
  const read = deps.read ?? readCard
  const now = deps.now
  const run = (async () => {
    try {
      const reading = await read()
      cache = { reading, at: now ?? Date.now() }
      return reading
    } catch {
      cache = { reading: null, at: now ?? Date.now() }
      return null
    } finally {
      inflight = null
    }
  })()
  inflight = run
  return run
}

/**
 * A current reading for routing: the fresh cache when there is one, else one
 * backend call raced against a short timeout. Never throws.
 */
export async function cardForRouting(
  deps: CardReadDeps & { maxAgeMs?: number; timeoutMs?: number } = {},
): Promise<CardReading | null> {
  const now = deps.now ?? Date.now()
  const fresh = freshCardReading(deps.maxAgeMs ?? CARD_FRESH_MS, now)
  if (fresh) return fresh
  if (!deps.read && !isTauri()) return null

  const timeoutMs = deps.timeoutMs ?? CARD_WAIT_MS
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<CardReading | null>((resolve) => {
    timer = setTimeout(() => resolve(cache?.reading ?? null), timeoutMs)
  })
  try {
    return await Promise.race([refreshCardReading({ read: deps.read, now: deps.now }), late])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/** The policy's view of a reading. */
export function snapshotFromReading(reading: CardReading | null): CardSnapshot | null {
  if (!reading) return null
  return {
    freeMib: reading.freeMib,
    totalMib: reading.totalMib,
    usedMib: reading.usedMib,
    unified: reading.unified,
  }
}

/** Test seam: forget the cached reading and any in-flight read. */
export function resetCardReadingCacheForTests(): void {
  cache = null
  inflight = null
}
