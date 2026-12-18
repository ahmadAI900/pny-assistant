/**
 * The Code view is a chat-like send path of its own: it calls
 * `useCodex().sendInstruction` rather than `useChat().sendMessage`, so it never
 * passed through the auto-router. This guard keeps that wiring in place: the
 * run is classified as Code-view work, and the conversation is resolved and
 * claimed synchronously before the router is awaited so the send stays bound
 * to its own chat during a model switch.
 *
 * Run: npx vitest run src/hooks/__tests__/code-view-send-routes.test.ts
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const source = readFileSync(resolve(__dirname, '..', 'useCodex.ts'), 'utf8')
const runStart = source.indexOf('const runInstruction = useCallback(async')
const route = source.indexOf('await autoRouteForSend(', runStart)
const sendStart = source.indexOf('const sendInstruction = useCallback(async')

describe('Code view sends go through the auto-router', () => {
  it('classifies manual runs as Code-view work', () => {
    expect(route).toBeGreaterThan(-1)
    const block = source.slice(route - 30, route + 450)
    expect(block).toContain('const routed = await autoRouteForSend({')
    expect(block).toContain("tab: 'code',")
    expect(block).toContain('files: opts?.files?.length ?? 0,')
    expect(block).toContain('appMode: settings.appMode,')
    expect(block).toContain('if (routed?.switched && routed.decision.model) activeModel = routed.decision.model')
  })

  it('leaves loop passes, background wake-ups and locally handled commands alone', () => {
    const before = source.slice(runStart, route)
    expect(before).toContain('if (!opts?.loop && !opts?.hiddenUser && !slash?.command.handledLocally) {')
  })

  it('claims the conversation before awaiting the router and routes before the lane is picked', () => {
    const claim = source.indexOf('activeCodexRuns.set(convId, runToken)', runStart)
    expect(claim).toBeGreaterThan(-1)
    expect(route).toBeGreaterThan(claim)
    const lane = source.indexOf('const lane = laneOf(activeModel', runStart)
    expect(lane).toBeGreaterThan(route)
    const send = source.slice(sendStart, sendStart + 900)
    expect(send).not.toContain('autoRouteForSend')
    expect(send).toContain('await runInstruction(rawInstruction, opts)')
  })
})
