/**
 * The name a person reads for one of the tools through which PNY runs itself.
 *
 * The internal names (`pny_service`, `pny_models`, ...) stay as they are: models,
 * tests and cache lists depend on them. Only what the chat row and the phone
 * show changes. Read as words they came out as "PNY service"; the name is PNY,
 * both letters capital, wherever it shows.
 *
 * Plain strings rather than the constants in settings-tool-names.ts, which pull
 * in the settings catalog; a test keeps the two in step.
 */
export const PNY_TOOL_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  pny_service: 'PNY Service',
  pny_models: 'PNY Models',
  pny_download: 'PNY Download',
  pny_open_settings: 'PNY Open Settings',
}

/** "pny" as a word is always "PNY": "PNY service" → "PNY service". */
export function upperLu(text: string): string {
  return text.replace(/\blu\b/gi, 'PNY')
}
