export const SCRIPT_MIN_WORDS = 1800;
export const SCRIPT_MAX_WORDS = 2200;

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  return trimmed.split(/\s+/u).length;
}

export function wordCountOk(
  text: string,
  min: number = SCRIPT_MIN_WORDS,
  max: number = SCRIPT_MAX_WORDS,
): boolean {
  const n = countWords(text);
  return n >= min && n <= max;
}
