/**
 * Streaming playback policy.
 *
 * The article is never synthesized as a whole. Sentences are requested one at a time
 * (the worker synthesizes roughly 30× faster than real time) and the controller keeps
 * roughly 20–40 seconds of audio buffered ahead of what is currently audible.
 */
export const BUFFER_MIN_SECONDS = 20;
export const BUFFER_TARGET_SECONDS = 30;
export const BUFFER_MAX_SECONDS = 40;

/** Rough Mandarin speaking-rate estimate used only to avoid overshooting the 40 s cap. */
export function estimateSentenceSeconds(text: string, speed: number): number {
  const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1;
  let chars = 0;
  for (const char of text) {
    if (!/\s/.test(char)) chars++;
  }
  const seconds = (chars * 0.22 + 0.4) / safeSpeed;
  return Math.min(15, Math.max(1.2, seconds));
}

export interface BufferDecisionInput {
  /** Audio already scheduled but not yet heard, in seconds. */
  bufferedSeconds: number;
  /** Synthesis requests sent to the worker but not yet scheduled on the audio clock. */
  inFlight: number;
  /** Sentences not yet requested. */
  remainingSentences: number;
  nextSentenceText: string;
  speed: number;
}

/**
 * Keep at most one sentence in flight. Refill while below 20 s; between 20 s and 30 s
 * only request the next sentence if it is estimated to fit under the 40 s ceiling.
 */
export function shouldSynthesizeNext(input: BufferDecisionInput): boolean {
  if (input.inFlight > 0 || input.remainingSentences <= 0) return false;
  const buffered = Math.max(0, input.bufferedSeconds);
  if (buffered < BUFFER_MIN_SECONDS) return true;
  if (buffered >= BUFFER_TARGET_SECONDS) return false;
  return buffered + estimateSentenceSeconds(input.nextSentenceText, input.speed) <= BUFFER_MAX_SECONDS;
}
