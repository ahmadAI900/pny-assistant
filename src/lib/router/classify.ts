/**
 * Task classifier (01-REQUIREMENTS A1): decides what kind of request a message
 * is before anything is sent, using rules only — no model call, no network, so
 * a decision costs microseconds and works offline.
 *
 * The router treats `image`, `video` and `voice` as "not a chat model job":
 * those pipelines pick their own engines, so auto-route leaves the active
 * model alone for them.
 */

import type { Capability, TaskGuess, TaskInput } from './types'

const VIDEO_GEN = /(?:^|\b)(?:text[- ]to[- ]video|image[- ]to[- ]video|generate\s+(?:me\s+)?(?:a|an)?\s*(?:short\s+)?(?:video|clip|animation)|create\s+(?:me\s+)?(?:a|an)?\s*(?:video|clip|animation)|make\s+(?:me\s+)?(?:a|an)?\s*(?:video|clip|animation)|animate\s+(?:this|the|my)\s+(?:image|photo|picture)|sora|veo\s*\d|runway)/i

const IMAGE_GEN = /(?:^|\b)(?:\/imagine\b|imagine:|generate\s+(?:me\s+)?(?:a|an)?\s*(?:image|picture|photo|illustration|logo|icon|wallpaper|art|drawing)|create\s+(?:me\s+)?(?:a|an)?\s*(?:image|picture|illustration|logo|icon|wallpaper)|draw\s+(?:me\s+)?(?:a|an)?\s*\w+|paint\s+(?:me\s+)?(?:a|an)?\s*\w+|design\s+(?:me\s+)?(?:a|an)?\s*(?:logo|poster|icon|banner)|render\s+(?:me\s+)?(?:a|an)?\s*(?:image|scene|picture))/i

const CODE_STRONG = /```|(?:^|\n)\s*(?:import\s|from\s+\S+\s+import\s|const\s|let\s|var\s|function\s|class\s|def\s|fn\s|pub\s+fn\s|use\s+\w+::|#include\s|<\?php)/m

const CODE_FIX = /\b(?:fix|debug)\s+(?:this|the|my)\s+(?:bug|error|code|issue|crash)|(?:bug|error|issue|crash)\s+in\s+(?:this|the|my)\s+(?:code|function|file|script|component)\b/i

const CODE_WORDS = new RegExp(
  String.raw`\b(?:code|coding|program|programming|function|method|class|debug|bug|error|exception|compile|compiler|refactor|type\s*error|typescript|javascript|python|rust|golang|java|kotlin|swift|react|vue|svelte|sql|regex|api|endpoint|json|yaml|html|css|tailwind|git|npm|pnpm|bash|powershell|docker|unit\s*test|test\s*case)\b`,
  'gi',
)

const CODE_EXT = /\.(?:ts|tsx|js|jsx|mjs|cjs|py|rs|go|java|kt|swift|sql|json|ya?ml|html|css|scss|sh|ps1|c|cpp|h|hpp|cs|rb|php|toml)\b/i

const COMPLEX_WORDS = /\b(?:explain|analy[sz]e|compare|contrast|plan|design|architecture|strategy|step[- ]by[- ]step|trade-?offs?|pros\s+and\s+cons|why|prove|derive|summari[sz]e|research|evaluate|critique|review|in\s+depth|detailed)\b/i

const CODE_REASONS = /```|code fence|programming terms|source file/i

function wantsVideo(text: string): boolean {
  return VIDEO_GEN.test(text)
}

function wantsImage(text: string): boolean {
  return IMAGE_GEN.test(text)
}

function codeSignals(text: string): number {
  if (CODE_STRONG.test(text)) return 2
  if (CODE_FIX.test(text)) return 2
  let n = 0
  const words = new Set((text.match(CODE_WORDS) ?? []).map((w) => w.toLowerCase()))
  n += Math.min(2, words.size)
  const ext = text.match(CODE_EXT)
  if (ext) n += 1
  return n
}

function looksComplex(text: string, files: number, history: number): boolean {
  if (files > 0) return true
  if (text.length >= 300) return true
  if (COMPLEX_WORDS.test(text)) return true
  const questions = (text.match(/\?/g) ?? []).length
  if (questions >= 2) return true
  if (history >= 8 && text.length >= 120) return true
  return false
}

/** The request class plus the capabilities a candidate should bring. */
export function classifyTask(input: TaskInput): TaskGuess {
  const text = (input.text ?? '').trim()
  const images = input.images ?? 0
  const files = input.files ?? 0
  const media = input.media ?? 0
  const history = input.history?.length ?? 0

  if (input.tab === 'voice') {
    return {
      task: 'voice',
      required: ['voice'],
      preferred: [],
      reason: 'voice input',
    }
  }

  if (input.tab === 'code') {
    const required: Capability[] = ['code', 'tools']
    if (images > 0) required.push('vision')
    return {
      task: 'code',
      required,
      preferred: ['tools', 'reasoning'],
      reason: 'Code view — coding agent with tools',
    }
  }

  if (input.tab === 'create' || media > 0) {
    if (wantsVideo(text)) {
      return { task: 'video', required: ['video'], preferred: [], reason: 'video generation request' }
    }
    return { task: 'image', required: ['image'], preferred: [], reason: 'image generation request' }
  }

  if (wantsVideo(text)) {
    return { task: 'video', required: ['video'], preferred: [], reason: 'video generation request' }
  }

  if (wantsImage(text)) {
    return { task: 'image', required: ['image'], preferred: [], reason: 'image generation request' }
  }

  const agent = input.agentMode === true || input.tab === 'agent'
  if (agent) {
    return {
      task: 'agent-tool',
      required: ['tools'],
      preferred: ['reasoning', 'code'],
      reason: 'Agent mode — needs tool calling',
    }
  }

  if (codeSignals(text) >= 2) {
    const required: Capability[] = ['code']
    const preferred: Capability[] = ['tools', 'reasoning']
    if (images > 0) required.push('vision')
    return {
      task: 'code',
      required,
      preferred,
      reason: CODE_REASONS.test(text) ? 'code in the message' : 'programming request',
    }
  }

  if (images > 0) {
    return {
      task: 'chat-complex',
      required: ['vision'],
      preferred: ['reasoning'],
      reason: 'image attached — needs vision',
    }
  }

  if (files > 0) {
    return {
      task: 'chat-complex',
      required: [],
      preferred: ['reasoning', 'tools'],
      reason: 'document attached — needs a careful read',
    }
  }

  if (looksComplex(text, files, history)) {
    return {
      task: 'chat-complex',
      required: [],
      preferred: ['reasoning', 'tools'],
      reason: 'long or analytical request',
    }
  }

  return {
    task: 'chat-simple',
    required: [],
    preferred: [],
    reason: 'short, simple message',
  }
}
