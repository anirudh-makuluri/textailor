# TexTailor

Tailor your LaTeX resume to any job description using AI. Paste a JD, click **Generate tailored resume**, and get a resume with the right bullets and summary—then generate a PDF in the browser.

**Fork → add your resume → set an API key → run.** No database or auth required.

---

## What it does

- **Load** a LaTeX resume from `public/main.tex`
- **Paste** a job description
- **Tailor** – AI (Gemini or Ollama) picks which bullets to keep and can rewrite the summary
- **Edit** the result in the built-in editor and **Generate PDF** (compiled on the server, like Overleaf)

---

## Prerequisites

- **Node.js** 20+
- **LaTeX** (for PDF): [MiKTeX](https://miktex.org) or [TeX Live](https://tug.org/texlive/). Ensure `pdflatex` is on your PATH (`pdflatex --version`).
- **LLM** (for tailoring): either  
  - **Gemini**: free API key from [Google AI Studio](https://aistudio.google.com/apikey), or  
  - **Ollama**: [install Ollama](https://ollama.com) and run e.g. `ollama pull llama3.2`

---

## Quick start (fork & run)

### 1. Clone or fork

```bash
git clone https://github.com/anirudh-makuluri/textailor.git
cd textailor
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

- **Use Gemini (recommended):**  
  `LLM_PROVIDER=gemini` and set `GEMINI_API_KEY=your-key` (get one at [Google AI Studio](https://aistudio.google.com/apikey)).
- **Use Ollama:**  
  Leave `LLM_PROVIDER` unset or set to `ollama`. Start Ollama locally; default URL is `http://localhost:11434`.

### 5. Run the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Paste a job description, click **Generate tailored resume**, then **Generate PDF** to compile and download.

---

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `LLM_PROVIDER` | `gemini` | `gemini` or `ollama` |
| `GEMINI_API_KEY` | — | **Required** when using Gemini. Get one at [Google AI Studio](https://aistudio.google.com/apikey). |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model name |
| `OLLAMA_API_URL` | `http://localhost:11434` | Ollama API base URL |
| `OLLAMA_MODEL` | `llama3.2` | Ollama model name (e.g. `llama3.2`, `llama3.2:3b`) |

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server (Turbopack) at [http://localhost:3000](http://localhost:3000) |
| `npm run build` | Production build |
| `npm run start` | Run production server |
| `npm run lint` | Run ESLint |

---

## Project layout

- `public/main.tex` – default full resume (use your own)
- `src/app/api/tailor/route.ts` – tailoring API (selection or full generation)
- `src/app/api/compile/route.ts` – LaTeX → PDF
- `src/lib/llm.ts` – Gemini / Ollama client

---

## Tech stack

- **Next.js 15** (App Router), **Tailwind CSS**, shadcn-style UI
- **LLM:** [@google/genai](https://www.npmjs.com/package/@google/genai) (Gemini) or Ollama
- **PDF:** [node-pdflatex](https://www.npmjs.com/package/node-pdflatex)
- **Editor:** CodeMirror (LaTeX)