/**
 * Frontend-only tailoring: score bullets by JD keyword match, select top N, optional rewrites.
 * No backend or AI; uses keyword overlap and simple heuristics.
 */

import { extractKeywords } from "./jd-keywords";
import {
  parseLatexSections,
  parseLatexItems,
  parseLatexItemBlocks,
  type LatexSection,
} from "./parse-latex";

export interface TailorAnalysis {
  matchScore: number;
  gaps: string[];
  changes: { section: string; action: string; bullet?: string }[];
  selectedBySection?: Map<string, number[]>; // section -> indices (frontend only)
}

function scoreBullet(bullet: string, keywords: string[]): number {
  const lower = bullet.toLowerCase();
  let score = 0;
  for (const kw of keywords) {
    if (lower.includes(kw.toLowerCase())) score += 1;
  }
  return score;
}

function selectTopBullets(
  items: string[],
  keywords: string[],
  maxItems: number
): number[] {
  const scored = items.map((item, i) => ({
    i,
    score: scoreBullet(item, keywords),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxItems).map((x) => x.i).sort((a, b) => a - b);
}

function suggestGaps(keywords: string[], selectedBullets: string[]): string[] {
  const covered = new Set<string>();
  for (const b of selectedBullets) {
    const lower = b.toLowerCase();
    for (const kw of keywords) {
          if (lower.includes(kw.toLowerCase())) covered.add(kw.toLowerCase());
    }
  }
  return keywords.filter((kw) => !covered.has(kw.toLowerCase()));
}

/** Simple rewrite: try to add a missing keyword into a bullet (front of sentence or before period) */
function rewriteBullet(bullet: string, keyword: string): string {
  const lower = bullet.toLowerCase();
  if (lower.includes(keyword.toLowerCase())) return bullet;
  if (bullet.endsWith(".")) {
    return bullet.slice(0, -1) + ", including " + keyword + ".";
  }
  return bullet + " (e.g. " + keyword + ").";
}

export function tailorResume(
  latex: string,
  refBullets: string[],
  jd: string,
  options?: { maxBulletsPerSection?: number }
): { tailoredLatex: string; analysis: TailorAnalysis } {
  const maxPerSection = options?.maxBulletsPerSection ?? 6;
  const keywords = extractKeywords(jd);
  const sections = parseLatexSections(latex);
  const analysis: TailorAnalysis = {
    matchScore: 0,
    gaps: [],
    changes: [],
    selectedBySection: new Map<string, number[]>(),
  };

  const newSections: string[] = [];

  for (const sec of sections) {
    const items = parseLatexItems(sec.content);
    const blocks = parseLatexItemBlocks(sec.content);
    if (items.length === 0 || blocks.length === 0) {
      newSections.push(sec.raw);
      continue;
    }

    const selectedIndices = selectTopBullets(items, keywords, maxPerSection);
    analysis.selectedBySection!.set(sec.name, selectedIndices);

    const selectedBullets = selectedIndices.map((i) => items[i]);
    const gaps = suggestGaps(keywords, selectedBullets);
    if (gaps.length > 0 && selectedBullets.length > 0) {
      const existing = new Set(analysis.gaps.map((g) => g.toLowerCase()));
      for (const g of gaps.slice(0, 5)) {
        if (!existing.has(g.toLowerCase())) {
          existing.add(g.toLowerCase());
          analysis.gaps.push(g);
        }
      }
      analysis.changes.push({
        section: sec.name,
        action: "Rewrote bullet to include keyword: " + gaps[0],
        bullet: selectedBullets[selectedBullets.length - 1],
      });
    }

    const newBlocks = selectedIndices.map((i) => blocks[i] ?? items[i]);
    if (gaps.length > 0 && newBlocks.length > 0) {
      const rewritten = rewriteBullet(
        items[selectedIndices[selectedIndices.length - 1]!] ?? "",
        gaps[0]
      );
      newBlocks[newBlocks.length - 1] = rewritten;
    }

    const newContent = rebuildSectionContent(sec.content, newBlocks);
    newSections.push(`\\section{${sec.name}}\n${newContent}`);
  }

  const allSelected: string[] = [];
  analysis.selectedBySection!.forEach((indices) => {
    for (const i of indices) allSelected.push("");
  });
  let idx = 0;
  analysis.selectedBySection!.forEach((indices, sectionName) => {
    const sec = sections.find((s) => s.name === sectionName);
    if (!sec) return;
    const items = parseLatexItems(sec.content);
    for (const i of indices) {
      allSelected[idx++] = items[i] || "";
    }
  });
  const totalBullets = [...analysis.selectedBySection!.values()].reduce(
    (a, arr) => a + arr.length,
    0
  );
  const gapCount = analysis.gaps.length;
  analysis.matchScore = Math.round(
    Math.min(100, 100 - gapCount * 8 + totalBullets * 2)
  );
  analysis.matchScore = Math.max(0, Math.min(100, analysis.matchScore));

  const tailoredLatex = rebuildFullDocument(latex, sections, newSections);
  return { tailoredLatex, analysis };
}

function rebuildSectionContent(
  originalContent: string,
  newItemBlocks: string[]
): string {
  let result = "";
  const envMatch = originalContent.match(/(\s*\\begin\{[^}]+\})/);
  if (envMatch) result += envMatch[1] + "\n";
  for (const block of newItemBlocks) {
    result += "\\item " + block + "\n";
  }
  const endMatch = originalContent.match(/(\\end\{[^}]+\}\s*)$/);
  if (endMatch) result += endMatch[1];
  else result += "\\end{itemize}";
  return result;
}

function rebuildFullDocument(
  originalLatex: string,
  _sections: LatexSection[],
  newSections: string[]
): string {
  const preambleMatch = originalLatex.match(
    /^([\s\S]*?)(?=\\begin\{document\})/
  );
  const preamble = preambleMatch ? preambleMatch[1] : "";
  let body = "";
  for (const sec of newSections) {
    body += sec + "\n\n";
  }
  return preamble + "\\begin{document}\n" + body + "\\end{document}";
}
