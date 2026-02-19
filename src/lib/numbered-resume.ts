/**
 * Parse LaTeX resume into a numbered inventory (skills, experiences, projects)
 * so the AI can reference items by number and we can rebuild the tailored tex.
 */

import { parseLatexSections, parseLatexItemBlocks } from "./parse-latex";

const SECTION_SUMMARY = ["Summary", "Professional Summary"];
const SECTION_SKILLS = ["Technical Skills \\& Certifications", "Technical Skills & Certifications", "Technical Skills", "Skills"];
const SECTION_EXPERIENCE = ["Professional Experience", "Experience", "Work Experience"];
const SECTION_PROJECTS = ["Projects", "Side Projects", "Personal Projects"];

function findSection(latex: string, sectionNames: string[]): { name: string; content: string } | null {
  for (const name of sectionNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(
      `\\\\section\\{(${escaped})\}\\s*([\\s\\S]*?)(?=\\\\section\\{|\\\\end\\{document\\}|$)`,
      "i"
    );
    const m = latex.match(re);
    if (m) return { name: m[1]!.trim(), content: m[2]!.trim() };
  }
  return null;
}

/** Extract blocks of \resumeItem{...} (preserving LaTeX). Handles nested braces. */
function extractResumeItemBlocks(content: string): string[] {
  const blocks: string[] = [];
  const re = /\\resumeItem\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(content)) !== null) {
    const start = match.index + match[0].length;
    let depth = 1;
    let i = start;
    while (i < content.length && depth > 0) {
      const c = content[i];
      if (c === "\\" && content[i + 1] === "}") {
        i += 2;
        continue;
      }
      if (c === "\\" && content[i + 1] === "{") {
        i += 2;
        continue;
      }
      if (c === "{") depth++;
      else if (c === "}") depth--;
      i++;
    }
    if (depth === 0) {
      blocks.push(content.slice(start, i - 1).trim());
    }
  }
  return blocks;
}

/** Find the end index of the first {...} after start (matching braces). */
function findBracedContent(s: string, start: number): { content: string; endIndex: number } | null {
  const open = s.indexOf("{", start);
  if (open === -1) return null;
  let depth = 1;
  let i = open + 1;
  while (i < s.length && depth > 0) {
    if (s[i] === "\\" && (s[i + 1] === "{" || s[i + 1] === "}")) {
      i += 2;
      continue;
    }
    if (s[i] === "{") depth++;
    else if (s[i] === "}") depth--;
    i++;
  }
  if (depth !== 0) return null;
  return { content: s.slice(open + 1, i - 1), endIndex: i };
}

/** Split content by \resumeProjectHeading; return array of { heading, rawHeading, dates, content }. */
function splitByProjectHeading(content: string): { heading: string; rawHeading: string; dates?: string; content: string }[] {
  const parts: { heading: string; rawHeading: string; dates?: string; content: string }[] = [];
  const re = /\\resumeProjectHeading\s*(?:\r?\n\s*)?/g;
  let match: RegExpExecArray | null;
  const starts: number[] = [];
  while ((match = re.exec(content)) !== null) {
    starts.push(match.index);
  }
  for (let i = 0; i < starts.length; i++) {
    const pos = starts[i]!;
    const afterMacro = pos + (content.slice(pos).match(/\\resumeProjectHeading\s*(?:\r?\n\s*)?/)?.[0]?.length ?? 0);
    const first = findBracedContent(content, afterMacro);
    const second = first ? findBracedContent(content, first.endIndex) : null;
    const headingRaw = first?.content ?? "";
    const datesRaw = second?.content?.trim();
    const heading = headingRaw
      .replace(/\\textbf\{([^}]*)\}/g, "$1")
      .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
    const itemListStart = content.indexOf("\\resumeItemListStart", second?.endIndex ?? first?.endIndex ?? afterMacro);
    const itemListEnd = content.indexOf("\\resumeItemListEnd", itemListStart);
    const blockContent = itemListStart >= 0 && itemListEnd >= 0
      ? content.slice(itemListStart, itemListEnd + "\\resumeItemListEnd".length)
      : "";
    parts.push({
      heading,
      rawHeading: headingRaw.trim(),
      dates: datesRaw && datesRaw.length > 0 ? datesRaw : undefined,
      content: blockContent,
    });
  }
  return parts;
}

export interface NumberedSkill {
  number: number;
  raw: string; // full \item line including \textbf{Category}: ...
  plainText: string;
}

export interface NumberedExperience {
  roleIndex: number;
  heading: string;
  rawHeading: string; // original LaTeX for first arg of \resumeProjectHeading
  dates?: string;
  bullets: { number: number; raw: string; plainText: string }[];
}

export interface NumberedProject {
  projectIndex: number;
  heading: string;
  rawHeading: string; // original LaTeX for first arg of \resumeProjectHeading
  dates?: string; // second arg of \resumeProjectHeading (e.g. "July 2025 -- February 2026")
  bullets: { number: number; raw: string; plainText: string }[];
}

export interface NumberedInventory {
  summarySection: { name: string; content: string } | null;
  skills: NumberedSkill[];
  experiences: NumberedExperience[];
  projects: NumberedProject[];
  /** Human-readable numbered listing for the prompt */
  inventoryText: string;
}

function stripLatexForPlain(s: string): string {
  return s
    .replace(/\\textbf\{([^}]*)\}/g, "$1")
    .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, "$1")
    .replace(/\\emph\{([^}]*)\}/g, "$1")
    .replace(/\\%/g, "%")
    .replace(/\$[^$]+\$/g, "")
    .replace(/\\[a-zA-Z]+\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildNumberedInventory(latex: string): NumberedInventory {
  const normalized = latex.replace(/\r\n/g, "\n");
  const summarySection = findSection(normalized, SECTION_SUMMARY);
  const skillsSection = findSection(normalized, SECTION_SKILLS);
  const experienceSection = findSection(normalized, SECTION_EXPERIENCE);
  const projectsSection = findSection(normalized, SECTION_PROJECTS);

  const skills: NumberedSkill[] = [];
  if (skillsSection?.content) {
    const itemBlocks = parseLatexItemBlocks(skillsSection.content);
    itemBlocks.forEach((raw, i) => {
      skills.push({
        number: i + 1,
        raw,
        plainText: stripLatexForPlain(raw).slice(0, 300),
      });
    });
  }

  const experiences: NumberedExperience[] = [];
  if (experienceSection?.content) {
    const roleBlocks = splitByProjectHeading(experienceSection.content);
    roleBlocks.forEach((block, roleIndex) => {
      const itemBlocks = extractResumeItemBlocks(block.content);
      experiences.push({
        roleIndex: roleIndex + 1,
        heading: block.heading,
        rawHeading: block.rawHeading,
        dates: block.dates,
        bullets: itemBlocks.map((raw, i) => ({
          number: i + 1,
          raw,
          plainText: stripLatexForPlain(raw).slice(0, 400),
        })),
      });
    });
  }

  const projects: NumberedProject[] = [];
  if (projectsSection?.content) {
    const projectBlocks = splitByProjectHeading(projectsSection.content);
    projectBlocks.forEach((block, projectIndex) => {
      const itemBlocks = extractResumeItemBlocks(block.content);
      projects.push({
        projectIndex: projectIndex + 1,
        heading: block.heading,
        rawHeading: block.rawHeading,
        dates: block.dates,
        bullets: itemBlocks.map((raw, i) => ({
          number: i + 1,
          raw,
          plainText: stripLatexForPlain(raw).slice(0, 400),
        })),
      });
    });
  }

  const lines: string[] = [];
  lines.push("=== NUMBERED SKILLS ===");
  skills.forEach((s) => {
    lines.push(`${s.number}. ${s.plainText}`);
  });
  lines.push("");
  lines.push("=== NUMBERED EXPERIENCE (role → bullets) ===");
  experiences.forEach((exp) => {
    lines.push(`Experience ${exp.roleIndex}: ${exp.heading}${exp.dates ? ` (${exp.dates})` : ""}`);
    exp.bullets.forEach((b) => {
      lines.push(`  ${b.number}. ${b.plainText}`);
    });
  });
  lines.push("");
  lines.push("=== NUMBERED PROJECTS ===");
  projects.forEach((proj) => {
    lines.push(`Project ${proj.projectIndex}: ${proj.heading}`);
    proj.bullets.forEach((b) => {
      lines.push(`  ${b.number}. ${b.plainText}`);
    });
  });

  return {
    summarySection,
    skills,
    experiences,
    projects,
    inventoryText: lines.join("\n"),
  };
}
