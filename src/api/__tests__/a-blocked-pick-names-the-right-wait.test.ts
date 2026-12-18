/**
 * @vitest-environment jsdom
 *
 * A16 counter-check follow-up 02.09.: the composer's picker answers a blocked
 * PNY Engine pick with one sentence, and one of the three conditions it asks
 * about is not about our engine at all.
 *
 *   if (selectingLms || togglingLms || !tryAcquirePnyEngineSwap())
 *
 * The first two are the picker's own in-flight state and are also set while LM
 * STUDIO warms a model of its own. "The PNY Engine is still switching, one
 * moment." was then a sentence about something that was not happening, and the
 * person who read it went looking for an engine swap he never started.
 *
 * The bolt is what knows whether a swap of ours is running, so it decides
 * which of the two waits the user is actually in.
 *
 * Run: npx vitest run src/api/__tests__/a-blocked-pick-names-the-right-wait.test.ts
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const {
  PNY_ENGINE_SWAP_BUSY_NOTE, announcePnyEngineSwapBusy,
  LM_STUDIO_LOAD_BUSY_NOTE, announceLmStudioLoadBusy,
} = await import('../pny-engine-switch')
const { usePnyEngineSwitchStore, PNY_ENGINE_SWITCH_NOTE_MS } = await import('../../stores/pnyEngineSwitchStore')
const { __resetPnyEngineSwapLockForTests, tryAcquirePnyEngineSwap } = await import('../pny-engine-swap-lock')

function note() { return usePnyEngineSwitchStore.getState().note }

beforeEach(() => {
  usePnyEngineSwitchStore.setState({ note: null, tone: 'info', generation: 0 })
  __resetPnyEngineSwapLockForTests()
})
afterEach(() => {
  usePnyEngineSwitchStore.getState().dismiss()
  __resetPnyEngineSwapLockForTests()
})

describe('the sentence a blocked pick gets', () => {
  it('names LM Studio when LM Studio is the one loading', () => {
    announceLmStudioLoadBusy()
    expect(note()).toBe('LM Studio is still loading a model, one moment.')
    expect(note(), 'it still blames the PNY Engine').not.toBe(PNY_ENGINE_SWAP_BUSY_NOTE)
    expect(usePnyEngineSwitchStore.getState().tone, 'a wait is not a failure').toBe('info')
  })

  it('and the two sentences are not the same sentence', () => {
    expect(LM_STUDIO_LOAD_BUSY_NOTE).not.toBe(PNY_ENGINE_SWAP_BUSY_NOTE)
    expect(LM_STUDIO_LOAD_BUSY_NOTE.toLowerCase()).not.toContain('pny engine')
  })

  // NEGATIVE CONTROL: the PNY Engine line is untouched, holdWhile included. It
  // is the one that has to outlive a cold GGUF load (A14-6).
  it('leaves the PNY Engine line saying what it always said', () => {
    tryAcquirePnyEngineSwap()
    announcePnyEngineSwapBusy()
    expect(note()).toBe(PNY_ENGINE_SWAP_BUSY_NOTE)
  })

  // The picker has no render harness (see model-selector-lms.test.ts), so its
  // half is pinned by reading the source. The weaker proof, and labelled as
  // such: it catches the one sentence for both waits coming back, not a picker
  // that fails to render.
  it('and the picker asks the bolt which of the two waits it is in', () => {
    const src = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), '../../components/models/ModelSelector.tsx'),
      'utf8',
    )
    // The condition from A14-6 is unchanged: one condition, one answer, bolt
    // asked last so a blocked pick does not take it.
    expect(src).toContain('if (selectingLms || togglingLms || !tryAcquirePnyEngineSwap()) {')
    // And inside it, the split. `pnyEngineSwapInFlight()` is the only thing
    // that can tell an LM Studio load from a swap of ours.
    expect(src, 'the picker still says one sentence for both waits')
      .toContain('if ((selectingLms || togglingLms) && !pnyEngineSwapInFlight()) {')
    expect(src).toContain('announceLmStudioLoadBusy()')
    expect(src).toContain('announcePnyEngineSwapBusy()')
  })

  // NEGATIVE CONTROL: the LM Studio line is on the ordinary clock. It
  // describes a condition the picker holds in component state, which this
  // module cannot watch, so a hold here would be a line that never leaves.
  it('lets the LM Studio line clear itself', async () => {
    const { vi } = await import('vitest')
    vi.useFakeTimers()
    try {
      announceLmStudioLoadBusy()
      await vi.advanceTimersByTimeAsync(PNY_ENGINE_SWITCH_NOTE_MS + 100)
      expect(note(), 'the line never left').toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
