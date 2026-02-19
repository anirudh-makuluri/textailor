/**
 * LLM completion: uses Gemini when LLM_PROVIDER=gemini, otherwise Ollama (local).
 * Set GEMINI_API_KEY and optionally GEMINI_MODEL when using Gemini.
 */

import { GoogleGenAI } from "@google/genai";

const LLM_PROVIDER = process.env.LLM_PROVIDER || "gemini";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const OLLAMA_URL = process.env.OLLAMA_API_URL || "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2:3b";

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!geminiClient) {
    if (!GEMINI_API_KEY) {
      throw new Error(
        "GEMINI_API_KEY is not set. Add it to .env when using LLM_PROVIDER=gemini."
      );
    }
    geminiClient = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  }
  return geminiClient;
}

export interface CompletionOptions {
  /** When set, ask for JSON output (Ollama: format schema, Gemini: responseMimeType + optional schema). */
  jsonSchema?: object;
}

/**
 * Get a completion from the configured LLM (Gemini or Ollama).
 * Returns the raw text (or JSON string when jsonSchema is used).
 */
export async function completion(
  prompt: string,
  options: CompletionOptions = {}
): Promise<string> {
  if (LLM_PROVIDER === "gemini") {
    return completionGemini(prompt, options);
  }
  return completionOllama(prompt, options);
}

async function completionGemini(
  prompt: string,
  options: CompletionOptions
): Promise<string> {
  const ai = getGeminiClient();
  const config: {
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
    responseJsonSchema?: unknown;
  } = {
    temperature: 0.3,
    maxOutputTokens: options.jsonSchema ? 32768 : 8192,
  };
  if (options.jsonSchema) {
    config.responseMimeType = "application/json";
    config.responseJsonSchema = options.jsonSchema;
  }

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config,
  });

  const text = response.text?.trim() ?? "";
  if (!text) {
    throw new Error("Empty response from Gemini");
  }
  return text;
}

/** Local Ollama completion (kept when using LLM_PROVIDER=ollama). */
async function completionOllama(
  prompt: string,
  options: CompletionOptions
): Promise<string> {
  const base = OLLAMA_URL.replace(/\/$/, "");
  const body: Record<string, unknown> = {
    model: OLLAMA_MODEL,
    prompt,
    stream: false,
  };
  if (options.jsonSchema) {
    body.format = options.jsonSchema;
  }
  const res = await fetch(`${base}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Ollama error: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { response?: string };
  const out = (data.response ?? "").trim();
  if (!out) {
    throw new Error("Empty response from Ollama");
  }
  return out;
}
