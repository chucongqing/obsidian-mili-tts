/// <reference lib="webworker" />
/**
 * Web Worker that owns the mili-tts WebAssembly module.
 * Keeping synthesis off the renderer thread is what keeps the Obsidian UI smooth.
 */
import init, { Mili, reserve, wasm_memory } from "./vendor/mili_glue.js";
import type { MainToWorker, WorkerToMain } from "./protocol";
import type { VoiceId } from "./constants";
import {
  pitchShiftFromSemitones,
  restSeconds,
  rested,
  sentenceDisplayText,
  type MiliSentence,
} from "./audio-utils";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (message: WorkerToMain, transfer: Transferable[] = []): void => {
  ctx.postMessage(message, transfer);
};

interface VoiceSlot {
  model: number;
  who: number;
}

interface Plan {
  jobId: number;
  text: string;
  sentences: MiliSentence[];
  rests: number[];
}

let mili: Mili | null = null;
let sampleRate = 24_000;
let hop = 256;
let jobSeq = 0;
let plan: Plan | null = null;
const slots = new Map<VoiceId, VoiceSlot>();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function handleInit(message: Extract<MainToWorker, { type: "init" }>): Promise<void> {
  if (!mili) {
    await init({ module_or_path: message.wasm });
    const instance = new Mili();
    try {
      instance.load_yomi(new Uint8Array(message.yomi));
    } catch (error) {
      instance.free();
      throw error;
    }
    mili = instance;
    sampleRate = instance.sample_rate();
    hop = instance.hop();
  }
  post({ type: "ready", requestId: message.requestId, sampleRate, hop });
}

function addVoice(modelBytes: ArrayBuffer): VoiceSlot {
  if (!mili) throw new Error("朗读引擎尚未初始化");
  const bytes = new Uint8Array(modelBytes);
  // reserve() allocates space inside the WASM linear memory; copy after it because the
  // memory can grow (and the old ArrayBuffer detach) during the allocation.
  const at = reserve(bytes.length);
  new Uint8Array(wasm_memory().buffer, at, bytes.length).set(bytes);
  const model = mili.load_voice();

  // Warm the voice with a tiny utterance, like the official demo, so the first sentence
  // does not pay one-time setup costs.
  const warmup = mili.speak(["<bos>", "a", "<eos>"], new Uint8Array([0, 1, 0]), model, 0, 1, 0, 0);
  warmup.free();
  return { model, who: 0 };
}

function handleVoice(message: Extract<MainToWorker, { type: "load-voice" }>): void {
  if (!mili) throw new Error("朗读引擎尚未初始化");
  if (!slots.has(message.voice)) {
    slots.set(message.voice, addVoice(message.model));
    sampleRate = mili.sample_rate();
    hop = mili.hop();
  }
  post({ type: "voice-loaded", requestId: message.requestId, voice: message.voice, sampleRate, hop });
}

function handlePlan(message: Extract<MainToWorker, { type: "plan" }>): void {
  if (!mili) throw new Error("朗读引擎尚未初始化");
  const sentences = JSON.parse(mili.read(message.text)) as MiliSentence[];
  if (!Array.isArray(sentences)) throw new Error("文本解析失败");
  const rests = sentences.map((sentence, index) => restSeconds(message.text, sentence, sentences[index + 1]));
  const jobId = ++jobSeq;
  plan = { jobId, text: message.text, sentences, rests };
  post({
    type: "plan",
    requestId: message.requestId,
    jobId,
    sentences: sentences.map((sentence) => sentenceDisplayText(message.text, sentence)),
  });
}

function handleSynth(message: Extract<MainToWorker, { type: "synth" }>): void {
  if (!mili || !plan || plan.jobId !== message.jobId) return; // stale request from a cancelled run
  const slot = slots.get(message.voice);
  if (!slot) throw new Error("所选音色尚未加载");
  const sentence = plan.sentences[message.index];
  if (!sentence) throw new Error(`句子索引超出范围：${message.index}`);

  const started = performance.now();
  const speed = Math.min(1.6, Math.max(0.6, message.speed));
  const speech = mili.speak(
    sentence.symbols,
    Uint8Array.from(sentence.tones),
    slot.model,
    slot.who,
    speed,
    pitchShiftFromSemitones(message.pitch),
    0,
  );
  let raw: Float32Array;
  try {
    raw = speech.audio();
  } finally {
    speech.free();
  }
  const withRest = rested(raw, plan.rests[message.index] / speed, sampleRate, hop);
  // Copy into a standalone buffer so it can be transferred without detaching WASM memory views.
  const samples = withRest instanceof Float32Array ? new Float32Array(withRest) : withRest;
  post(
    {
      type: "audio",
      jobId: plan.jobId,
      index: message.index,
      samples,
      sampleRate,
      tookMs: performance.now() - started,
    },
    [samples.buffer],
  );
}

async function dispatch(message: MainToWorker): Promise<void> {
  switch (message.type) {
    case "init":
      await handleInit(message);
      break;
    case "load-voice":
      handleVoice(message);
      break;
    case "plan":
      handlePlan(message);
      break;
    case "synth":
      handleSynth(message);
      break;
    case "cancel":
      plan = null;
      break;
  }
}

ctx.onmessage = (event: MessageEvent<MainToWorker>) => {
  const message = event.data;
  dispatch(message).catch((error: unknown) => {
    const requestId = "requestId" in message ? message.requestId : undefined;
    const jobId = "jobId" in message ? message.jobId : undefined;
    const index = "index" in message ? message.index : undefined;
    post({ type: "error", requestId, jobId, index, message: errorMessage(error) });
  });
};
