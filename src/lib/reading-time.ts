export const READING_WORDS_PER_MINUTE = 200;

export function estimateReadingTime(content: string | null | undefined): number {
  if (!content) return 1;
  const text = content.replace(/<[^>]*>/g, " ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / READING_WORDS_PER_MINUTE));
}
