import { NextRequest, NextResponse } from "next/server";

// Dynamic import so optional dependency only loads on server
async function compileLatexToPdf(latex: string): Promise<Buffer> {
  const pdflatex = (await import("node-pdflatex")).default;
  return pdflatex(latex);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const latex = typeof body?.latex === "string" ? body.latex : "";
    if (!latex.trim()) {
      return NextResponse.json(
        { error: "Missing latex body" },
        { status: 400 }
      );
    }
    const pdf = await compileLatexToPdf(latex);
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline; filename=resume.pdf",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const hint =
      message.includes("ENOENT") || message.includes("pdflatex")
        ? " Install a LaTeX distribution (e.g. MiKTeX or TeX Live), add pdflatex to your PATH, and restart the app."
        : "";
    return NextResponse.json(
      { error: "PDF compilation failed." + hint + " " + message },
      { status: 500 }
    );
  }
}
