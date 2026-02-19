"use client";

import { useState, useCallback, useEffect } from "react";
import { Header } from "@/components/Header";
import { JDInput } from "@/components/JDInput";
import { ResultsPanel } from "@/components/ResultsPanel";
import { LatexEditor } from "@/components/LatexEditor";
import { Button } from "@/components/ui/button";
import type { TailorAnalysis } from "@/lib/tailor";
import { Loader2, Download, FileDown } from "lucide-react";

const PUBLIC_TEX_PATHS = ["/main.tex"];

export default function Home() {
	const [masterLatex, setMasterLatex] = useState("");

	const [jd, setJd] = useState("");
	const [tailoredLatex, setTailoredLatex] = useState<string | null>(null);
	const [analysis, setAnalysis] = useState<TailorAnalysis | null>(null);
	const [isTailoring, setIsTailoring] = useState(false);
	const [isCompiling, setIsCompiling] = useState(false);
	const [pdfUrl, setPdfUrl] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		async function loadFromPublic() {
			let tex = "";
			for (const path of PUBLIC_TEX_PATHS) {
				try {
					const r = await fetch(path);
					if (r.ok) {
						tex = await r.text();
						if (tex.trim()) break;
					}
				} catch { }
			}
			if (tex.trim()) setMasterLatex(tex.trim());
			else setError("No resume found. Add main.tex to the public folder.");
		}
		loadFromPublic();
	}, []);


	const handleTailor = useCallback(async () => {
		if (!jd.trim() || !masterLatex.trim()) {
			setError("Paste a job description and resume to tailor for.");
			return;
		}
		setError(null);
		setIsTailoring(true);

		try {
			const res = await fetch("/api/tailor", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ jd: jd.trim(), latex: masterLatex }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Tailor failed");
			setTailoredLatex(data.tailoredLatex);
			setAnalysis(data.analysis);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Request failed.");
		} finally {
			setIsTailoring(false);
		}
	}, [jd, masterLatex]);


	const generatePdf = useCallback(async () => {
		if (!tailoredLatex || !tailoredLatex.trim()) {
			setError("No LaTeX to compile. Run Tailor first.");
			return;
		}
		setError(null);
		setIsCompiling(true);
		if (pdfUrl && pdfUrl.startsWith("blob:")) URL.revokeObjectURL(pdfUrl);
		setPdfUrl(null);
		try {
			const res = await fetch("/api/compile", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ latex: tailoredLatex }),
			});
			if (!res.ok) {
				const data = await res.json().catch(() => ({}));
				throw new Error(data.error || "PDF compilation failed");
			}
			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			setPdfUrl(url);
		} catch (e) {
			setError(e instanceof Error ? e.message : "PDF failed.");
		} finally {
			setIsCompiling(false);
		}
	}, [tailoredLatex, pdfUrl]);

	const downloadTex = useCallback((content: string, filename: string) => {
		const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = filename;
		a.click();
		URL.revokeObjectURL(url);
	}, []);

	const downloadPdf = useCallback(() => {
		if (!pdfUrl) return;
		const a = document.createElement("a");
		a.href = pdfUrl;
		a.download = "resume.pdf";
		a.click();
	}, [pdfUrl]);

	return (
		<div className="min-h-screen flex flex-col">
			<Header />
			<main className="flex-1 container max-w-6xl mx-auto px-4 py-8 space-y-8">
				<section>
					<h2 className="text-lg font-semibold mb-3">
						1. Resume & bullets (from public folder)
					</h2>
					{!masterLatex.trim() ? (
						<p className="text-sm text-[var(--muted-foreground)] flex items-center gap-2">
							<Loader2 className="h-4 w-4 animate-spin" />
							Loading resume and bullets…
						</p>
					) : (
						<>
							<p className="text-sm text-[var(--muted-foreground)] mb-2">
								Resume: <strong>public/main.tex</strong>. 
							</p>
							{masterLatex && (
								<p className="text-sm text-[var(--muted-foreground)] mb-1">
									Resume loaded.
								</p>
							)}
						</>
					)}
				</section>

				<section>
					<h2 className="text-lg font-semibold mb-3">2. Job description</h2>
					<JDInput value={jd} onChange={setJd} />
				</section>

				<section>
					<Button
						size="lg"
						onClick={handleTailor}
						disabled={isTailoring || !masterLatex.trim() || !jd.trim()}
						className="min-w-[200px]"
					>
						{isTailoring ? (
							<>
								<Loader2 className="h-4 w-4 animate-spin" />
								Generating…
							</>
						) : "Generate tailored resume"}
					</Button>
					{error && <p className="mt-2 text-sm text-red-400">{error}</p>}
				</section>

				{analysis && (
					<section>
						<h2 className="text-lg font-semibold mb-3">Results</h2>
						<ResultsPanel analysis={analysis} />
					</section>
				)}

				{tailoredLatex != null && (
					<section className="space-y-4">
						<h2 className="text-lg font-semibold">Tailored resume</h2>
						<p className="text-sm text-[var(--muted-foreground)]">
							Edit the LaTeX below if needed, then generate PDF to preview side-by-side. When it looks good, download the .tex or PDF.
						</p>
						<div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
							<div>
								<p className="text-xs text-[var(--muted-foreground)] mb-1">
									LaTeX source
								</p>
								<LatexEditor
									value={tailoredLatex}
									onChange={setTailoredLatex}
									minHeight="360px"
								/>
								<div className="flex flex-wrap gap-2 mt-2">
									<Button
										variant="outline"
										size="sm"
										onClick={() => downloadTex(tailoredLatex, "resume.tex")}
									>
										<Download className="h-4 w-4" />
										Download .tex
									</Button>
									<Button
										size="sm"
										onClick={generatePdf}
										disabled={isCompiling}
									>
										{isCompiling ? (
											<Loader2 className="h-4 w-4 animate-spin" />
										) : (
											<FileDown className="h-4 w-4" />
										)}
										Generate PDF
									</Button>
								</div>
							</div>
							<div>
								<p className="text-xs text-[var(--muted-foreground)] mb-1">
									PDF preview
								</p>
								<div className="min-h-[360px] rounded-lg border border-[var(--border)] bg-[var(--card)] overflow-hidden flex items-center justify-center">
									{pdfUrl ? (
										<div className="w-full flex flex-col h-[420px]">
											<iframe
												src={pdfUrl}
												title="PDF preview"
												className="flex-1 w-full min-h-[360px]"
											/>
											<Button
												variant="secondary"
												size="sm"
												className="mt-2"
												onClick={downloadPdf}
											>
												<Download className="h-4 w-4" />
												Download PDF
											</Button>
										</div>
									) : (
										<p className="text-sm text-[var(--muted-foreground)] p-4">
											Click &quot;Generate PDF&quot; to compile and preview here.
										</p>
									)}
								</div>
							</div>
						</div>
					</section>
				)}
			</main>
		</div>
	);
}
