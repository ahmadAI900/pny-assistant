/**
 * Model registry (01-REQUIREMENTS A2): turns the model rows the app already
 * has (Ollama list, cloud catalogues, local OpenAI-compatible lists) into
 * routing metadata — family, parameters, quant, VRAM footprint, speed and
 * quality tier, capabilities, context size.
 *
 * Pure functions only: no store, no network, no Tauri. The router reads the
 * result, tests construct rows by hand, and the Settings UI can edit the
 * `overrides` without touching this logic.
 */

import { displayModelName } from '../../api/providers/model-name'
import { nameCapabilities, seedFor, vramForParams } from './seed'
import type { Capability, ModelMeta, ModelMetaOverride, ModelMetaSource, Tier } from './types'

const MIB = 1024 * 1024

/** The parts of a model row the registry reads; OllamaModel and CloudModel both fit. */
export interface RegistryModelInput {
  name: string
  type?: string
  provider?: string
  providerName?: string
  contextLength?: number
  supportsVision?: boolean
  supportsTools?: boolean
  size?: number
  /** Ollama's model details; other providers leave it out. */
  details?: {
    parameter_size?: string
    quantization_level?: string
    family?: string
  } | null
  /** PNY Cloud catalogue says 'full' when the model never refuses. */
  unfiltered?: string | null
}

export interface RegistryOptions {
  /** Decides whether a row is served from the cloud (no local VRAM use). */
  cloudFor?: (model: RegistryModelInput) => boolean
  /** Overrides the free-tier guess (OpenRouter `:free`, Groq, ...). */
  freeFor?: (model: RegistryModelInput) => boolean
  /** User edits from the Settings UI, keyed by the full model name. */
  overrides?: Readonly<Record<string, ModelMetaOverride>>
}

/** Bare model name without provider prefix, directory or `.gguf`. */
export function normalizeModelBase(name: string): string {
  let base = displayModelName(name || '')
  base = base.split(/[\\/]/).pop() || base
  return base.replace(/\.gguf$/i, '').trim()
}

function detailsParams(details: RegistryModelInput['details']): number | null {
  const raw = details?.parameter_size
  if (!raw) return null
  const m = /(\d+(?:[.,]\d+)?)\s*([bm])/i.exec(raw)
  if (!m) return null
  const n = Number(m[1].replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0) return null
  return m[2].toLowerCase() === 'm' ? n / 1000 : n
}

/**
 * Parameters in billions, from Ollama's `parameter_size` first and from a
 * `...8b` / `...0.5b` token in the name otherwise. Null when neither says.
 */
export function parseParamsB(base: string, details?: RegistryModelInput['details']): number | null {
  const fromDetails = detailsParams(details)
  if (fromDetails != null) return roundParams(fromDetails)
  const spaced = base.replace(/[_:]+/g, ' ')
  const re = /(?:^|[\s\-.])(\d+(?:\.\d+)?)\s*b(?=$|[\s\-.])/gi
  let last: number | null = null
  for (const m of spaced.matchAll(re)) {
    const n = Number(m[1])
    if (Number.isFinite(n) && n > 0 && n <= 500) last = n
  }
  return last != null ? roundParams(last) : null
}

function roundParams(n: number): number {
  return Math.round(n * 10) / 10
}

/** Quantisation label, from Ollama's `quantization_level` or the file name. */
export function parseQuant(base: string, details?: RegistryModelInput['details']): string | null {
  const fromDetails = details?.quantization_level?.trim()
  if (fromDetails) return fromDetails.toUpperCase()
  const m = /(?:^|[-_. ])((?:iq|q)\d(?:_[a-z0-9]+)*|bf16|fp16|f16|f32)(?=$|[-_. ])/i.exec(base)
  if (m) return m[1].toUpperCase()
  if (/\b(?:fp16|f16|bf16)\b/i.test(base)) return 'F16'
  return null
}

function formatParams(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10).replace(/\.0$/, '')
}

const FAMILY_NOISE = /^(?:instruct|chat|it|latest|gguf|q\d.*|iq\d.*|f16|bf16|fp16)$/i

/** A readable family for rows outside the seed table: "my-model:latest" → "My Model". */
export function familyFromBase(base: string): string {
  const head = base.split(':')[0]
  const words = head
    .replace(/\.gguf$/i, '')
    .split(/[-_.\s]+/)
    .filter((w) => w && !FAMILY_NOISE.test(w) && !/^\d+(?:\.\d+)?b$/i.test(w))
  if (words.length === 0) return 'Model'
  return words
    .map((w) => (/(?:vl|r1|v\d+)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

/** Families that name the engine they came from — public rows look like "llama3.2:3b". */
function familyLabel(base: string): string {
  const head = base.split(':')[0]
  const words = head.split(/[-_.\s]+/).filter(Boolean)
  return words
    .map((w) => {
      const m = /^([a-z]+)(\d.*)$/i.exec(w)
      if (m) return m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + m[2]
      if (/^[a-z]+$/i.test(w)) return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
      return w
    })
    .join(' ')
}

function defaultSpeedTier(paramsB: number | null, cloud: boolean): Tier {
  if (cloud) return 4
  if (paramsB == null) return 3
  if (paramsB <= 4) return 5
  if (paramsB <= 9) return 4
  if (paramsB <= 15) return 3
  if (paramsB <= 35) return 2
  return 1
}

function defaultQualityTier(paramsB: number | null, cloud: boolean): Tier {
  if (paramsB == null) return cloud ? 3 : 2
  if (paramsB <= 1.5) return 1
  if (paramsB <= 4) return 2
  if (paramsB <= 9) return 3
  if (paramsB <= 15) return 4
  if (paramsB <= 35) return 4
  return 5
}

function clampTier(n: unknown, fallback: Tier): Tier {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback
  return Math.min(5, Math.max(1, Math.round(n))) as Tier
}

function pushCap(list: Capability[], caps: readonly Capability[]): void {
  for (const c of caps) if (!list.includes(c)) list.push(c)
}

/** Local loaded-size estimate in MiB: weights on disk + KV/cache headroom. */
function localVramMib(model: RegistryModelInput, paramsB: number | null, seedMib?: number): number {
  if (typeof model.size === 'number' && model.size > 0) {
    return Math.ceil((model.size / MIB) * 1.08) + 512
  }
  if (seedMib != null && seedMib > 0) return seedMib
  if (paramsB != null) return vramForParams(paramsB)
  return 4096
}

function applyOverride(meta: ModelMeta, raw: ModelMetaOverride | undefined): ModelMeta {
  if (!raw) return meta
  const next: ModelMeta = { ...meta }
  const o = raw as Partial<ModelMeta>
  if (typeof o.label === 'string' && o.label.trim()) next.label = o.label.trim()
  if (typeof o.family === 'string' && o.family.trim()) next.family = o.family.trim()
  if (o.paramsB === null || typeof o.paramsB === 'number') next.paramsB = o.paramsB
  if (o.quant === null || typeof o.quant === 'string') next.quant = o.quant
  if (typeof o.vramMib === 'number' && Number.isFinite(o.vramMib) && o.vramMib >= 0) next.vramMib = Math.round(o.vramMib)
  if (o.speedTier != null) next.speedTier = clampTier(o.speedTier, meta.speedTier)
  if (o.qualityTier != null) next.qualityTier = clampTier(o.qualityTier, meta.qualityTier)
  if (Array.isArray(o.capabilities)) next.capabilities = [...new Set(o.capabilities)]
  if (o.contextTokens === null || (typeof o.contextTokens === 'number' && o.contextTokens > 0)) next.contextTokens = o.contextTokens
  if (typeof o.cloud === 'boolean') next.cloud = o.cloud
  if (typeof o.free === 'boolean') next.free = o.free
  if (next.cloud) next.vramMib = 0
  next.source = 'override' satisfies ModelMetaSource
  return next
}

/** One model row to its routing metadata. */
export function inferMeta(
  model: RegistryModelInput,
  opts: { cloud?: boolean; free?: boolean; override?: ModelMetaOverride } = {},
): ModelMeta {
  const base = normalizeModelBase(model.name)
  const lower = base.toLowerCase()
  const provider = model.provider || model.name.split('::')[0] || ''
  const cloud = opts.cloud ?? (provider === 'pny-cloud' || provider === 'anthropic')
  const seed = seedFor(lower, cloud)

  const paramsB = seed?.paramsB ?? parseParamsB(base, model.details)
  const quant = parseQuant(base, model.details) ?? seed?.quant ?? null
  const family = seed?.family ?? familyFromBase(base)

  let label = seed?.label
  if (!label) {
    if (seed) label = paramsB != null ? `${family} ${formatParams(paramsB)}B` : family
    else label = paramsB != null ? `${familyLabel(base)} ${formatParams(paramsB)}B` : familyLabel(base)
  }

  let capabilities: Capability[] = []
  if (seed) pushCap(capabilities, seed.capabilities)
  pushCap(capabilities, nameCapabilities(lower))
  if (model.supportsVision === true) pushCap(capabilities, ['vision'])
  if (model.supportsTools === true) pushCap(capabilities, ['tools'])
  if (model.unfiltered === 'full') pushCap(capabilities, ['uncensored'])
  // Catalogue flags that explicitly say "no" are trusted over the name/seed hint.
  if (model.supportsTools === false) capabilities = capabilities.filter((c) => c !== 'tools')
  if (model.supportsVision === false) capabilities = capabilities.filter((c) => c !== 'vision')
  if (cloud && seed?.family === 'Claude') pushCap(capabilities, ['vision'])

  const vramMib = cloud ? 0 : localVramMib(model, paramsB, seed?.vramMib)
  const speedTier = seed ? seed.speedTier : defaultSpeedTier(paramsB, cloud)
  const qualityTier = seed ? seed.qualityTier : defaultQualityTier(paramsB, cloud)
  const contextTokens = model.contextLength ?? seed?.contextTokens ?? null
  const free =
    opts.free ??
    (cloud && (/:free\b/i.test(lower) || /groq/i.test(model.providerName ?? '') || /groq/i.test(provider)))

  const meta: ModelMeta = {
    name: model.name,
    label,
    family,
    paramsB,
    quant,
    vramMib,
    speedTier,
    qualityTier,
    capabilities,
    contextTokens,
    provider,
    cloud,
    free,
    source: seed ? 'seed' : 'inferred',
  }
  return applyOverride(meta, opts.override)
}

/** Registry for every chat-capable row currently known to the model store. */
export function buildRegistry(
  models: readonly RegistryModelInput[],
  opts: RegistryOptions = {},
): ModelMeta[] {
  const seen = new Set<string>()
  const out: ModelMeta[] = []
  for (const model of models) {
    if (!model?.name || seen.has(model.name)) continue
    if (model.type && model.type !== 'text') continue
    seen.add(model.name)
    const cloud = opts.cloudFor ? opts.cloudFor(model) : undefined
    const free = opts.freeFor ? opts.freeFor(model) : undefined
    out.push(
      inferMeta(model, {
        cloud,
        free,
        override: opts.overrides?.[model.name],
      }),
    )
  }
  return out
}

/** One registry entry by full model name, or null. */
export function metaFor(
  models: readonly RegistryModelInput[],
  name: string,
  opts: RegistryOptions = {},
): ModelMeta | null {
  const row = models.find((m) => m.name === name)
  if (!row) return null
  return inferMeta(row, {
    cloud: opts.cloudFor ? opts.cloudFor(row) : undefined,
    free: opts.freeFor ? opts.freeFor(row) : undefined,
    override: opts.overrides?.[name],
  })
}
