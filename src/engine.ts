import type { DataAdapter } from "obsidian";
import type { VoiceId } from "./constants";
import { voiceInfo } from "./constants";
import type {
  EngineAudioEvent,
  EngineErrorEvent,
  MainToWorker,
  WorkerToMain,
} from "./protocol";

export interface EngineInfo {
  sampleRate: number;
  hop: number;
}

export interface SynthRequest {
  jobId: number;
  index: number;
  voice: VoiceId;
  speed: number;
  pitch: number;
}

export interface PlanResult {
  jobId: number;
  sentences: string[];
}

interface PendingRequest {
  resolve: (message: WorkerToMain) => void;
  reject: (error: Error) => void;
}

export interface MiliEngineOptions {
  adapter: DataAdapter;
  /** Vault-relative directory that contains worker.js, mili.wasm, yomi.gguf and the voices. */
  assetDir: string;
  onAudio?: (event: EngineAudioEvent) => void;
  onError?: (event: EngineErrorEvent) => void;
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Main-thread facade for the mili-tts worker.
 * Reads the bundled engine files through Obsidian's vault adapter (works on desktop and
 * mobile without app:// fetch quirks), starts a blob Worker and speaks a small RPC protocol.
 */
export class MiliEngine {
  private readonly options: MiliEngineOptions;
  private worker: Worker | null = null;
  private requestSeq = 0;
  private pending = new Map<number, PendingRequest>();
  private initPromise: Promise<EngineInfo> | null = null;
  private voicePromises = new Map<VoiceId, Promise<void>>();
  private info: EngineInfo = { sampleRate: 24_000, hop: 256 };
  private readonly loadedVoices = new Set<VoiceId>();
  private disposed = false;

  constructor(options: MiliEngineOptions) {
    this.options = options;
  }

  get sampleRate(): number {
    return this.info.sampleRate;
  }

  get hop(): number {
    return this.info.hop;
  }

  isVoiceLoaded(voice: VoiceId): boolean {
    return this.loadedVoices.has(voice);
  }

  /** Initializes the WASM engine and yomi model once. Safe to call repeatedly. */
  init(onStatus?: (label: string) => void): Promise<EngineInfo> {
    if (this.disposed) return Promise.reject(new Error("朗读引擎已关闭"));
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.createEngine(onStatus).catch((error: unknown) => {
      this.resetWorker();
      this.initPromise = null;
      throw toError(error);
    });
    return this.initPromise;
  }

  private async createEngine(onStatus?: (label: string) => void): Promise<EngineInfo> {
    onStatus?.("读取朗读引擎…");
    const { adapter, assetDir } = this.options;
    const [workerSource, wasm, yomi] = await Promise.all([
      adapter.read(`${assetDir}/worker.js`),
      adapter.readBinary(`${assetDir}/mili.wasm`),
      adapter.readBinary(`${assetDir}/yomi.gguf`),
    ]);

    onStatus?.("启动朗读引擎…");
    const blobUrl = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
    let worker: Worker;
    try {
      worker = new Worker(blobUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
    this.attachWorker(worker);

    const ready = await this.request<Extract<WorkerToMain, { type: "ready" }>>((requestId) => {
      const message: MainToWorker = { type: "init", requestId, wasm, yomi };
      worker.postMessage(message, [wasm, yomi]);
    });
    this.info = { sampleRate: ready.sampleRate, hop: ready.hop };
    return this.info;
  }

  private attachWorker(worker: Worker): void {
    this.worker = worker;
    worker.onmessage = (event: MessageEvent<WorkerToMain>) => this.handleMessage(event.data);
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault?.();
      this.handleWorkerFailure(event.message || "朗读引擎异常退出");
    };
    worker.onmessageerror = () => this.handleWorkerFailure("朗读引擎消息无法读取");
  }

  private handleWorkerFailure(message: string): void {
    const hasPending = this.pending.size > 0;
    this.resetWorker();
    if (!hasPending) this.options.onError?.({ message });
  }

  private resetWorker(): void {
    const worker = this.worker;
    this.worker = null;
    this.initPromise = null;
    this.loadedVoices.clear();
    this.voicePromises.clear();
    this.info = { sampleRate: 24_000, hop: 256 };
    for (const [, pending] of this.pending) pending.reject(new Error("朗读引擎已停止"));
    this.pending.clear();
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      try {
        worker.terminate();
      } catch {
        // Already terminated.
      }
    }
  }

  private request<T extends WorkerToMain>(send: (requestId: number) => void): Promise<T> {
    const requestId = ++this.requestSeq;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: (message) => resolve(message as T),
        reject,
      });
      try {
        send(requestId);
      } catch (error) {
        this.pending.delete(requestId);
        reject(toError(error));
      }
    });
  }

  private handleMessage(message: WorkerToMain): void {
    switch (message.type) {
      case "ready":
      case "voice-loaded":
      case "plan": {
        const pending = this.pending.get(message.requestId);
        if (pending) {
          this.pending.delete(message.requestId);
          pending.resolve(message);
        }
        break;
      }
      case "audio":
        this.options.onAudio?.({
          jobId: message.jobId,
          index: message.index,
          samples: message.samples,
          sampleRate: message.sampleRate,
          tookMs: message.tookMs,
        });
        break;
      case "error": {
        if (message.requestId !== undefined) {
          const pending = this.pending.get(message.requestId);
          if (pending) {
            this.pending.delete(message.requestId);
            pending.reject(new Error(message.message));
            break;
          }
        }
        this.options.onError?.({ jobId: message.jobId, index: message.index, message: message.message });
        break;
      }
    }
  }

  /** Loads a voice model into WASM memory. The model is read from the plugin folder. */
  async ensureVoice(voice: VoiceId, onStatus?: (label: string) => void): Promise<void> {
    await this.init(onStatus);
    if (this.loadedVoices.has(voice)) return;
    const existing = this.voicePromises.get(voice);
    if (existing) return existing;

    const load = (async () => {
      const worker = this.worker;
      if (!worker) throw new Error("朗读引擎尚未启动");
      const info = voiceInfo(voice);
      onStatus?.(`加载${info.label}音色…`);
      const model = await this.options.adapter.readBinary(`${this.options.assetDir}/${info.file}`);
      if (this.worker !== worker) throw new Error("朗读引擎已重新启动");
      await this.request<Extract<WorkerToMain, { type: "voice-loaded" }>>((requestId) => {
        const message: MainToWorker = { type: "load-voice", requestId, voice, model };
        worker.postMessage(message, [model]);
      });
      if (this.worker === worker) this.loadedVoices.add(voice);
    })();

    this.voicePromises.set(voice, load);
    try {
      await load;
    } finally {
      if (this.voicePromises.get(voice) === load) this.voicePromises.delete(voice);
    }
  }

  /** Asks the worker to split text into sentences and returns display strings for them. */
  async plan(text: string): Promise<PlanResult> {
    await this.init();
    const worker = this.worker;
    if (!worker) throw new Error("朗读引擎尚未启动");
    const response = await this.request<Extract<WorkerToMain, { type: "plan" }>>((requestId) => {
      const message: MainToWorker = { type: "plan", requestId, text };
      worker.postMessage(message);
    });
    return { jobId: response.jobId, sentences: response.sentences };
  }

  /** Requests one sentence. Results arrive through the onAudio callback. */
  synth(request: SynthRequest): void {
    const worker = this.worker;
    if (!worker) {
      this.options.onError?.({ jobId: request.jobId, index: request.index, message: "朗读引擎尚未启动" });
      return;
    }
    const message: MainToWorker = {
      type: "synth",
      jobId: request.jobId,
      index: request.index,
      voice: request.voice,
      speed: request.speed,
      pitch: request.pitch,
    };
    worker.postMessage(message);
  }

  /** Drops the worker's current sentence plan, ignoring any queued synthesis requests. */
  cancel(): void {
    const worker = this.worker;
    if (!worker) return;
    const message: MainToWorker = { type: "cancel" };
    worker.postMessage(message);
  }

  dispose(): void {
    this.disposed = true;
    this.resetWorker();
  }
}
