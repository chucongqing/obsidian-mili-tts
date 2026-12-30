import { describe, expect, it } from "vitest";
import {
  BUFFER_MAX_SECONDS,
  BUFFER_MIN_SECONDS,
  BUFFER_TARGET_SECONDS,
  estimateSentenceSeconds,
  shouldSynthesizeNext,
} from "../src/buffer-policy";
import { DEFAULT_SETTINGS, sanitizeSettings, formatPitch, formatSpeed } from "../src/constants";

describe("streaming buffer policy", () => {
  const base = { inFlight: 0, remainingSentences: 100, nextSentenceText: "这是一个普通长度的句子。", speed: 1 };

  it("keeps the configured window within 20–40 seconds", () => {
    expect(BUFFER_MIN_SECONDS).toBe(20);
    expect(BUFFER_TARGET_SECONDS).toBe(30);
    expect(BUFFER_MAX_SECONDS).toBe(40);
  });

  it("always requests while below 20 s", () => {
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 0 })).toBe(true);
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 19.9 })).toBe(true);
  });

  it("never has more than one synthesis request in flight", () => {
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 5, inFlight: 1 })).toBe(false);
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 35, inFlight: 1 })).toBe(false);
  });

  it("stops requesting once 30 s are buffered", () => {
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 30 })).toBe(false);
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 38 })).toBe(false);
  });

  it("between 20 and 30 s, requests only if the next sentence should fit under 40 s", () => {
    const short = "短句。";
    const long = "长".repeat(60);
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 20, nextSentenceText: short })).toBe(true);
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 35, nextSentenceText: short })).toBe(false);
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 25, nextSentenceText: long })).toBe(true);
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 27, nextSentenceText: long })).toBe(false);
  });

  it("does nothing when the article is exhausted", () => {
    expect(shouldSynthesizeNext({ ...base, bufferedSeconds: 0, remainingSentences: 0 })).toBe(false);
  });

  it("estimates sentence durations with sensible bounds", () => {
    expect(estimateSentenceSeconds("", 1)).toBe(1.2);
    expect(estimateSentenceSeconds("中".repeat(60), 1)).toBeCloseTo(13.6, 6);
    expect(estimateSentenceSeconds("中".repeat(100), 0.6)).toBe(15);
    expect(estimateSentenceSeconds("中".repeat(20), 1.6)).toBeLessThan(estimateSentenceSeconds("中".repeat(20), 1));
  });

  it("simulated streaming stays inside roughly 20–40 s and schedules early", () => {
    const sentenceSeconds = 3.5;
    let buffered = 0;
    let inFlight = 0;
    let remaining = 500;
    let requested = 0;
    let firstRequestAtBuffered = -1;
    while (remaining > 0) {
      if (shouldSynthesizeNext({ ...base, bufferedSeconds: buffered, inFlight, remainingSentences: remaining })) {
        if (firstRequestAtBuffered < 0) firstRequestAtBuffered = buffered;
        inFlight++;
        remaining--;
        requested++;
      }
      if (inFlight > 0) {
        // Synthesizing is much faster than playback: assume it returns immediately.
        inFlight--;
        buffered += sentenceSeconds;
      } else {
        // Consume one second of audio.
        buffered = Math.max(0, buffered - 1);
      }
      expect(buffered).toBeLessThanOrEqual(BUFFER_MAX_SECONDS + sentenceSeconds);
    }
    expect(firstRequestAtBuffered).toBe(0);
    expect(requested).toBe(500);
  });
});

describe("settings helpers", () => {
  it("sanitizes invalid stored values and clamps ranges", () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ voice: "nope", speed: 99, pitch: -99, startFromCursor: "yes" })).toEqual({
      voice: "suqing",
      speed: 1.6,
      pitch: -6,
      startFromCursor: true,
    });
    expect(sanitizeSettings({ voice: "linxi", speed: 0.72, pitch: 2.4, startFromCursor: false })).toEqual({
      voice: "linxi",
      speed: 0.7,
      pitch: 2,
      startFromCursor: false,
    });
  });

  it("formats speed and pitch", () => {
    expect(formatSpeed(1)).toBe("1.0×");
    expect(formatPitch(0)).toBe("原声");
    expect(formatPitch(2)).toBe("+2 半音");
    expect(formatPitch(-3)).toBe("-3 半音");
  });
});
