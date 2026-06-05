import { GoogleGenAI, Modality } from "@google/genai";
import type { TtsResult, TtsTimepoint } from "@bfs/core";

const TTS_MODEL = "gemini-2.5-flash-preview-tts";
const PCM_SAMPLE_RATE = 24_000;
const PCM_BYTES_PER_SAMPLE = 2;

const VOICE_BY_LANGUAGE: Record<string, string> = {
  pt: "Aoede",
  en: "Puck",
  es: "Charon",
  ar: "Schedar",
  default: "Aoede",
};

function voiceFor(language: string): string {
  return VOICE_BY_LANGUAGE[language.toLowerCase().split("-")[0] ?? ""] ??
    VOICE_BY_LANGUAGE.default!;
}

function pcmToWav(pcm: Buffer, sampleRate: number): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcm.length;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcm]);
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildTimepoints(
  sentences: string[],
  totalMs: number,
): TtsTimepoint[] {
  const totalChars = sentences.reduce((s, t) => s + t.length, 0);
  const timepoints: TtsTimepoint[] = [];
  let elapsed = 0;
  for (let i = 0; i < sentences.length; i++) {
    timepoints.push({ markName: `s${i}`, timeSeconds: elapsed / 1000 });
    const chars = sentences[i]?.length ?? 0;
    elapsed += totalChars > 0 ? (chars / totalChars) * totalMs : 0;
  }
  return timepoints;
}

export interface TtsInput {
  script: string;
  language: string;
}

export async function generateTts(
  input: TtsInput,
  store: { put(key: string, data: Uint8Array, ct?: string): Promise<string>; uri(key: string): string },
  jobId: string,
): Promise<TtsResult> {
  const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY ?? "" });

  const response = await ai.models.generateContent({
    model: TTS_MODEL,
    contents: [{ parts: [{ text: input.script }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voiceFor(input.language) },
        },
        languageCode: input.language,
      },
    },
  });

  const audioBase64 =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!audioBase64) throw new Error("TTS returned no audio data");

  const pcm = Buffer.from(audioBase64, "base64");
  const durationMs = Math.round(
    (pcm.length / (PCM_SAMPLE_RATE * PCM_BYTES_PER_SAMPLE)) * 1000,
  );

  const wav = pcmToWav(pcm, PCM_SAMPLE_RATE);
  const audioKey = `jobs/${jobId}/audio/narration.wav`;
  await store.put(audioKey, wav, "audio/wav");

  const sentences = splitSentences(input.script);
  const timepoints = buildTimepoints(sentences, durationMs);

  return {
    audioGcsUri: store.uri(audioKey),
    durationMs,
    timepoints,
    costCents: 0,
  };
}
