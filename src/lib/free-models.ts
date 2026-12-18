/**
 * Which model rows cost nothing, and how a list puts them first.
 *
 * Three sources say "free", each one the provider's own word for it:
 *  - the name: OpenRouter's `:free` variants and OpenCode Zen's `-free`
 *    models carry it in the id;
 *  - the price the catalogue states: OpenRouter sends `pricing` per model,
 *    and a prompt and completion price of both zero is free;
 *  - the provider's billing: Groq charges nothing per token on its free tier.
 *
 * Nothing here guesses from a model being small or local. A model on the
 * user's own machine is not "free" in this sense (they already paid for the
 * machine), and a cheap model is not free.
 */

export interface FreeModelFacts {
  /** The model id as the provider spells it (`qwen/qwen3-8b:free`). */
  id?: string
  /** The display name, checked like the id: some servers only name it there. */
  name?: string
  /** The provider's display name (`OpenRouter`, `Groq`, `OpenCode Zen`). */
  providerName?: string
  /** The catalogue's `pricing` object, when the server sends one. */
  pricing?: Record<string, unknown>
}

/** A price field is zero only when it is really the number zero. */
function zeroPrice(value: unknown): boolean {
  if (typeof value === 'number') return value === 0
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value)
    return Number.isFinite(n) && n === 0
  }
  return false
}

/**
 * True when a catalogue states both a prompt and a completion price and both
 * are zero. One absent price is unknown, not zero, so it does not count: a
 * server that sends no pricing must not have its whole list marked free.
 */
export function pricingIsFree(pricing: Record<string, unknown> | undefined): boolean {
  if (!pricing) return false
  return zeroPrice(pricing.prompt) && zeroPrice(pricing.completion)
}

/** The suffix rule: `...:free` or `...-free`, at the end of the id or name. */
function nameSaysFree(text: string | undefined): boolean {
  return /(?:^|[-_:])free$/i.test((text ?? '').trim())
}

export function isFreeModel(facts: FreeModelFacts): boolean {
  if (nameSaysFree(facts.id) || nameSaysFree(facts.name)) return true
  if (pricingIsFree(facts.pricing)) return true
  if (/groq/i.test(facts.providerName ?? '')) return true
  return false
}

/** A picker row that already carries the flag (CloudModel.free). */
export function isFreeRow(row: { free?: boolean }): boolean {
  return row.free === true
}

/**
 * Stable partition: the free rows first, everything else in its old order.
 * Free models are the ones a user on a budget can pick without thinking, so
 * they lead each group; nothing is hidden and no paid row changes relative
 * order.
 */
export function freeFirst<T>(rows: readonly T[], isFree: (row: T) => boolean): T[] {
  const free: T[] = []
  const rest: T[] = []
  for (const row of rows) (isFree(row) ? free : rest).push(row)
  return [...free, ...rest]
}
