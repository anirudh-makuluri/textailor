import { NextRequest, NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";
import { extractBulletsFromText } from "@/lib/extract-bullets";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file || !file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json(
        { error: "Missing or invalid PDF file" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parser = new PDFParse({ data: buffer });
    const textResult = await parser.getText();
    await parser.destroy();

    const rawText = textResult.text ?? "";
    const bullets = extractBulletsFromText(rawText);

    return NextResponse.json({
      rawText: rawText.slice(0, 30000),
      bullets,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { error: "PDF extraction failed: " + message },
      { status: 500 }
    );
  }
}
