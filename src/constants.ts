export type VoiceId = "suqing" | "linxi" | "luchuan";

export interface VoiceInfo {
  id: VoiceId;
  label: string;
  gender: string;
  file: string;
}

export const VOICES: readonly VoiceInfo[] = [
  { id: "suqing", label: "苏晴", gender: "女声", file: "suqing.gguf" },
  { id: "linxi", label: "林溪", gender: "女声", file: "linxi.gguf" },
  { id: "luchuan", label: "陆川", gender: "男声", file: "luchuan.gguf" },
];

export const VOICE_IDS = VOICES.map((voice) => voice.id);

export function isVoiceId(value: unknown): value is VoiceId {
  return typeof value === "string" && (VOICE_IDS as string[]).includes(value);
}

export function voiceInfo(id: VoiceId): VoiceInfo {
  return VOICES.find((voice) => voice.id === id) ?? VOICES[0];
}

export const SPEED_MIN = 0.6;
export const SPEED_MAX = 1.6;
export const SPEED_STEP = 0.1;
export const SPEED_OPTIONS = [0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6] as const;

export const PITCH_MIN = -6;
export const PITCH_MAX = 6;
export const PITCH_OPTIONS = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6] as const;

export interface ReaderOptions {
  voice: VoiceId;
  /** 1.0 is normal speed; 0.6–1.6. */
  speed: number;
  /** Semitones; 0 is the original voice, -6 to +6. */
  pitch: number;
}

export interface MiliTtsSettings extends ReaderOptions {
  /** When a Markdown editor has focus, begin at the paragraph under the cursor. */
  startFromCursor: boolean;
}

export const DEFAULT_SETTINGS: MiliTtsSettings = {
  voice: "suqing",
  speed: 1.0,
  pitch: 0,
  startFromCursor: true,
};

export function sanitizeSettings(raw: unknown): MiliTtsSettings {
  const value = (raw ?? {}) as Partial<Record<keyof MiliTtsSettings, unknown>>;
  const speed = typeof value.speed === "number" && Number.isFinite(value.speed) ? value.speed : DEFAULT_SETTINGS.speed;
  const pitch = typeof value.pitch === "number" && Number.isFinite(value.pitch) ? value.pitch : DEFAULT_SETTINGS.pitch;
  return {
    voice: isVoiceId(value.voice) ? value.voice : DEFAULT_SETTINGS.voice,
    speed: Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.round(speed * 10) / 10)),
    pitch: Math.min(PITCH_MAX, Math.max(PITCH_MIN, Math.round(pitch))),
    startFromCursor: typeof value.startFromCursor === "boolean" ? value.startFromCursor : DEFAULT_SETTINGS.startFromCursor,
  };
}

export function formatPitch(pitch: number): string {
  if (pitch === 0) return "原声";
  return `${pitch > 0 ? "+" : ""}${pitch} 半音`;
}

export function formatSpeed(speed: number): string {
  return `${speed.toFixed(1)}×`;
}

export const PLUGIN_VERSION = "0.1.0";
