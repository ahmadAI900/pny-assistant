/**
 * Types of the PNY auto-router (Phase 2).
 *
 * Pure data only: the classifier, the model registry and the policy all speak
 * these types, so each of them can be unit-tested without React, Tauri or a
 * running backend.
 */

/** The task classes from 01-REQUIREMENTS A1. */
export type TaskClass =
  | 'chat-simple'
  | 'chat-complex'
  | 'code'
  | 'image'
  | 'video'
  | 'voice'
  | 'agent-tool'

export const TASK_CLASSES: readonly TaskClass[] = [
  'chat-simple',
  'chat-complex',
  'code',
  'image',
  'video',
  'voice',
  'agent-tool',
]

export function isTaskClass(value: unknown): value is TaskClass {
  return typeof value === 'string' && (TASK_CLASSES as readonly string[]).includes(value)
}

/** What a model can do, as far as routing is concerned. */
export type Capability =
  | 'vision'
  | 'tools'
  | 'code'
  | 'reasoning'
  | 'uncensored'
  | 'image'
  | 'video'
  | 'voice'

/** 1 = slowest / simplest, 5 = fastest / strongest. */
export type Tier = 1 | 2 | 3 | 4 | 5

export type ModelMetaSource = 'seed' | 'inferred' | 'provider' | 'override'

/** Routing metadata for one model, local or cloud (01-REQUIREMENTS A2). */
export interface ModelMeta {
  /** Full store name, including its provider prefix (e.g. "ollama::qwen3:8b"). */
  name: string
  /** Short label for the UI and the decision sentence ("Qwen3 8B"). */
  label: string
  family: string
  paramsB: number | null
  quant: string | null
  /** Loaded footprint estimate in MiB. 0 for cloud models (no local VRAM). */
  vramMib: number
  /** 1 = slowest, 5 = fastest. */
  speedTier: Tier
  /** 1 = basic, 5 = strongest. */
  qualityTier: Tier
  capabilities: Capability[]
  contextTokens: number | null
  provider: string
  cloud: boolean
  /** Free tier (OpenRouter `:free`, Groq, ...). Cloud fallback prefers these. */
  free: boolean
  source: ModelMetaSource
}

/** User-editable fields of a registry entry (persisted overrides). */
export type ModelMetaOverride = Partial<Omit<ModelMeta, 'name' | 'source'>> & { name: string }

/** What the task classifier read and decided. */
export interface TaskInput {
  text: string
  /** Number of attached images. */
  images?: number
  /** Number of attached non-image files. */
  files?: number
  /** Number of pending Create media items (video/image). */
  media?: number
  /** True when the conversation is in Agent mode. */
  agentMode?: boolean
  /** Which screen the message came from. */
  tab?: 'chat' | 'create' | 'agent' | 'voice' | 'code'
  /** Recent turns, only to tell a follow-up from a first question. */
  history?: readonly { role: string; content: string }[]
}

export interface TaskGuess {
  task: TaskClass
  /** Capabilities a candidate should have. Relaxed when nothing has them. */
  required: Capability[]
  /** Capabilities that earn a bonus. */
  preferred: Capability[]
  /** Why this class was chosen, in one short phrase. */
  reason: string
}

/** The VRAM numbers the policy needs (a subset of lib/vram-room's reading). */
export interface CardSnapshot {
  freeMib: number | null
  totalMib: number | null
  usedMib: number | null
  unified?: boolean
}

/** Router settings persisted by stores/routerStore.ts. */
export interface RouterSettings {
  autoMode: boolean
  pins: Partial<Record<TaskClass, string>>
  vramMarginMib: number
  alwaysOnModel: string | null
  cloudFallback: boolean
}

export type RouteSource = 'pin' | 'always-on' | 'auto' | 'keep' | 'cloud-fallback' | 'dwell' | 'smallest' | 'none'

export interface RouteDecision {
  /** Model the request should run on (null only when no chat model exists). */
  model: string | null
  task: TaskClass
  /** True when `model` differs from the model that was active before the send. */
  changed: boolean
  /** Chosen model's VRAM need in MiB (0 for cloud). */
  needMib: number
  /** Free VRAM available to the next model after the old one unloads. */
  availableMib: number | null
  /** Margin kept free on the card. */
  marginMib: number
  /** Whether the chosen local model fits with the margin (cloud always true). */
  fits: boolean
  cloud: boolean
  source: RouteSource
  /** One sentence for the "why this model" UI, e.g. "Chose Qwen3 8B: code task, 5.9 GB fits". */
  reason: string
  /** Short bullet lines behind the sentence. */
  why: string[]
  /** Next candidates in ranked order (local first, then cloud), for fallback and UI. */
  fallbackChain: string[]
}

export interface RouteRequest {
  guess: TaskGuess
  candidates: readonly ModelMeta[]
  activeModel: string | null
  settings: RouterSettings
  card: CardSnapshot | null
  /** 'local' or 'cloud' from settings.appMode. */
  appMode?: string
  /** Dwell protection: the last switch and whether it was the same task. */
  lastSwitch?: { from: string | null; to: string; at: number; task: TaskClass } | null
  now?: number
  /** Minimum time on a model before the same task may move it again. */
  dwellMs?: number
  /** Models a provider just rate-limited, and until when (epoch ms). They are
   *  ranked last so Auto falls back to another free or local model instead of
   *  walking into the same 429 again. */
  rateLimitedUntil?: Record<string, number>
}
