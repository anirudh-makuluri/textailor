/**
 * Extract likely skills/keywords from a job description (frontend-only, heuristic).
 */

const STOP_WORDS = new Set(
  "the a an and or but in on at to for of with by from as is was are were been be have has had do does did will would could should may might must can this that these those it its".split(
    " "
  )
);

/** Words that often indicate a skill or tool when capitalized or in JD */
const SKILL_INDICATORS = new Set([
  "react", "vue", "angular", "node", "python", "java", "typescript", "javascript",
  "aws", "kubernetes", "docker", "sql", "nosql", "redis", "graphql", "rest",
  "agile", "scrum", "ci/cd", "terraform", "ansible", "linux", "git", "api",
  "machine learning", "ml", "nlp", "data", "frontend", "backend", "fullstack",
  "websocket", "grpc", "microservices", "postgresql", "mongodb", "kafka",
  "tailwind", "next.js", "redux", "jest", "testing", "tdd", "oop", "rpc",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s\/.-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function isLikelySkill(word: string): boolean {
  const w = word.toLowerCase();
  if (STOP_WORDS.has(w)) return false;
  if (SKILL_INDICATORS.has(w)) return true;
  if (/^[a-z]+(\.[a-z]+)?$/i.test(word) && word.length >= 3) return true;
  if (word.includes("/") || word.includes(".")) return true;
  return false;
}

/** Extract candidate keywords: multi-word phrases (e.g. "React Native") and single tokens */
export function extractKeywords(jd: string, maxKeywords = 30): string[] {
  const normalized = jd.replace(/\r\n/g, "\n");
  const seen = new Set<string>();
  const keywords: string[] = [];

  // Multi-word patterns: "X Y" where both are capitalized or known
  const phraseRegex = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*(?:\s+[A-Z][a-z]*)?)\b/g;
  let m: RegExpExecArray | null;
  while ((m = phraseRegex.exec(normalized)) !== null) {
    const phrase = m[1].trim();
    const lower = phrase.toLowerCase();
    if (phrase.length > 2 && !STOP_WORDS.has(lower) && !seen.has(lower)) {
      seen.add(lower);
      keywords.push(phrase);
    }
  }

  const tokens = tokenize(normalized);
  for (const t of tokens) {
    if (keywords.length >= maxKeywords) break;
    if (seen.has(t)) continue;
    if (isLikelySkill(t)) {
      seen.add(t);
      keywords.push(t.charAt(0).toUpperCase() + t.slice(1));
    }
  }

  return keywords.slice(0, maxKeywords);
}
