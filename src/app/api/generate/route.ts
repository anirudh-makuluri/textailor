import { NextRequest, NextResponse } from "next/server";
import { completion } from "@/lib/llm";

function buildGeneratePrompt(bullets: string[], jd: string): string {
  const bulletBlock =
    bullets.length > 0
      ? bullets.map((b, i) => `${i + 1}. ${b}`).join("\n")
      : "(No bullets provided)";

  return [
    "You are a resume writer. Your task is to produce a single, complete LaTeX resume document.",
    "Output ONLY valid LaTeX source code: no markdown, no code fences, no explanation before or after.",
    "",
    "Requirements:",
    "- Use \\documentclass{article} with reasonable packages (e.g. geometry, enumitem, fontenc, etc.).",
    "- Use US letter paper: \\usepackage[letterpaper, margin=0.75in]{geometry} (or equivalent) for a compact 1-page layout.",
    "- Include \\begin{document} and \\end{document}.",
    "- MAXIMUM 1 PAGE: the compiled resume must fit on one page. Be concise; use 2-4 bullets per role and per project; keep summary to 2-3 lines.",
    "",
    "Structure (strict):",
    "- Summary: ONE short paragraph only (2-3 lines). Do not repeat or append to anything; write a single replacement summary.",
    "- Experience section: For EACH job/role, output a clear heading line (e.g. \\textbf{Company Name} \\hfill Dates, with job title). Then under that role, put ONLY the bullet points that belong to that role in \\begin{itemize} \\item ... \\end{itemize}. Do not mix bullets from different roles.",
    "- Projects section: For EACH project, output the project name (e.g. \\textbf{Project Name}), then under it ONLY the bullet points that belong to that project in \\begin{itemize} \\item ... \\end{itemize}. Do not mix bullets from different projects.",
    "- Education/Skills: Include only if evident from the candidate bullets; keep brief.",
    "",
    "Tailor content to the job description; emphasize relevant skills and achievements. Escape special LaTeX characters (e.g. & → \\&, % → \\%).",
    "",
    "Candidate bullet points (from their resume):",
    bulletBlock.slice(0, 15000),
    "",
    "Job description:",
    jd.slice(0, 5000),
  ].join("\n");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { bullets = [], jd = "" } = body as {
      bullets?: string[];
      jd?: string;
    };

    const bulletList = Array.isArray(bullets) ? bullets.filter((b) => typeof b === "string") : [];
    if (bulletList.length === 0) {
      return NextResponse.json(
        { error: "At least one bullet point is required" },
        { status: 400 }
      );
    }
    if (!jd || typeof jd !== "string" || jd.trim().length === 0) {
      return NextResponse.json(
        { error: "Job description is required" },
        { status: 400 }
      );
    }

    const prompt = buildGeneratePrompt(bulletList, jd.trim());
    let latex: string;
    try {
      latex = (await completion(prompt)).trim();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return NextResponse.json(
        { error: message },
        { status: 502 }
      );
    }

    if (!latex) {
      return NextResponse.json(
        { error: "Empty response from LLM" },
        { status: 502 }
      );
    }

    if (latex.startsWith("```")) {
      latex = latex.replace(/^```(?:latex|tex)?\s*\n?/, "").replace(/\n?```\s*$/, "");
    }
    if (!latex.includes("\\begin{document}")) {
      return NextResponse.json(
        { error: "Generated content is not a valid LaTeX document" },
        { status: 502 }
      );
    }

    return NextResponse.json({ tailoredLatex: latex });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Generate request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
