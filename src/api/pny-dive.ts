// PNYdive, our DeskDive fork, as the app sees it: one child process with a
// HUD session. The Rust side owns start/stop/status (commands/pny_drive.rs).
import { backendCall } from './backend'

export interface PnyDiveStatus {
  running: boolean
  pid: number | null
}

/** Where the brain runs: this machine (Ollama), the OpenRouter gateway or
 *  OpenCode Zen. */
export type PnyDiveProvider = 'local' | 'openrouter' | 'opencode'

/** Qwen3-VL through Ollama's OpenAI-compatible endpoint: sees screenshots,
 *  fits the 12 GB card and is already the vision model on this machine. */
export const PNYDIVE_DEFAULT_MODEL = 'qwen3-vl:8b'
export const PNYDIVE_DEFAULT_ENDPOINT = 'http://127.0.0.1:11434/v1'
/** Fixed: the gateway's OpenAI-compatible root. */
export const PNYDIVE_OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1'
/** Fixed: OpenCode Zen's OpenAI-compatible root. */
export const PNYDIVE_OPENCODE_ENDPOINT = 'https://opencode.ai/zen/v1'
/** The same gateway under the address its model catalogue states. A key saved
 *  for either address is found. */
export const PNYDIVE_OPENCODE_INFERENCE_ENDPOINT = 'https://opencode.ai/inference/openai/v1'

/** Shown under the model field, because the 4096 default really is the first
 *  thing that goes wrong: a full screenshot plus tools does not fit. */
export const PNYDIVE_MODEL_HINT =
  'A full screenshot needs more context than Ollama\'s default 4096 tokens. If PNYdive answers "HTTP 400", make a model with a larger context (ollama create <name> -f Modelfile with "PARAMETER num_ctx 16384") and pick it here.'

/** OpenRouter model ids are vendor/name, copied from openrouter.ai/models. */
export const PNYDIVE_OPENROUTER_HINT =
  'Paste the model id from openrouter.ai/models (for example vendor/name). The key comes from Settings > Providers, OpenRouter; it is read from the OS vault and never written to a file.'

/** OpenCode Zen model ids are short names; the free ones end in -free. */
export const PNYDIVE_OPENCODE_HINT =
  'Paste a model id from opencode.ai, for example nemotron-3.5-super-vl-free or mimo-v2.6-flash-free (both free, vision and tools). The key comes from Settings > Providers, OpenCode Zen.'

export function pnyDiveStatus(): Promise<PnyDiveStatus> {
  return backendCall('pny_dive_status')
}

export function pnyDiveStart(provider: PnyDiveProvider, model: string, endpoint: string, apiKey = ''): Promise<PnyDiveStatus> {
  return backendCall('pny_dive_start', { provider, model, endpoint, apiKey })
}

export function pnyDiveStop(): Promise<PnyDiveStatus> {
  return backendCall('pny_dive_stop')
}
