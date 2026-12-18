/**
 * Routing policy (01-REQUIREMENTS A3/A4): given the classified task, the model
 * registry, the user's pins and a VRAM reading, pick the model to answer with.
 *
 * Pure and synchronous, so a decision costs microseconds and can be tested
 * without a GPU. Order of precedence:
 *   1. per-task pin (explicit user choice)
 *   2. always-on model for simple chat
 *   3. keep the active model when it is (nearly) as good — no needless swaps
 *   4. dwell: no flip-flopping between models for the same task
 *   5. best fitting model; cloud only as a fallback in local mode
 *   6. smallest local model when nothing fits; cloud only if enabled
 */

import type {
  Capability,
  CardSnapshot,
  ModelMeta,
  RouteDecision,
  RouteRequest,
  RouteSource,
  TaskClass,
  Tier,
} from './types'

export const DEFAULT_DWELL_MS = 10_000
const KEEP_TOLERANCE = 1
/** Enough to sink a rate-limited row below every real score (tiers are 1–5). */
const RATE_LIMITED_PENALTY = 1000

const MEDIA_TASKS: readonly TaskClass[] = ['image', 'video', 'voice']

const TASK_LABEL: Record<TaskClass, string> = {
  'chat-simple': 'simple chat',
  'chat-complex': 'detailed chat',
  code: 'code',
  image: 'image generation',
  video: 'video generation',
  voice: 'voice',
  'agent-tool': 'agent/tool use',
}

export function taskLabel(task: TaskClass): string {
  return TASK_LABEL[task]
}

function gib(mib: number): string {
  return (mib / 1024).toFixed(1)
}

function hasAll(meta: ModelMeta, caps: readonly Capability[]): boolean {
  return caps.every((c) => meta.capabilities.includes(c))
}

/**
 * A model whose provider answered 429 is not a candidate until the wait the
 * server named is over. Asking it again inside the window only burns a second
 * refusal (and, on a per-account limit, delays the model that could answer).
 */
function isRateLimited(meta: ModelMeta, req: RouteRequest): boolean {
  const until = req.rateLimitedUntil?.[meta.name]
  return typeof until === 'number' && Number.isFinite(until) && until > (req.now ?? Date.now())
}

function scoreOf(meta: ModelMeta, req: RouteRequest): number {
  const { task } = req.guess
  let qWeight = 2
  let sWeight = 2
  if (task === 'chat-simple') {
    qWeight = 1
    sWeight = 3
  } else if (task === 'chat-complex' || task === 'code') {
    qWeight = 3
    sWeight = 1
  }

  let score = meta.qualityTier * qWeight + meta.speedTier * sWeight
  for (const cap of req.guess.preferred) if (meta.capabilities.includes(cap)) score += 1
  if (task === 'code' && /coder|code/i.test(meta.family)) score += 2
  if (task === 'chat-complex' && (meta.contextTokens ?? 0) >= 32_000) score += 1
  if (task === 'chat-simple' && meta.paramsB != null && meta.paramsB <= 4) score += 1
  if (meta.cloud && meta.free) score += 1
  if (isRateLimited(meta, req)) score -= RATE_LIMITED_PENALTY
  return score
}

function rank(metas: readonly ModelMeta[], req: RouteRequest): ModelMeta[] {
  return [...metas].sort((a, b) => {
    const d = scoreOf(b, req) - scoreOf(a, req)
    if (d !== 0) return d
    if (a.vramMib !== b.vramMib) return a.vramMib - b.vramMib
    return a.name.localeCompare(b.name)
  })
}

interface Fit {
  availableMib: number | null
  fits: boolean
  known: boolean
}

function fitOf(meta: ModelMeta, req: RouteRequest): Fit {
  if (meta.cloud) return { availableMib: null, fits: true, known: true }
  const card: CardSnapshot | null = req.card
  const margin = req.settings.vramMarginMib
  if (!card) return { availableMib: null, fits: true, known: false }

  const active = req.candidates.find((m) => m.name === req.activeModel)
  const alwaysOnName = req.settings.alwaysOnModel
  const alwaysOn = alwaysOnName
    ? req.candidates.find((m) => m.name === alwaysOnName && !m.cloud)
    : undefined
  // The always-on model stays in VRAM (commands/always_on.rs): its memory is
  // not headroom for another model, and when it is the active model it is
  // already loaded.
  const activeIsAlwaysOn = !!active && !!alwaysOn && active.name === alwaysOn.name
  const oldLocal = active && !active.cloud && !activeIsAlwaysOn ? active.vramMib : 0

  if (card.freeMib != null) {
    const free = card.freeMib
    if (alwaysOn && meta.name === alwaysOn.name) {
      if (activeIsAlwaysOn) return { availableMib: free + alwaysOn.vramMib, fits: true, known: true }
      const available = free + oldLocal
      return { availableMib: available, fits: meta.vramMib + margin <= available, known: true }
    }
    // Loading something else must leave the pinned model its room; only when
    // the pinned model is the active one is its VRAM already outside `free`.
    const reserve = alwaysOn && !activeIsAlwaysOn ? alwaysOn.vramMib : 0
    const available = Math.max(0, free + oldLocal - reserve)
    return { availableMib: available, fits: meta.vramMib + margin <= available, known: true }
  }
  if (card.totalMib != null) {
    const reserve = alwaysOn && meta.name !== alwaysOn.name ? alwaysOn.vramMib : 0
    const available = Math.max(0, card.totalMib - margin - reserve)
    return { availableMib: available, fits: meta.vramMib + margin <= available, known: true }
  }
  return { availableMib: null, fits: true, known: false }
}

function allowedByMode(meta: ModelMeta, req: RouteRequest): boolean {
  if (req.appMode === 'cloud') return meta.cloud
  if (!meta.cloud) return true
  return req.settings.cloudFallback
}

function capText(caps: readonly Capability[]): string {
  return caps.length > 0 ? caps.join(', ') : 'none required'
}

function baseWhy(meta: ModelMeta, req: RouteRequest): string[] {
  const fit = fitOf(meta, req)
  const why = [`Task: ${taskLabel(req.guess.task)} — ${req.guess.reason.replace(/\.$/, '')}.`]
  if (meta.cloud) {
    why.push(`Cloud model: no local VRAM${meta.free ? ', free tier' : ''}.`)
  } else if (!fit.known) {
    why.push(`VRAM unknown: ~${gib(meta.vramMib)} GB needed, fit is checked at load time.`)
  } else {
    const margin = req.settings.vramMarginMib
    why.push(
      fit.fits
        ? `Fits: ~${gib(meta.vramMib)} GB needed, ~${gib(fit.availableMib ?? 0)} GB available, ${gib(margin)} GB kept free.`
        : `Tight: ~${gib(meta.vramMib)} GB needed, only ~${gib(fit.availableMib ?? 0)} GB available.`,
    )
  }
  if (req.guess.required.length > 0) why.push(`Needs: ${capText(req.guess.required)}.`)
  if (meta.capabilities.length > 0) why.push(`Can: ${capText(meta.capabilities)}.`)
  why.push(`Quality ${meta.qualityTier}/5 · speed ${meta.speedTier}/5 · ${meta.source} metadata.`)
  return why
}

function makeDecision(
  meta: ModelMeta | null,
  req: RouteRequest,
  source: RouteSource,
  reason: string,
  extraWhy: string[] = [],
  fallback: readonly ModelMeta[] = [],
): RouteDecision {
  const fit = meta ? fitOf(meta, req) : { availableMib: null, fits: false, known: false }
  return {
    model: meta?.name ?? null,
    task: req.guess.task,
    changed: !!meta && meta.name !== req.activeModel,
    needMib: meta?.vramMib ?? 0,
    availableMib: fit.availableMib,
    marginMib: req.settings.vramMarginMib,
    fits: fit.fits,
    cloud: meta?.cloud ?? false,
    source,
    reason,
    why: meta ? [...extraWhy, ...baseWhy(meta, req)] : extraWhy,
    fallbackChain: fallback.filter((m) => m.name !== meta?.name).map((m) => m.name).slice(0, 5),
  }
}

function noneDecision(req: RouteRequest, reason: string): RouteDecision {
  return {
    model: null,
    task: req.guess.task,
    changed: false,
    needMib: 0,
    availableMib: null,
    marginMib: req.settings.vramMarginMib,
    fits: false,
    cloud: false,
    source: 'none',
    reason,
    why: [reason],
    fallbackChain: [],
  }
}

function tierText(meta: ModelMeta): string {
  return `quality ${meta.qualityTier}/5, speed ${meta.speedTier}/5`
}

/** The routing decision for one request. */
export function decideRoute(req: RouteRequest): RouteDecision {
  const active = req.activeModel
  const activeMeta = req.candidates.find((m) => m.name === active) ?? null

  if (MEDIA_TASKS.includes(req.guess.task)) {
    const reason = `Handled by the ${req.guess.task} pipeline — no chat model switch.`
    return {
      ...noneDecision(req, reason),
      model: active,
      source: 'none',
      reason,
    }
  }

  if (req.candidates.length === 0) {
    return noneDecision(req, 'No chat model is available — install or enable one in Settings.')
  }

  const pinName = req.settings.pins[req.guess.task]
  if (pinName) {
    const pinned = req.candidates.find((m) => m.name === pinName)
    if (pinned && allowedByMode(pinned, req)) {
      const fit = fitOf(pinned, req)
      if (pinned.cloud || fit.fits) {
        return makeDecision(
          pinned,
          req,
          'pin',
          `Pinned ${pinned.label} for ${taskLabel(req.guess.task)}.`,
          [`Pin: ${pinned.label} is the user's choice for ${taskLabel(req.guess.task)}.`],
        )
      }
    }
  }

  if (req.guess.task === 'chat-simple' && req.settings.alwaysOnModel) {
    const always = req.candidates.find((m) => m.name === req.settings.alwaysOnModel)
    if (always && allowedByMode(always, req) && (always.cloud || fitOf(always, req).fits)) {
      return makeDecision(
        always,
        req,
        'always-on',
        `Always-on ${always.label} handles simple chat.`,
        [`Always-on: ${always.label} is set aside for simple chat.`],
      )
    }
  }

  const cloudMode = req.appMode === 'cloud'
  const local = req.candidates.filter((m) => !m.cloud)
  const cloud = req.candidates.filter((m) => m.cloud)
  const eligible = cloudMode ? cloud : local

  if (eligible.length === 0) {
    if (!cloudMode && req.settings.cloudFallback && cloud.length > 0) {
      const bestCloud = rank(cloud, req)[0]
      return makeDecision(
        bestCloud,
        req,
        'cloud-fallback',
        `Chose ${bestCloud.label} (cloud): no local chat model is installed.`,
        ['No local candidate exists — cloud fallback is on.'],
        rank(cloud, req),
      )
    }
    return noneDecision(
      req,
      cloudMode ? 'No cloud model is available — check the provider settings.' : 'No local chat model is installed.',
    )
  }

  const required = req.guess.required.filter((c) => c !== 'image' && c !== 'video' && c !== 'voice')
  const withCaps = required.length > 0 ? eligible.filter((m) => hasAll(m, required)) : eligible
  const relaxed = withCaps.length === 0
  const pool = relaxed ? eligible : withCaps
  const fitting = pool.filter((m) => fitOf(m, req).fits)

  if (fitting.length === 0) {
    if (!cloudMode && req.settings.cloudFallback && cloud.length > 0) {
      const bestCloud = rank(cloud, req)[0]
      return makeDecision(
        bestCloud,
        req,
        'cloud-fallback',
        `Chose ${bestCloud.label} (cloud): no local model fits in the free VRAM.`,
        ['Local candidates do not fit with the margin — using cloud fallback.'],
        rank(cloud, req),
      )
    }
    const smallest = [...pool].sort((a, b) => a.vramMib - b.vramMib || a.name.localeCompare(b.name))[0]
    return makeDecision(
      smallest,
      req,
      'smallest',
      `Chose ${smallest.label}: nothing fits, so the smallest local model is the best attempt.`,
      ['No candidate fits the current free VRAM with the margin.'],
    )
  }

  let best = rank(fitting, req)[0]
  const activeFits = activeMeta && fitting.includes(activeMeta)

  if (activeMeta && activeFits && best.name !== activeMeta.name) {
    if (scoreOf(activeMeta, req) >= scoreOf(best, req) - KEEP_TOLERANCE) {
      best = activeMeta
    }
  }

  const dwellMs = req.dwellMs ?? DEFAULT_DWELL_MS
  const now = req.now ?? Date.now()
  const switchedRecently =
    req.lastSwitch != null &&
    req.lastSwitch.task === req.guess.task &&
    now - req.lastSwitch.at < dwellMs

  if (
    activeMeta &&
    activeFits &&
    best.name !== activeMeta.name &&
    switchedRecently &&
    !isRateLimited(activeMeta, req)
  ) {
    return makeDecision(
      activeMeta,
      req,
      'dwell',
      `Kept ${activeMeta.label}: switched moments ago, avoiding a model flip.`,
      [`Dwell: last switch for ${taskLabel(req.guess.task)} was ${Math.max(0, Math.round((now - (req.lastSwitch?.at ?? now)) / 1000))}s ago.`],
      rank(fitting, req),
    )
  }

  const why: string[] = []
  if (relaxed) why.push(`No model has ${capText(required)} — requirements relaxed.`)
  const ranked = rank(fitting, req)
  // Say it when the list had a rate-limited row and something else was taken:
  // a silent skip looks like the model vanished.
  const passedOver = fitting.filter((m) => m.name !== best.name && isRateLimited(m, req))
  if (passedOver.length > 0 && !isRateLimited(best, req)) {
    why.push(`Passed over ${passedOver.map((m) => m.label).join(', ')}: rate-limited a moment ago.`)
  }
  if (best.name === activeMeta?.name) {
    return makeDecision(
      best,
      req,
      'keep',
      `Kept ${best.label}: still the best fit for ${taskLabel(req.guess.task)} (${tierText(best)}).`,
      ['Already active and ranked best (or within a point of it).'],
      ranked,
    )
  }

  const fit = fitOf(best, req)
  const fitBit = best.cloud
    ? 'cloud fallback'
    : fit.known
      ? `${gib(best.vramMib)} GB fits`
      : `${gib(best.vramMib)} GB estimated`
  const scoreBit = `quality ${best.qualityTier}/5, speed ${best.speedTier}/5`
  return makeDecision(
    best,
    req,
    'auto',
    `Chose ${best.label}: ${taskLabel(req.guess.task)}, ${fitBit} (${scoreBit}).`,
    why,
    ranked,
  )
}

/** Helper for the UI: the tier pair as one short string. */
export function tierPair(meta: ModelMeta): string {
  const tiers: [Tier, Tier] = [meta.qualityTier, meta.speedTier]
  return `Q${tiers[0]} S${tiers[1]}`
}
