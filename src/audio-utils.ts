/**
 * Pure helpers shared by the Web Worker and the unit tests.
 * The pause rules mirror mili-tts web/site/reading.js so sentence-by-sentence synthesis
 * keeps the same natural rhythm as the official demo.
 */

export interface TextSpan {
  char_start: number;
  char_end: number;
  utf16_start: number;
  utf16_end: number;
}

/** One sentence as returned by the mili-tts frontend's `read(text)` JSON. */
export interface MiliSentence {
  symbols: string[];
  tones: number[];
  pinyin?: string[];
  symbol_spans: Array<TextSpan | null>;
}

function spansOf(sentence: MiliSentence): TextSpan[] {
  return sentence.symbol_spans.filter((span): span is TextSpan => span !== null);
}

/** The slice of the original text that this sentence reads. */
export function sentenceDisplayText(text: string, sentence: MiliSentence): string {
  const spans = spansOf(sentence);
  if (!spans.length) return "";
  let start = Infinity;
  let end = -1;
  for (const span of spans) {
    if (span.utf16_start < start) start = span.utf16_start;
    if (span.utf16_end > end) end = span.utf16_end;
  }
  if (end <= start) return "";
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

/**
 * Silence between the last sound of a sentence and the end of its audio, in seconds,
 * when `next` follows it. A newline between them is a paragraph break.
 */
export function restSeconds(text: string, current: MiliSentence, next?: MiliSentence): number {
  const currentSpans = spansOf(current);
  const nextSpans = next ? spansOf(next) : [];
  if (!currentSpans.length || !nextSpans.length) return 0;
  const ends = Math.max(...currentSpans.map((span) => span.utf16_end));
  const begins = Math.min(...nextSpans.map((span) => span.utf16_start));
  const between = text.slice(ends, begins);
  if (/[\n\r]/.test(between)) return 0.75;
  const mark = current.symbols.at(-2) ?? "";
  if (/^[.!?…]$/.test(mark)) return 0.5;
  if (/^[,;]$/.test(mark)) return 0.25;
  return 0;
}

const LOUDNESS_WINDOW_SECONDS = 0.01;

/** Loudness from 0 to 1 in 10 ms windows; used only to find the audible tail. */
export function loudness(audio: Float32Array, windowSize: number): number[] {
  const out: number[] = [];
  for (let at = 0; at < audio.length; at += windowSize) {
    const end = Math.min(audio.length, at + windowSize);
    let sum = 0;
    for (let i = at; i < end; i++) sum += audio[i] * audio[i];
    out.push(Math.min(1, Math.sqrt(sum / (end - at)) * 4));
  }
  return out;
}

/**
 * Adds silence until at most `seconds` remain after the last audible sample, rounded to
 * whole frames of `hop` samples. Returns the original array when no padding is needed.
 */
export function rested(audio: Float32Array, seconds: number, sampleRate: number, hop: number): Float32Array {
  if (!(seconds > 0)) return audio;
  const windowSize = Math.round(sampleRate * LOUDNESS_WINDOW_SECONDS);
  const loud = loudness(audio, windowSize);
  let last = -1;
  for (let i = loud.length - 1; i >= 0; i--) {
    if (loud[i] > 0.04) {
      last = i;
      break;
    }
  }
  const frames = Math.ceil(((last + 1) * windowSize + seconds * sampleRate - audio.length) / hop);
  if (frames <= 0) return audio;
  const out = new Float32Array(audio.length + frames * hop);
  out.set(audio);
  return out;
}

/** Pitch slider value in semitones -> the log-pitch shift the model expects. */
export function pitchShiftFromSemitones(semitones: number): number {
  return (semitones * Math.LN2) / 12;
}
