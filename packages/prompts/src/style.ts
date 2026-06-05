export const STYLE_SUFFIX = [
  "premium biblical wealth storybook illustration",
  "luxury children's book artwork",
  "Disney DreamWorks inspired illustration",
  "warm golden hour lighting",
  "volumetric sun rays",
  "soft magical glowing particles",
  "warm amber and gold color palette",
  "cinematic composition, rule of thirds",
  "ultra detailed digital painting, hand-painted look",
  "soft shadows, high detail textures",
  "2D illustration, not photorealistic",
  "4k masterpiece",
].join(", ");

export const STYLE_NEGATIVE_PROMPT =
  "photorealistic, photo, 3d render, distorted faces, text artifacts, watermark, low quality";

export function sceneImagePrompt(
  visualPrompt: string,
  character?: string | null,
): string {
  const subject = character ? `${visualPrompt}, ${character}` : visualPrompt;
  return `${subject}, ${STYLE_SUFFIX}`;
}

export const IMAGE_ASPECT_RATIO = "16:9";
