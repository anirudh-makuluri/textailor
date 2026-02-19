import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFParse } from "pdf-parse";
import { extractBulletsFromText } from "@/lib/extract-bullets";

/** GET: extract bullet points from public/bullets.pdf */
export async function GET() {
  try {
    const publicDir = join(process.cwd(), "public");
    const pdfPath = join(publicDir, "bullets.pdf");
    const buffer = await readFile(pdfPath);
    const parser = new PDFParse({ data: buffer });
    const textResult = await parser.getText();
    await parser.destroy();
    const rawText = textResult.text ?? "";
    const bullets = extractBulletsFromText(rawText);
    return NextResponse.json({ bullets });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { error: "Failed to read or parse public/bullets.pdf: " + message },
      { status: 500 }
    );
  }
}
