import { GoogleGenAI } from "@google/genai";
import { sceneImagePrompt, STYLE_NEGATIVE_PROMPT, IMAGE_ASPECT_RATIO } from "@bfs/prompts";

const IMAGEN_MODEL = "imagen-3.0-generate-002";

export interface ImagenInput {
  jobId: string;
  jobSeed: number;
  sceneIndex: number;
  visualPrompt: string;
  character: string | null;
}

export interface ImagenResult {
  gcsUri: string;
  sceneIndex: number;
  costCents: number;
}

export async function generateSceneImage(
  input: ImagenInput,
  store: { put(key: string, data: Uint8Array, ct?: string): Promise<string>; uri(key: string): string },
): Promise<ImagenResult> {
  const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY ?? "" });

  const prompt = sceneImagePrompt(input.visualPrompt, input.character);

  const response = await ai.models.generateImages({
    model: IMAGEN_MODEL,
    prompt,
    config: {
      numberOfImages: 1,
      aspectRatio: IMAGE_ASPECT_RATIO,
      seed: input.jobSeed + input.sceneIndex,
      negativePrompt: STYLE_NEGATIVE_PROMPT,
    },
  });

  const imageB64 = response.generatedImages?.[0]?.image?.imageBytes;
  if (!imageB64) throw new Error(`Imagen returned no image for scene ${input.sceneIndex}`);

  const imageBytes = Buffer.from(imageB64, "base64");
  const key = `jobs/${input.jobId}/images/scene_${String(input.sceneIndex).padStart(3, "0")}.png`;
  await store.put(key, imageBytes, "image/png");

  return {
    gcsUri: store.uri(key),
    sceneIndex: input.sceneIndex,
    costCents: 4,
  };
}

export async function generateAllSceneImages(
  scenes: Array<{ index: number; visualPrompt: string; character: string | null }>,
  jobId: string,
  jobSeed: number,
  store: { put(key: string, data: Uint8Array, ct?: string): Promise<string>; uri(key: string): string },
): Promise<ImagenResult[]> {
  const results: ImagenResult[] = [];
  for (const scene of scenes) {
    const r = await generateSceneImage(
      { jobId, jobSeed, sceneIndex: scene.index, visualPrompt: scene.visualPrompt, character: scene.character },
      store,
    );
    results.push(r);
  }
  return results;
}
