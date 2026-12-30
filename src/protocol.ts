import type { VoiceId } from "./constants";

/** Messages sent from the plugin (main thread) to the TTS Web Worker. */
export type MainToWorker =
  | { type: "init"; requestId: number; wasm: ArrayBuffer; yomi: ArrayBuffer }
  | { type: "load-voice"; requestId: number; voice: VoiceId; model: ArrayBuffer }
  | { type: "plan"; requestId: number; text: string }
  | { type: "synth"; jobId: number; index: number; voice: VoiceId; speed: number; pitch: number }
  | { type: "cancel" };

/** Messages sent from the TTS Web Worker back to the plugin. */
export type WorkerToMain =
  | { type: "ready"; requestId: number; sampleRate: number; hop: number }
  | { type: "voice-loaded"; requestId: number; voice: VoiceId; sampleRate: number; hop: number }
  | { type: "plan"; requestId: number; jobId: number; sentences: string[] }
  | {
      type: "audio";
      jobId: number;
      index: number;
      samples: Float32Array<ArrayBuffer>;
      sampleRate: number;
      tookMs: number;
    }
  | { type: "error"; requestId?: number; jobId?: number; index?: number; message: string };

export interface EngineAudioEvent {
  jobId: number;
  index: number;
  samples: Float32Array<ArrayBuffer>;
  sampleRate: number;
  tookMs: number;
}

export interface EngineErrorEvent {
  jobId?: number;
  index?: number;
  message: string;
}
