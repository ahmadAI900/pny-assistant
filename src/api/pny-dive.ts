// PNYdive, our DeskDive fork, as the app sees it: one child process with a
// HUD session. The Rust side owns start/stop/status (commands/pny_drive.rs).
import { backendCall } from './backend'

export interface PnyDiveStatus {
  running: boolean
  pid: number | null
}

/** Qwen3-VL through Ollama's OpenAI-compatible endpoint: sees screenshots,
 *  fits the 12 GB card and is already the vision model on this machine. */
export const PNYDIVE_DEFAULT_MODEL = 'qwen3-vl:8b'
export const PNYDIVE_DEFAULT_ENDPOINT = 'http://127.0.0.1:11434/v1'

/** Shown under the model field, because the 4096 default really is the first
 *  thing that goes wrong: a full screenshot plus tools does not fit. */
export const PNYDIVE_MODEL_HINT =
  'A full screenshot needs more context than Ollama\'s default 4096 tokens. If PNYdive answers "HTTP 400", make a model with a larger context (ollama create <name> -f Modelfile with "PARAMETER num_ctx 16384") and pick it here.'

export function pnyDiveStatus(): Promise<PnyDiveStatus> {
  return backendCall('pny_dive_status')
}

export function pnyDiveStart(model: string, endpoint: string): Promise<PnyDiveStatus> {
  return backendCall('pny_dive_start', { model, endpoint })
}

export function pnyDiveStop(): Promise<PnyDiveStatus> {
  return backendCall('pny_dive_stop')
}
