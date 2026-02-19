/**
 * Extract bullet-point-like lines from raw text (e.g. from PDF extraction).
 * Detects lines starting with common bullet chars, numbers, or that look like list items.
 */
const BULLET_STARTS = /^[\s]*[•·▪▸♦\-\*]\s+/;
const NUMBERED_START = /^[\s]*\d+[.)]\s+/;

export function extractBulletsFromText(rawText: string): string[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const bullets: string[] = [];
  let current: string[] = [];

  function flush() {
    const joined = current.join(" ").trim();
    if (joined.length > 0) bullets.push(joined);
    current = [];
  }

  for (const line of lines) {
    const isBullet = BULLET_STARTS.test(line) || NUMBERED_START.test(line);
    const cleaned = line.replace(BULLET_STARTS, "").replace(NUMBERED_START, "").trim();

    if (isBullet && cleaned.length > 0) {
      flush();
      current.push(cleaned);
    } else if (current.length > 0 && line.length > 0 && line.length < 200) {
      current.push(line);
    } else {
      flush();
    }
  }
  flush();

  if (bullets.length === 0 && lines.length > 0) {
    return lines.filter((l) => l.length > 10 && l.length < 500);
  }
  return bullets;
}
