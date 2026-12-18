/**
 * @vitest-environment jsdom
 *
 * "How it works" opens a card with the steps of the workflow. It shows the
 * steps in the app and loads nothing from an upstream site.
 *
 * Run: npx vitest run src/components/ui/__tests__/howto-video-large.test.tsx
 */
import { describe, it, expect, afterEach } from 'vitest'
import { createElement } from 'react'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

import { HowItWorks } from '../HowItWorks'
import { HOWTO } from '../../../lib/howto'

// jsdom has no ResizeObserver; the card only uses it to place itself.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver

afterEach(cleanup)

const TOPIC = Object.keys(HOWTO)[0]

function openCard(topic = TOPIC) {
  render(createElement(HowItWorks, { topic, variant: 'line' }))
  fireEvent.click(screen.getByText(HOWTO[topic].title))
  return screen.getByTestId(`howto-card-${topic}`)
}

describe('How it works', () => {
  it('shows the steps of the first film, with no video and no enlarge button', () => {
    const card = openCard()
    expect(card.querySelector('video')).toBeNull()
    expect(screen.queryByTestId('howto-enlarge')).toBeNull()
    expect(screen.queryByTestId('howto-guide')).toBeNull()
    expect(screen.getByTestId('howto-lines').textContent).toContain(HOWTO[TOPIC].films[0].steps[0].text)
  })

  it('switches films through the tabs when a topic has several', () => {
    const multi = Object.keys(HOWTO).find((k) => HOWTO[k].films.length > 1)!
    openCard(multi)
    const second = HOWTO[multi].films[1]
    fireEvent.click(screen.getByRole('button', { name: second.label }))
    expect(screen.getByTestId('howto-lines').textContent).toContain(second.steps[0].text)
  })

  it('Escape closes the card', () => {
    openCard()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByTestId(`howto-card-${TOPIC}`)).toBeNull()
  })

  it('a click beside the card closes it', () => {
    openCard()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByTestId(`howto-card-${TOPIC}`)).toBeNull()
  })
})
