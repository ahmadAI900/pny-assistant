/**
 * Seed metadata of the model registry (01-REQUIREMENTS A2).
 *
 * This table is the hand-curated part. Everything not listed here is inferred
 * from the model row and its name by registry.ts, so a freshly pulled model
 * still gets a usable entry; the seed only makes the common families accurate
 * enough for routing decisions.
 *
 * The file is plain data on purpose: keeping it readable (and changing values
 * here) is how the registry is edited until the Settings UI writes overrides.
 */

import type { Capability, Tier } from './types'

export interface SeedEntry {
  /** Matched against the lower-cased bare model name (no provider prefix, no .gguf). */
  match: RegExp
  family: string
  /** Shown in the decision sentence; absent = derived from family + params. */
  label?: string
  paramsB?: number | null
  /** Loaded footprint in MiB, overriding the params estimate. */
  vramMib?: number
  quant?: string
  speedTier: Tier
  qualityTier: Tier
  capabilities: Capability[]
  contextTokens?: number
  /** Matched only for cloud rows (never against a local model's bare name). */
  cloudOnly?: boolean
}

/** Q4_K_M loaded-size rule of thumb for a model without an entry. */
export function vramForParams(paramsB: number): number {
  return Math.ceil(paramsB * 640) + 512
}

const UNFILTERED = ['uncensored']

export const SEED_ENTRIES: readonly SeedEntry[] = [
  // ── Qwen3 ────────────────────────────────────────────────────────────────
  { match: /qwen3[^a-z0-9]*(?:30|32)b|qwen3[^a-z0-9]*a3b/i, family: 'Qwen3', label: 'Qwen3 30B-A3B', paramsB: 30, vramMib: 18432, speedTier: 4, qualityTier: 4, capabilities: ['tools', 'code', 'reasoning'], contextTokens: 131072 },
  { match: /qwen3[^a-z0-9]*14b/i, family: 'Qwen3', paramsB: 14, vramMib: 9984, speedTier: 2, qualityTier: 4, capabilities: ['tools', 'code', 'reasoning'], contextTokens: 131072 },
  { match: /qwen3[^a-z0-9]*8b/i, family: 'Qwen3', paramsB: 8, vramMib: 6144, speedTier: 3, qualityTier: 4, capabilities: ['tools', 'code', 'reasoning'], contextTokens: 131072 },
  { match: /qwen3[^a-z0-9]*4b/i, family: 'Qwen3', paramsB: 4, vramMib: 3328, speedTier: 4, qualityTier: 3, capabilities: ['tools', 'code', 'reasoning'], contextTokens: 131072 },
  { match: /qwen3[^a-z0-9]*(?:1[.]?7|2)b/i, family: 'Qwen3', label: 'Qwen3 1.7B', paramsB: 1.7, vramMib: 1792, speedTier: 5, qualityTier: 2, capabilities: ['tools'], contextTokens: 32768 },
  // ── Qwen2.5 Coder ────────────────────────────────────────────────────────
  { match: /qwen2[.\- ]?5[^a-z0-9]*coder[^a-z0-9]*14b/i, family: 'Qwen2.5 Coder', paramsB: 14, vramMib: 9984, speedTier: 2, qualityTier: 4, capabilities: ['tools', 'code'], contextTokens: 32768 },
  { match: /qwen2[.\- ]?5[^a-z0-9]*coder[^a-z0-9]*7b/i, family: 'Qwen2.5 Coder', paramsB: 7, vramMib: 5632, speedTier: 3, qualityTier: 4, capabilities: ['tools', 'code'], contextTokens: 32768 },
  { match: /qwen2[.\- ]?5[^a-z0-9]*coder[^a-z0-9]*3b/i, family: 'Qwen2.5 Coder', paramsB: 3, vramMib: 2560, speedTier: 4, qualityTier: 3, capabilities: ['tools', 'code'], contextTokens: 32768 },
  // ── Qwen2.5 ──────────────────────────────────────────────────────────────
  { match: /qwen2[.\- ]?5[^a-z0-9]*(?:vl|vision)/i, family: 'Qwen2.5 VL', paramsB: 7, vramMib: 6144, speedTier: 3, qualityTier: 3, capabilities: ['vision', 'tools', 'code'], contextTokens: 32768 },
  { match: /qwen2[.\- ]?5[^a-z0-9]*14b/i, family: 'Qwen2.5', paramsB: 14, vramMib: 9984, speedTier: 2, qualityTier: 4, capabilities: ['tools', 'code'], contextTokens: 32768 },
  { match: /qwen2[.\- ]?5[^a-z0-9]*7b/i, family: 'Qwen2.5', paramsB: 7, vramMib: 5120, speedTier: 3, qualityTier: 3, capabilities: ['tools', 'code'], contextTokens: 32768 },
  { match: /qwen2[.\- ]?5[^a-z0-9]*3b/i, family: 'Qwen2.5', paramsB: 3, vramMib: 2304, speedTier: 5, qualityTier: 2, capabilities: ['tools'], contextTokens: 32768 },
  { match: /qwen2[.\- ]?5[^a-z0-9]*(?:1[.]?5|0[.]5)b/i, family: 'Qwen2.5', paramsB: 1.5, vramMib: 1280, speedTier: 5, qualityTier: 1, capabilities: [], contextTokens: 32768 },
  // ── Llama ────────────────────────────────────────────────────────────────
  { match: /llama[.\- ]?3[.\- ]?[123]?[^a-z0-9]*(?:70b|72b)/i, family: 'Llama 3', paramsB: 70, vramMib: 45056, speedTier: 1, qualityTier: 4, capabilities: ['tools', 'code', 'reasoning'], contextTokens: 131072 },
  { match: /llama[.\- ]?3[.\- ]?[123]?[^a-z0-9]*8b/i, family: 'Llama 3', paramsB: 8, vramMib: 5376, speedTier: 3, qualityTier: 3, capabilities: ['tools', 'code'], contextTokens: 131072 },
  { match: /llama[.\- ]?3[.\- ]?[123]?[^a-z0-9]*3b/i, family: 'Llama 3', paramsB: 3, vramMib: 2432, speedTier: 5, qualityTier: 2, capabilities: ['tools'], contextTokens: 131072 },
  { match: /llama[.\- ]?3[.\- ]?[123]?[^a-z0-9]*1b/i, family: 'Llama 3', paramsB: 1, vramMib: 1024, speedTier: 5, qualityTier: 1, capabilities: [], contextTokens: 131072 },
  // ── Gemma ────────────────────────────────────────────────────────────────
  { match: /gemma[.\- ]?3[^a-z0-9]*27b/i, family: 'Gemma 3', paramsB: 27, vramMib: 18432, speedTier: 1, qualityTier: 4, capabilities: ['vision', 'reasoning'], contextTokens: 131072 },
  { match: /gemma[.\- ]?3[^a-z0-9]*12b/i, family: 'Gemma 3', paramsB: 12, vramMib: 8960, speedTier: 2, qualityTier: 4, capabilities: ['vision', 'reasoning', 'code'], contextTokens: 131072 },
  { match: /gemma[.\- ]?3[^a-z0-9]*4b/i, family: 'Gemma 3', paramsB: 4, vramMib: 3328, speedTier: 4, qualityTier: 3, capabilities: ['vision'], contextTokens: 131072 },
  { match: /gemma[.\- ]?3[^a-z0-9]*1b/i, family: 'Gemma 3', paramsB: 1, vramMib: 1024, speedTier: 5, qualityTier: 1, capabilities: ['vision'], contextTokens: 32768 },
  { match: /gemma[.\- ]?2[^a-z0-9]*27b/i, family: 'Gemma 2', paramsB: 27, vramMib: 17408, speedTier: 1, qualityTier: 4, capabilities: [], contextTokens: 8192 },
  { match: /gemma[.\- ]?2[^a-z0-9]*9b/i, family: 'Gemma 2', paramsB: 9, vramMib: 6144, speedTier: 3, qualityTier: 3, capabilities: [], contextTokens: 8192 },
  // ── DeepSeek ─────────────────────────────────────────────────────────────
  { match: /deepseek[^a-z0-9]*r1[^a-z0-9].*14b|deepseek[^a-z0-9]*r1[^a-z0-9]*distill[^a-z0-9]*qwen[^a-z0-9]*14b/i, family: 'DeepSeek R1', paramsB: 14, vramMib: 9984, speedTier: 2, qualityTier: 4, capabilities: ['reasoning', 'code', 'tools'], contextTokens: 131072 },
  { match: /deepseek[^a-z0-9]*r1/i, family: 'DeepSeek R1', paramsB: 8, vramMib: 6144, speedTier: 3, qualityTier: 4, capabilities: ['reasoning', 'code'], contextTokens: 131072 },
  { match: /deepseek[^a-z0-9]*(?:coder|v2|coder[^a-z0-9]*v2)/i, family: 'DeepSeek Coder', paramsB: 7, vramMib: 5120, speedTier: 3, qualityTier: 4, capabilities: ['code'], contextTokens: 32768 },
  // ── Mistral / others ─────────────────────────────────────────────────────
  { match: /mistral[^a-z0-9]*(?:small|nemo)/i, family: 'Mistral', paramsB: 12, vramMib: 9216, speedTier: 2, qualityTier: 3, capabilities: ['tools', 'code'], contextTokens: 32768 },
  { match: /mistral/i, family: 'Mistral', paramsB: 7, vramMib: 4864, speedTier: 3, qualityTier: 3, capabilities: ['tools', 'code'], contextTokens: 32768 },
  { match: /mixtral[^a-z0-9]*8x7b/i, family: 'Mixtral', paramsB: 47, vramMib: 26624, speedTier: 3, qualityTier: 4, capabilities: ['tools', 'code'], contextTokens: 32768 },
  { match: /phi[.\- ]?4/i, family: 'Phi-4', label: 'Phi-4 14B', paramsB: 14, vramMib: 9472, speedTier: 2, qualityTier: 4, capabilities: ['reasoning', 'code'], contextTokens: 16384 },
  { match: /phi[.\- ]?3/i, family: 'Phi-3', paramsB: 3.8, vramMib: 2816, speedTier: 4, qualityTier: 2, capabilities: [], contextTokens: 131072 },
  { match: /codellama/i, family: 'Code Llama', paramsB: 7, vramMib: 4864, speedTier: 3, qualityTier: 3, capabilities: ['code'], contextTokens: 16384 },
  { match: /starcoder/i, family: 'StarCoder', paramsB: 7, vramMib: 4864, speedTier: 3, qualityTier: 2, capabilities: ['code'], contextTokens: 16384 },
  // ── Vision ───────────────────────────────────────────────────────────────
  { match: /llava/i, family: 'LLaVA', paramsB: 7, vramMib: 5120, speedTier: 3, qualityTier: 2, capabilities: ['vision'], contextTokens: 4096 },
  { match: /moondream/i, family: 'Moondream', paramsB: 2, vramMib: 2048, speedTier: 5, qualityTier: 1, capabilities: ['vision'], contextTokens: 4096 },
  { match: /minicpm[^a-z0-9]*v/i, family: 'MiniCPM-V', paramsB: 8, vramMib: 5632, speedTier: 3, qualityTier: 3, capabilities: ['vision'], contextTokens: 32768 },
  // ── Cloud families (vramMib 0; sizes below are model quality only) ───────
  { match: /deepseek[^a-z0-9]*r1/i, family: 'DeepSeek R1', paramsB: null, vramMib: 0, speedTier: 3, qualityTier: 5, capabilities: ['reasoning', 'code', 'tools'], contextTokens: 131072, cloudOnly: true },
  { match: /deepseek[^a-z0-9]*(?:v3|chat)/i, family: 'DeepSeek', paramsB: null, vramMib: 0, speedTier: 4, qualityTier: 5, capabilities: ['code', 'tools', 'reasoning'], contextTokens: 131072, cloudOnly: true },
  { match: /claude/i, family: 'Claude', paramsB: null, vramMib: 0, speedTier: 4, qualityTier: 5, capabilities: ['code', 'tools', 'vision', 'reasoning'], contextTokens: 200000, cloudOnly: true },
  { match: /gpt[.\- ]?4|^o[134](?:[-.]|$)/i, family: 'GPT', paramsB: null, vramMib: 0, speedTier: 4, qualityTier: 5, capabilities: ['code', 'tools', 'vision', 'reasoning'], contextTokens: 128000, cloudOnly: true },
  { match: /gpt[.\- ]?3[.\- ]?5|gpt[.\- ]?oss|gpt[.\- ]?20b/i, family: 'GPT', paramsB: null, vramMib: 0, speedTier: 5, qualityTier: 3, capabilities: ['code', 'tools'], contextTokens: 128000, cloudOnly: true },
  { match: /gemini/i, family: 'Gemini', paramsB: null, vramMib: 0, speedTier: 4, qualityTier: 5, capabilities: ['code', 'tools', 'vision', 'reasoning'], contextTokens: 1000000, cloudOnly: true },
  { match: /llama[.\- ]?3[.\- ]?[13][^a-z0-9]*70b/i, family: 'Llama 3', paramsB: 70, vramMib: 0, speedTier: 5, qualityTier: 4, capabilities: ['tools', 'code'], contextTokens: 131072, cloudOnly: true },
  { match: /llama[.\- ]?3[.\- ]?[13][^a-z0-9]*8b|llama[.\- ]?4/i, family: 'Llama 3', paramsB: 8, vramMib: 0, speedTier: 5, qualityTier: 3, capabilities: ['tools', 'code'], contextTokens: 131072, cloudOnly: true },
  { match: /qwen3[^a-z0-9]*(?:235b|32b|30b)/i, family: 'Qwen3', paramsB: 32, vramMib: 0, speedTier: 4, qualityTier: 4, capabilities: ['tools', 'code', 'reasoning'], contextTokens: 131072, cloudOnly: true },
  { match: /qwen3[^a-z0-9]*(?:14b|8b|4b)/i, family: 'Qwen3', paramsB: 8, vramMib: 0, speedTier: 5, qualityTier: 3, capabilities: ['tools', 'code', 'reasoning'], contextTokens: 131072, cloudOnly: true },
  { match: /kimi|moonshot/i, family: 'Kimi', paramsB: null, vramMib: 0, speedTier: 3, qualityTier: 4, capabilities: ['code', 'tools', 'reasoning'], contextTokens: 128000, cloudOnly: true },
  { match: /mistral|mixtral/i, family: 'Mistral', paramsB: null, vramMib: 0, speedTier: 5, qualityTier: 3, capabilities: ['code', 'tools'], contextTokens: 32768, cloudOnly: true },
]

/** Capability hinted by the name itself, applied on top of seed and row flags. */
const NAME_CAPS: readonly { match: RegExp; caps: Capability[] }[] = [
  { match: /vl(?:$|[^a-z])|vision|llava|moondream|minicpm[^a-z]*v|pixtral|qvq/i, caps: ['vision'] },
  { match: /gemma[.\- ]?3/i, caps: ['vision'] },
  { match: /coder|code[-_ ]?llama|starcoder|codex/i, caps: ['code'] },
  { match: /r1|qwq|reason|think/i, caps: ['reasoning'] },
  { match: /qwen3/i, caps: ['reasoning'] },
  { match: /deepseek|qwen|llama[.\- ]?3|mistral|mixtral|phi[.\- ]?4|hermes|dolphin/i, caps: ['tools'] },
  { match: /uncensored|abliterated|dolphin|hermes|nous|openhermes|wizard|unaligned|heretic|orpheus|dans|personal/i, caps: UNFILTERED as Capability[] },
]

export function seedFor(base: string, cloud = false): SeedEntry | null {
  for (const entry of SEED_ENTRIES) {
    if (!!entry.cloudOnly !== cloud) continue
    if (entry.match.test(base)) return entry
  }
  return null
}

export function nameCapabilities(base: string): Capability[] {
  const out: Capability[] = []
  for (const row of NAME_CAPS) {
    if (row.match.test(base)) {
      for (const cap of row.caps) if (!out.includes(cap)) out.push(cap)
    }
  }
  return out
}
