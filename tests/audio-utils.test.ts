import { describe, expect, it } from "vitest";
import {
  pitchShiftFromSemitones,
  restSeconds,
  rested,
  sentenceDisplayText,
  type MiliSentence,
  type TextSpan,
} from "../src/audio-utils";

const span = (start: number, end: number): TextSpan => ({
  char_start: start,
  char_end: end,
  utf16_start: start,
  utf16_end: end,
});

function sentence(start: number, end: number, mark: string): MiliSentence {
  return {
    symbols: ["<bos>", "n", "i", mark, "<eos>"],
    tones: [0, 0, 0, 0, 0],
    symbol_spans: [null, span(start, end), span(start, end), null, null],
  };
}

describe("sentenceDisplayText", () => {
  it("slices the original text using the span range", () => {
    const text = "第一句。\n第二句，带 English 单词！";
    const s: MiliSentence = {
      symbols: [],
      tones: [],
      symbol_spans: [null, { ...span(5, 10), char_end: 8 }, null],
    };
    expect(sentenceDisplayText(text, s)).toBe("第二句，带");
  });

  it("returns an empty string when there are no spans", () => {
    expect(sentenceDisplayText("abc", { symbols: [], tones: [], symbol_spans: [null] })).toBe("");
  });
});

describe("restSeconds", () => {
  it("assigns paragraph, sentence and clause pauses like the official demo", () => {
    const paragraph = "你好。\n再见。";
    expect(restSeconds(paragraph, sentence(0, 3, "."), sentence(4, 7, "."))).toBe(0.75);

    const sentenceGap = "你好。再见。";
    expect(restSeconds(sentenceGap, sentence(0, 3, "."), sentence(3, 6, "."))).toBe(0.5);
    expect(restSeconds(sentenceGap, sentence(0, 3, "!"), sentence(3, 6, "."))).toBe(0.5);
    expect(restSeconds(sentenceGap, sentence(0, 3, "…"), sentence(3, 6, "."))).toBe(0.5);

    expect(restSeconds(sentenceGap, sentence(0, 3, ","), sentence(3, 6, "."))).toBe(0.25);
    expect(restSeconds(sentenceGap, sentence(0, 3, ";"), sentence(3, 6, "."))).toBe(0.25);
    expect(restSeconds(sentenceGap, sentence(0, 3, "#1"), sentence(3, 6, "."))).toBe(0);
  });

  it("returns zero for the last sentence or missing spans", () => {
    expect(restSeconds("你好。", sentence(0, 3, "."))).toBe(0);
    expect(
      restSeconds("你好。", { symbols: ["<bos>", "<eos>"], tones: [], symbol_spans: [null, null] }, sentence(0, 3, ".")),
    ).toBe(0);
  });
});

describe("rested", () => {
  it("pads a quiet tail to the requested number of seconds", () => {
    const sampleRate = 24_000;
    const hop = 256;
    const audio = new Float32Array(sampleRate / 2); // 0.5 s
    for (let i = 0; i < sampleRate * 0.3; i++) audio[i] = Math.sin((i / sampleRate) * 2 * Math.PI * 440) * 0.5;

    const padded = rested(audio, 0.5, sampleRate, hop);
    expect(padded.length).toBeGreaterThan(audio.length);
    // The extra tail must be digital silence.
    for (let i = audio.length; i < padded.length; i++) expect(padded[i]).toBe(0);
    // The audible part is untouched.
    expect(padded[100]).toBe(audio[100]);
  });

  it("returns the same array when no padding is needed or seconds is zero", () => {
    const sampleRate = 24_000;
    const audio = new Float32Array(1000).fill(0.2);
    audio[990] = 0.2; // loudness right up to the end
    expect(rested(audio, 0, sampleRate, 256)).toBe(audio);
    const padded = rested(audio, 0.05, sampleRate, 256);
    expect(padded.length).toBeGreaterThan(audio.length);
  });
});

describe("pitchShiftFromSemitones", () => {
  it("matches the demo's log-pitch conversion", () => {
    expect(pitchShiftFromSemitones(0)).toBe(0);
    expect(pitchShiftFromSemitones(12)).toBeCloseTo(Math.LN2, 12);
    expect(pitchShiftFromSemitones(-6)).toBeCloseTo(-Math.LN2 / 2, 12);
  });
});
