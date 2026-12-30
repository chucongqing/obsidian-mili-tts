// Minimal typings for the vendored wasm-bindgen glue (mili_glue.js).

export class Speech {
  audio(): Float32Array;
  durations(): Uint32Array;
  f0(): Float32Array;
  free(): void;
}

export class Mili {
  constructor();
  load_yomi(gguf: Uint8Array): void;
  load_voice(): number;
  read(text: string): string;
  speak(
    symbols: string[],
    tones: Uint8Array,
    model: number,
    who: number,
    speed: number,
    pitch_shift: number,
    seed: number,
  ): Speech;
  sample_rate(): number;
  hop(): number;
  free(): void;
}

export function reserve(length: number): number;
export function wasm_memory(): WebAssembly.Memory;

export interface InitInput {
  module_or_path: ArrayBuffer | Uint8Array;
}

export default function init(input?: InitInput): Promise<unknown>;
