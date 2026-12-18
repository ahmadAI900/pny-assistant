import { describe, expect, it } from 'vitest'
import { classifyTask } from '../classify'

describe('task classifier (A1)', () => {
  it('sends a short greeting to simple chat', () => {
    const guess = classifyTask({ text: 'hey, how are you?' })
    expect(guess.task).toBe('chat-simple')
    expect(guess.required).toEqual([])
  })

  it('recognises a code fence as a code task', () => {
    const guess = classifyTask({ text: 'Why does this fail?\n```ts\nconst x = y.z()\n```' })
    expect(guess.task).toBe('code')
    expect(guess.required).toContain('code')
  })

  it('recognises programming words without a fence', () => {
    const guess = classifyTask({ text: 'Write a Python function that sorts a list of dicts by key' })
    expect(guess.task).toBe('code')
  })

  it('adds vision to a code task when a screenshot is attached', () => {
    const guess = classifyTask({ text: 'Fix the bug in this TypeScript function', images: 2 })
    expect(guess.task).toBe('code')
    expect(guess.required).toEqual(expect.arrayContaining(['code', 'vision']))
  })

  it('treats an attached screenshot as a detailed chat with vision', () => {
    const guess = classifyTask({ text: 'What is on this screen?', images: 1 })
    expect(guess.task).toBe('chat-complex')
    expect(guess.required).toContain('vision')
  })

  it('treats an attached document as a detailed chat', () => {
    const guess = classifyTask({ text: 'summarise this', files: 1 })
    expect(guess.task).toBe('chat-complex')
    expect(guess.preferred).toContain('reasoning')
  })

  it('treats a long analytical question as a detailed chat', () => {
    const long = 'Explain step by step why ' + 'the quick brown fox '.repeat(20)
    expect(classifyTask({ text: long }).task).toBe('chat-complex')
    expect(classifyTask({ text: 'Compare these two plans and list the pros and cons' }).task).toBe(
      'chat-complex',
    )
  })

  it('routes Agent mode to agent-tool and asks for tools', () => {
    const guess = classifyTask({ text: 'open the folder and tidy the notes', agentMode: true })
    expect(guess.task).toBe('agent-tool')
    expect(guess.required).toEqual(['tools'])
  })

  it('routes Create-tab prompts to image or video generation', () => {
    expect(classifyTask({ text: 'a teal robot reading a book', tab: 'create' }).task).toBe('image')
    expect(classifyTask({ text: 'generate a video of waves at dusk', tab: 'create' }).task).toBe('video')
    expect(classifyTask({ text: 'animate this photo of the harbour', images: 1 }).task).toBe('video')
    expect(classifyTask({ text: 'draw a lighthouse at night' }).task).toBe('image')
  })

  it('routes voice input to the voice task', () => {
    const guess = classifyTask({ text: 'read this aloud', tab: 'voice' })
    expect(guess.task).toBe('voice')
    expect(guess.required).toEqual(['voice'])
  })

  it('treats every Code view instruction as coding work with tools', () => {
    const guess = classifyTask({ text: 'hey there, how are you?', tab: 'code' })
    expect(guess.task).toBe('code')
    expect(guess.required).toEqual(['code', 'tools'])
    expect(guess.preferred).toEqual(['tools', 'reasoning'])
    expect(classifyTask({ text: 'tidy this up', tab: 'code', images: 1 }).required).toEqual([
      'code',
      'tools',
      'vision',
    ])
  })
})
