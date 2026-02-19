import { NextRequest, NextResponse } from "next/server";
import { extractKeywords } from "@/lib/jd-keywords";
import { completion } from "@/lib/llm";
import {
  buildNumberedInventory,
  type NumberedInventory,
} from "@/lib/numbered-resume";

/** AI returns which numbered items to include (by index). */
interface ExperienceSelection {
  roleIndex: number;
  bulletNumbers: number[];
}

interface ProjectSelection {
  projectIndex: number;
  bulletNumbers: number[];
}

interface TailorSelectionPayload {
  summary?: string;
  experienceSelections?: ExperienceSelection[];
  projectSelections?: ProjectSelection[];
  skillNumbers?: number[];
}

/** For empty template: AI generates full content from JD. */
interface GeneratedExperience {
  company?: string;
  title?: string;
  dates?: string;
  bullets: string[];
}

interface GeneratedProject {
  name?: string;
  dates?: string;
  bullets: string[];
}

interface GeneratedSkillCategory {
  name: string;
  items: string[];
}

interface GenerateFromJDPayload {
  summary?: string;
  experiences?: GeneratedExperience[];
  projects?: GeneratedProject[];
  skillCategories?: GeneratedSkillCategory[];
}

/** Section names in LaTeX for replacement. */
const SECTION_NAMES_BY_KEY: Record<string, string[]> = {
  summary: ["Summary", "Professional Summary"],
  experience: ["Experience", "Professional Experience", "Work Experience"],
  skills: ["Technical Skills \\& Certifications", "Technical Skills & Certifications", "Technical Skills", "Skills"],
  projects: ["Projects", "Side Projects", "Personal Projects"],
};

export interface TailorAnalysis {
  matchScore: number;
  gaps: string[];
  changes: { section: string; action: string; bullet?: string }[];
}

function buildPrompt(inventoryText: string, jd: string): string {
  return [
    "You are a resume tailoring assistant. Your inputs are: (1) the Job Description, and (2) a numbered inventory of all skills, experience bullets, and project bullets. Your job is to produce a top-notch tailored resume by:",
    "",
    "1. Writing a new SUMMARY paragraph (2-3 sentences) that aligns the candidate with the job description. The output should have the candidate's visa status in the last sentence. Output this as \"summary\".",
    "2. For each EXPERIENCE role, choose which bullet numbers to include (use the numbers from the inventory). Max 4-5 bullets per role. Output \"experienceSelections\": [ { \"roleIndex\": 1, \"bulletNumbers\": [1, 3, 5] }, ... ].",
    "3. For each PROJECT, choose which bullet numbers to include. Max 3-4 bullets per project. Output \"projectSelections\": [ { \"projectIndex\": 1, \"bulletNumbers\": [1, 2, 4] }, ... ].",
    "4. For SKILLS, choose which skill line numbers to include (from the numbered skills list). Output \"skillNumbers\": [1, 2, 4, 6, ... ] to keep the resume focused. You may include all numbers if the JD is broad.",
    "5. Make sure you don't add way too many bullets to the experience or project sections. The candidate's resume should be concise and to the point. The resume should be 1 page long.",
    "",
    "Output ONLY a single JSON object. Use each key exactly once: summary, experienceSelections, projectSelections, skillNumbers. No duplicate keys, no markdown, no code fences.",
    "",
    "Required shape (one object only):",
    "{ \"summary\": \"...\", \"experienceSelections\": [ {\"roleIndex\": 1, \"bulletNumbers\": [1,2,3]} ], \"projectSelections\": [ {\"projectIndex\": 1, \"bulletNumbers\": [1,2]} ], \"skillNumbers\": [1,2,3,4,5,6,7,8,9] }",
    "- experienceSelections: only objects with roleIndex (number) and bulletNumbers (number[]). One entry per experience role.",
    "- projectSelections: only objects with projectIndex (number) and bulletNumbers (number[]). One entry per project.",
    "- skillNumbers: array of 1-based skill line numbers.",
    "",
    "",
    "---",
    "NUMBERED INVENTORY (use these numbers in your output):",
    inventoryText,
    "",
    "JOB DESCRIPTION:",
    jd,
  ].join("\n");
}

/**
 * Try to parse JSON from LLM response; strip markdown fences and extract first complete object if needed.
 */
function parseJsonFromResponse(raw: string): unknown {
  let s = raw.trim();
  const codeFence = /^```(?:json)?\s*\n?|\n?```\s*$/g;
  s = s.replace(codeFence, "").trim();
  const firstBrace = s.indexOf("{");
  if (firstBrace === -1) throw new Error("No JSON object in response");
  let depth = 0;
  let inString: "'" | '"' | null = null;
  let i = firstBrace;
  while (i < s.length) {
    const c = s[i];
    if (inString) {
      if (c === "\\") {
        i += 2;
        continue;
      }
      if (c === inString) inString = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      inString = c;
      i++;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        const slice = s.slice(firstBrace, i + 1);
        try {
          return JSON.parse(slice) as unknown;
        } catch {
          break;
        }
      }
    }
    i++;
  }
  return JSON.parse(s) as unknown;
}

/**
 * Sanitize LLM payload: ensure correct keys and shapes. Filter out experience-style objects from projectSelections and vice versa.
 */
/**
 * Remove duplicated "summary:" or repeated summary text that the LLM sometimes outputs.
 */
function sanitizeSummary(raw: string): string {
  let s = raw.trim();
  // If the string contains a second "summary:" or " summary: ", keep only the content before it
  const re = /\s+summary\s*:\s*['"]?/i;
  const idx = s.search(re);
  if (idx > 50) s = s.slice(0, idx).trim();
  // Remove trailing fragment like ", sp" or " sp" left from truncation
  s = s.replace(/,?\s+[a-z]{1,3}\s*$/, "").trim();
  return s;
}

function sanitizeTailorPayload(parsed: unknown): TailorSelectionPayload {
  const o = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  const rawSummary = typeof o.summary === "string" ? o.summary : undefined;
  const summary = rawSummary ? sanitizeSummary(rawSummary) : undefined;

  let experienceSelections: ExperienceSelection[] = [];
  const rawExp = o.experienceSelections;
  if (Array.isArray(rawExp)) {
    experienceSelections = rawExp
      .filter((e): e is ExperienceSelection => e != null && typeof e === "object" && "roleIndex" in e && "bulletNumbers" in e && !("projectIndex" in e))
      .map((e) => ({
        roleIndex: Number((e as ExperienceSelection).roleIndex),
        bulletNumbers: Array.isArray((e as ExperienceSelection).bulletNumbers)
          ? (e as ExperienceSelection).bulletNumbers.map(Number).filter((n) => !Number.isNaN(n))
          : [],
      }))
      .filter((e) => e.roleIndex >= 1 && e.bulletNumbers.length > 0);
  }

  let projectSelections: ProjectSelection[] = [];
  const rawProj = o.projectSelections;
  if (Array.isArray(rawProj)) {
    projectSelections = rawProj
      .filter((p): p is ProjectSelection => p != null && typeof p === "object" && "projectIndex" in p && "bulletNumbers" in p && !("roleIndex" in p))
      .map((p) => ({
        projectIndex: Number((p as ProjectSelection).projectIndex),
        bulletNumbers: Array.isArray((p as ProjectSelection).bulletNumbers)
          ? (p as ProjectSelection).bulletNumbers.map(Number).filter((n) => !Number.isNaN(n))
          : [],
      }))
      .filter((p) => p.projectIndex >= 1 && p.bulletNumbers.length > 0);
  }

  let skillNumbers: number[] = [];
  const rawSkills = o.skillNumbers;
  if (Array.isArray(rawSkills)) {
    skillNumbers = rawSkills.map(Number).filter((n) => !Number.isNaN(n) && n >= 1);
  }

  return { summary, experienceSelections, projectSelections, skillNumbers };
}

/** Escape characters that are special in LaTeX when inside plain text. */
function escapeLatexText(s: string): string {
  return s.replace(/&/g, "\\&").replace(/%/g, "\\%");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceSectionBody(
  latex: string,
  sectionNames: string[],
  body: string,
  options?: { preserveTrailingNewline?: boolean }
): string {
  let out = latex;
  for (const name of sectionNames) {
    const escaped = escapeRegExp(name);
    const re = new RegExp(
      `(\\\\section\\{${escaped}\\}\\s*)([\\s\\S]*?)(?=\\\\section\\{|\\\\end\\{document\\}|$)`,
      "im"
    );
    const match = out.match(re);
    if (!match) continue;
    const trailing = options?.preserveTrailingNewline !== false ? "\n" : "";
    out = out.replace(re, `${match[1]}${body}${trailing}`);
    break;
  }
  return out;
}

/** Rebuild Experience section from inventory using experienceSelections (roleIndex → bullet numbers). */
function buildExperienceBodyFromSelections(
  inventory: NumberedInventory,
  experienceSelections: ExperienceSelection[]
): string {
  const parts: string[] = ["\\resumeSubHeadingListStart", ""];
  for (const sel of experienceSelections) {
    const exp = inventory.experiences.find((e) => e.roleIndex === sel.roleIndex);
    if (!exp || !sel.bulletNumbers?.length) continue;
    const keepSet = new Set(sel.bulletNumbers);
    const bullets = exp.bullets.filter((b) => keepSet.has(b.number));
    if (bullets.length === 0) continue;
    // \resumeProjectHeading[2] expects: #1 = title, #2 = dates
    parts.push("  \\resumeProjectHeading");
    parts.push(`    {${exp.rawHeading}}${exp.dates ? `{${exp.dates}}` : "{}"}`);
    parts.push("  \\resumeItemListStart");
    for (const b of bullets) {
      parts.push(`    \\resumeItem{${b.raw}}`);
    }
    parts.push("  \\resumeItemListEnd");
    parts.push("");
  }
  parts.push("\\resumeSubHeadingListEnd");
  return parts.join("\n");
}

/** Rebuild Projects section from inventory using projectSelections. */
function buildProjectsBodyFromSelections(
  inventory: NumberedInventory,
  projectSelections: ProjectSelection[]
): string {
  const parts: string[] = ["\\resumeSubHeadingListStart", ""];
  for (const sel of projectSelections) {
    const proj = inventory.projects.find((p) => p.projectIndex === sel.projectIndex);
    if (!proj || !sel.bulletNumbers?.length) continue;
    const keepSet = new Set(sel.bulletNumbers);
    const bullets = proj.bullets.filter((b) => keepSet.has(b.number));
    if (bullets.length === 0) continue;
    // \resumeProjectHeading[2] expects: #1 = title (e.g. \href{...}{\textbf{...}}), #2 = dates
    parts.push("  \\resumeProjectHeading");
    parts.push(`    {${proj.rawHeading}}${proj.dates ? `{${proj.dates}}` : "{}"}`);
    parts.push("  \\resumeItemListStart");
    for (const b of bullets) {
      parts.push(`    \\resumeItem{${b.raw}}`);
    }
    parts.push("  \\resumeItemListEnd");
    parts.push("");
  }
  parts.push("\\resumeSubHeadingListEnd");
  return parts.join("\n");
}

/** Rebuild Skills section from inventory using skillNumbers. */
function buildSkillsBodyFromSelections(
  inventory: NumberedInventory,
  skillNumbers: number[]
): string {
  if (!skillNumbers.length) {
    const all = inventory.skills.map((s) => s.raw);
    return buildSkillsItemize(all);
  }
  const keepSet = new Set(skillNumbers);
  const kept = inventory.skills.filter((s) => keepSet.has(s.number)).map((s) => s.raw);
  return buildSkillsItemize(kept);
}

function buildSkillsItemize(itemRaws: string[]): string {
  if (itemRaws.length === 0) return "";
  const items = itemRaws.map((r) => `  \\item ${r}`).join("\n");
  return [
    "\\begin{itemize}[leftmargin=0.15in,label={},itemsep=0.1ex,parsep=0pt,topsep=0pt]",
    "  \\small{",
    items,
    "  }",
    "\\end{itemize}",
  ].join("\n");
}

/** Build Experience section body from AI-generated content (empty-template mode). */
function buildExperienceBodyFromGenerated(experiences: GeneratedExperience[]): string {
  const parts: string[] = ["\\resumeSubHeadingListStart", ""];
  for (const exp of experiences) {
    if (!exp.bullets?.length) continue;
    const title = [exp.company, exp.title].filter(Boolean).join(" — ");
    const rawHeading = title ? `\\textbf{${escapeLatexText(title)}}` : "\\textbf{Role}";
    const dates = exp.dates?.trim() ?? "";
    parts.push("  \\resumeProjectHeading");
    parts.push(`    {${rawHeading}}${dates ? `{${escapeLatexText(dates)}}` : "{}"}`);
    parts.push("  \\resumeItemListStart");
    for (const b of exp.bullets) {
      parts.push(`    \\resumeItem{${escapeLatexText(b)}}`);
    }
    parts.push("  \\resumeItemListEnd");
    parts.push("");
  }
  parts.push("\\resumeSubHeadingListEnd");
  return parts.join("\n");
}

/** Build Projects section body from AI-generated content. */
function buildProjectsBodyFromGenerated(projects: GeneratedProject[]): string {
  const parts: string[] = ["\\resumeSubHeadingListStart", ""];
  for (const proj of projects) {
    if (!proj.bullets?.length) continue;
    const name = proj.name?.trim() ?? "Project";
    const rawHeading = `\\textbf{${escapeLatexText(name)}}`;
    const dates = proj.dates?.trim() ?? "";
    parts.push("  \\resumeProjectHeading");
    parts.push(`    {${rawHeading}}${dates ? `{${escapeLatexText(dates)}}` : "{}"}`);
    parts.push("  \\resumeItemListStart");
    for (const b of proj.bullets) {
      parts.push(`    \\resumeItem{${escapeLatexText(b)}}`);
    }
    parts.push("  \\resumeItemListEnd");
    parts.push("");
  }
  parts.push("\\resumeSubHeadingListEnd");
  return parts.join("\n");
}

/** Build Skills section body from AI-generated skill categories. */
function buildSkillsBodyFromGenerated(categories: GeneratedSkillCategory[]): string {
  if (!categories.length) return "";
  const itemRaws = categories.flatMap((cat) => {
    const name = cat.name?.trim();
    const items = cat.items ?? [];
    if (!name || !items.length) return [];
    const itemList = items.map((i) => escapeLatexText(String(i).trim())).join(", ");
    return [`\\textbf{${escapeLatexText(name)}}: ${itemList}`];
  });
  return buildSkillsItemize(itemRaws);
}

function applyGeneratedToLatex(latex: string, payload: GenerateFromJDPayload): string {
  let out = latex;
  if (payload.summary?.trim()) {
    const summaryBody = `\\small\n${escapeLatexText(payload.summary.trim())}\n\\normalsize`;
    out = replaceSectionBody(out, SECTION_NAMES_BY_KEY.summary, summaryBody);
  }
  if (payload.experiences?.length) {
    const body = buildExperienceBodyFromGenerated(payload.experiences);
    if (body.trim()) out = replaceSectionBody(out, SECTION_NAMES_BY_KEY.experience, body);
  }
  if (payload.skillCategories?.length) {
    const body = buildSkillsBodyFromGenerated(payload.skillCategories);
    if (body.trim()) out = replaceSectionBody(out, SECTION_NAMES_BY_KEY.skills, body);
  }
  if (payload.projects?.length) {
    const body = buildProjectsBodyFromGenerated(payload.projects);
    if (body.trim()) out = replaceSectionBody(out, SECTION_NAMES_BY_KEY.projects, body);
  }
  return out;
}

/** Section key for line-by-line tracking */
type SectionKey = "experience" | "projects" | "skills" | "other";

function getSectionKeyFromLine(line: string): SectionKey | null {
  const m = line.match(/\\section\{([^}]+)\}/);
  if (!m) return null;
  const name = m[1].trim().toLowerCase().replace(/\\&/g, "&");
  if (SECTION_NAMES_BY_KEY.experience.some((n) => n.toLowerCase().replace(/\\&/g, "&") === name)) return "experience";
  if (SECTION_NAMES_BY_KEY.projects.some((n) => n.toLowerCase().replace(/\\&/g, "&") === name)) return "projects";
  if (SECTION_NAMES_BY_KEY.skills.some((n) => n.toLowerCase().replace(/\\&/g, "&") === name)) return "skills";
  return "other";
}

/** Comment out a line by adding % before the first \resumeItem or \item (preserves leading whitespace). */
function commentLine(line: string): string {
  const resumeItem = /^(\s*)(\\resumeItem\b)/;
  const item = /^(\s*)(\\item\b)/;
  if (resumeItem.test(line)) return line.replace(resumeItem, "$1%$2");
  if (item.test(line)) return line.replace(item, "$1%$2");
  return line;
}

/**
 * Apply selections by commenting out unselected \resumeItem and \item lines.
 * Summary is left unchanged (handle separately later).
 */
function applySelectionsToLatex(
  latex: string,
  inventory: NumberedInventory,
  payload: TailorSelectionPayload
): string {
  const experienceSelections: ExperienceSelection[] =
    payload.experienceSelections && payload.experienceSelections.length > 0
      ? payload.experienceSelections
      : inventory.experiences.map((exp) => ({
          roleIndex: exp.roleIndex,
          bulletNumbers: exp.bullets.map((b) => b.number),
        }));
  const projectSelections: ProjectSelection[] =
    payload.projectSelections && payload.projectSelections.length > 0
      ? payload.projectSelections
      : inventory.projects.map((proj) => ({
          projectIndex: proj.projectIndex,
          bulletNumbers: proj.bullets.map((b) => b.number),
        }));
  const skillNumbers = payload.skillNumbers?.length
    ? payload.skillNumbers
    : inventory.skills.map((s) => s.number);

  const expSelected = new Set<string>();
  for (const sel of experienceSelections) {
    for (const n of sel.bulletNumbers) {
      expSelected.add(`${sel.roleIndex},${n}`);
    }
  }
  const projSelected = new Set<string>();
  for (const sel of projectSelections) {
    for (const n of sel.bulletNumbers) {
      projSelected.add(`${sel.projectIndex},${n}`);
    }
  }
  const skillSelected = new Set(skillNumbers);

  let currentSection: SectionKey = "other";
  let experienceRoleIndex = 0;
  let experienceBulletIndex = 0;
  let projectIndex = 0;
  let projectBulletIndex = 0;
  let skillIndex = 0;

  const lines = latex.split("\n");
  const out: string[] = [];

  for (const line of lines) {
    const sectionFromLine = getSectionKeyFromLine(line);
    if (sectionFromLine !== null) {
      currentSection = sectionFromLine;
      if (sectionFromLine === "experience") experienceRoleIndex = 0;
      experienceBulletIndex = 0;
      if (sectionFromLine === "projects") projectIndex = 0;
      projectBulletIndex = 0;
      if (sectionFromLine === "skills") skillIndex = 0;
    }

    if (line.includes("\\resumeProjectHeading")) {
      if (currentSection === "experience") {
        experienceRoleIndex += 1;
        experienceBulletIndex = 0;
      }
      if (currentSection === "projects") {
        projectIndex += 1;
        projectBulletIndex = 0;
      }
    }

    if (line.includes("\\resumeItem{") && currentSection === "experience") {
      experienceBulletIndex++;
      const key = `${experienceRoleIndex},${experienceBulletIndex}`;
      if (!expSelected.has(key)) {
        out.push(commentLine(line));
      } else {
        out.push(line);
      }
      continue;
    }

    if (line.includes("\\resumeItem{") && currentSection === "projects") {
      projectBulletIndex++;
      const key = `${projectIndex},${projectBulletIndex}`;
      if (!projSelected.has(key)) {
        out.push(commentLine(line));
      } else {
        out.push(line);
      }
      continue;
    }

    if (currentSection === "skills" && /^\s*\\item\b/.test(line)) {
      skillIndex++;
      if (!skillSelected.has(skillIndex)) {
        out.push(commentLine(line));
      } else {
        out.push(line);
      }
      continue;
    }

    out.push(line);
  }

  return out.join("\n");
}

function computeAnalysis(latex: string, jd: string): TailorAnalysis {
  const keywords = extractKeywords(jd);
  const lowerLatex = latex.toLowerCase();
  const covered: string[] = [];
  const gaps: string[] = [];

  for (const kw of keywords) {
    if (lowerLatex.includes(kw.toLowerCase())) {
      covered.push(kw);
    } else {
      gaps.push(kw);
    }
  }

  const coverage = keywords.length
    ? Math.round((covered.length / keywords.length) * 100)
    : 100;

  const changes: TailorAnalysis["changes"] = [];
  if (covered.length > 0) {
    changes.push({
      section: "Experience",
      action: "Updated bullets and content based on JD keywords.",
    });
  }

  return {
    matchScore: Math.max(0, Math.min(100, coverage)),
    gaps,
    changes,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { latex, jd } = body as {
      latex?: string;
      jd?: string;
    };

    if (!latex || typeof latex !== "string" || !jd || typeof jd !== "string") {
      return NextResponse.json(
        { error: "Missing or invalid latex or jd" },
        { status: 400 }
      );
    }

    const inventory = buildNumberedInventory(latex);
    const prompt = buildPrompt(inventory.inventoryText, jd);
    const schema = {
      type: "object",
      properties: {
        summary: { type: "string" },
        experienceSelections: {
          type: "array",
          items: {
            type: "object",
            properties: {
              roleIndex: { type: "number" },
              bulletNumbers: {
                type: "array",
                items: { type: "number" },
              },
            },
            required: ["roleIndex", "bulletNumbers"],
          },
        },
        projectSelections: {
          type: "array",
          items: {
            type: "object",
            properties: {
              projectIndex: { type: "number" },
              bulletNumbers: {
                type: "array",
                items: { type: "number" },
              },
            },
            required: ["projectIndex", "bulletNumbers"],
          },
        },
        skillNumbers: {
          type: "array",
          items: { type: "number" },
        },
      },
    };
    let responseText: string;
    try {
      responseText = await completion(prompt, { jsonSchema: schema });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return NextResponse.json(
        { error: message },
        { status: 502 }
      );
    }
    let payload: TailorSelectionPayload;
    try {
      const parsed = parseJsonFromResponse(responseText);
      payload = sanitizeTailorPayload(parsed);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return NextResponse.json(
        { error: "Failed to parse JSON from LLM: " + message },
        { status: 502 }
      );
    }

    const tailoredLatex = applySelectionsToLatex(latex, inventory, payload);
    const analysis = computeAnalysis(tailoredLatex, jd);

    return NextResponse.json({
      tailoredLatex,
      analysis,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Tailor request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
