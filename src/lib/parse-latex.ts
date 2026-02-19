/**
 * Parse LaTeX source into sections (e.g. Experience, Education) and items.
 */

export interface LatexSection {
  name: string;
  content: string;
  raw: string; // full \section{...} ... until next \section or \end{document}
}

const SECTION_REGEX =
  /\\section\{([^}]+)\}(.*?)(?=\\section\{|\\end\{document\}|$)/gs;

export function parseLatexSections(latex: string): LatexSection[] {
  const sections: LatexSection[] = [];
  let match: RegExpExecArray | null;
  SECTION_REGEX.lastIndex = 0;
  const normalized = latex.replace(/\r\n/g, "\n");

  while ((match = SECTION_REGEX.exec(normalized)) !== null) {
    const name = match[1].trim();
    const content = match[2].trim();
    sections.push({
      name,
      content,
      raw: `\\section{${name}}\n${content}`,
    });
  }

  return sections;
}

/** Extract \item ... bullets from a section's content. Returns plain text for scoring. */
const ITEM_REGEX = /\\item\s*(.*?)(?=\\item|\\end\{|$)/gs;

export function parseLatexItems(sectionContent: string): string[] {
  const items: string[] = [];
  let match: RegExpExecArray | null;
  ITEM_REGEX.lastIndex = 0;
  while ((match = ITEM_REGEX.exec(sectionContent)) !== null) {
    const text = match[1].replace(/\\\w+(\{[^}]*\})?/g, "").trim();
    if (text.length > 0) items.push(text);
  }
  return items;
}

/** Extract full \item raw content (including LaTeX) for rebuilding. */
export function parseLatexItemBlocks(sectionContent: string): string[] {
  const blocks: string[] = [];
  let match: RegExpExecArray | null;
  ITEM_REGEX.lastIndex = 0;
  while ((match = ITEM_REGEX.exec(sectionContent)) !== null) {
    blocks.push(match[1].trim());
  }
  return blocks;
}

export function extractAllBulletsFromLatex(latex: string): Map<string, string[]> {
  const sections = parseLatexSections(latex);
  const map = new Map<string, string[]>();
  for (const sec of sections) {
    const items = parseLatexItems(sec.content);
    if (items.length > 0) map.set(sec.name, items);
  }
  return map;
}
