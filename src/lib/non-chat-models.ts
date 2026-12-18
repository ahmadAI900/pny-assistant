/**
 * Model names a server lists that are not chat models.
 *
 * A provider's `/v1/models` is an inventory, not a chat menu: Groq lists
 * whisper (speech to text), orpheus (text to speech) and prompt-guard (a
 * safety classifier) beside its chat models. Picking one of those in the chat
 * picker can only end in an error, so they are dropped where the list is read.
 *
 * Only names that are never a chat model are listed here. Embedding models
 * have their own filter (isEmbeddingGgufName in api/engine), and a model that
 * merely sounds specialised is kept: hiding a model someone could chat with is
 * worse than showing one they cannot.
 */
const NON_CHAT: readonly RegExp[] = [
  /(^|[-_/])whisper([-_/]|$)/i,        // speech to text
  /(^|[-_/])orpheus([-_/]|$)/i,        // text to speech (canopylabs)
  // Text to speech, only as a whole word at the start or the end: a chat model
  // that merely has "tts" somewhere in the middle of its name stays.
  /^tts([-_/]|$)|[-_/]tts$/i,
  /(^|[-_/])prompt-guard([-_/]|$)/i,   // safety classifier, not a chat model
  /(^|[-_/])rerank(er)?([-_/]|$)/i,    // reranker
]

export function isNonChatModelName(name: string): boolean {
  const n = (name ?? '').trim()
  return n !== '' && NON_CHAT.some((re) => re.test(n))
}

/** The one filter for a server's model list: chat models only. */
export function isChatModelName(name: string, isEmbedding: (name: string) => boolean): boolean {
  return !isEmbedding(name) && !isNonChatModelName(name)
}
