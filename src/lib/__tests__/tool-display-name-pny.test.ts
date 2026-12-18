/**
 * The PNY tools read as PNY, both letters capital, on the desktop row and on
 * the phone. The internal names stay (David, 01.12.2026: "PNY-Service").
 *
 * Run: npx vitest run src/lib/__tests__/tool-display-name-pny.test.ts
 */
import { describe, it, expect } from 'vitest'
import { PNY_TOOL_DISPLAY_NAMES, upperLu } from '../tool-display-name'
import { toolCallTitle } from '../tool-call-title'
import { toolTitle } from '../../mobile/screens/agent/parts/tool-words'
import { PNY_SERVICE, PNY_MODELS, PNY_DOWNLOAD, PNY_OPEN_SETTINGS } from '../settings-tool-names'

const EXPECTED: Array<[string, string]> = [
  [PNY_SERVICE, 'PNY Service'],
  [PNY_MODELS, 'PNY Models'],
  [PNY_DOWNLOAD, 'PNY Download'],
  [PNY_OPEN_SETTINGS, 'PNY Open Settings'],
]

describe('PNY tool names as a person reads them', () => {
  it('has a name for every PNY action tool, keyed by its internal name', () => {
    expect(Object.keys(PNY_TOOL_DISPLAY_NAMES).sort()).toEqual(EXPECTED.map(([n]) => n).sort())
  })

  it.each(EXPECTED)('%s reads as %s on the desktop row', (name, shown) => {
    expect(toolCallTitle(name, {}, 'completed').verb).toBe(shown)
    expect(toolCallTitle(name, {}, 'pending_approval').verb).toBe(`Wants to use ${shown}`)
  })

  it.each(EXPECTED)('%s reads as %s on the phone', (name, shown) => {
    expect(toolTitle(name)).toBe(shown)
  })

  it('never writes PNY, whatever the tool', () => {
    expect(toolCallTitle('pny_something_new', {}, 'completed').verb).toBe('PNY something new')
    expect(toolTitle('pny_something_new')).toBe('PNY something new')
    expect(upperLu('PNY service and pny models')).toBe('PNY service and PNY models')
  })

  it('leaves words that only contain pny alone', () => {
    expect(upperLu('Lucid lunch value')).toBe('Lucid lunch value')
    expect(toolCallTitle('git_status', {}, 'completed').verb).toBe('Git status')
  })

  it('keeps set_settings as it was', () => {
    expect(toolCallTitle('set_settings', {}, 'completed').verb).toBe('Set settings')
  })
})
