"use client";

import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { FileText, FileCode } from "lucide-react";
import { cn } from "@/lib/utils";

export interface UploadedFile {
  file: File;
  content: string;
  type: "tex" | "txt" | "pdf";
}

interface UploadZoneProps {
  files: UploadedFile[];
  onFiles: (files: UploadedFile[]) => void;
  className?: string;
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string) || "");
    r.onerror = () => reject(new Error("Failed to read file"));
    r.readAsText(file);
  });
}

export function UploadZone({ files, onFiles, className }: UploadZoneProps) {
  const onDrop = useCallback(
    async (accepted: File[]) => {
      const newEntries: UploadedFile[] = await Promise.all(
        accepted.map(async (file) => {
          const lower = file.name.toLowerCase();
          let type: "tex" | "txt" | "pdf" = "txt";
          let content = "";
          if (lower.endsWith(".tex")) {
            type = "tex";
            content = await readFile(file);
          } else if (lower.endsWith(".pdf")) {
            type = "pdf";
          } else {
            content = await readFile(file);
          }
          return { file, content, type };
        })
      );
      onFiles([...files, ...newEntries]);
    },
    [files, onFiles]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "text/plain": [".tex", ".txt"],
      "application/x-tex": [".tex"],
      "application/pdf": [".pdf"],
    },
    maxFiles: 10,
  });

  const removeFile = (index: number) => {
    onFiles(files.filter((_, i) => i !== index));
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div
        {...getRootProps()}
        className={cn(
          "rounded-lg border-2 border-dashed p-8 text-center transition-colors cursor-pointer",
          isDragActive
            ? "border-[var(--primary)] bg-[var(--primary)]/10"
            : "border-[var(--border)] bg-[var(--muted)]/30 hover:bg-[var(--muted)]/50"
        )}
      >
        <input {...getInputProps()} />
        <p className="text-sm text-[var(--muted-foreground)]">
          Drag & drop <strong>.tex</strong>, <strong>.txt</strong>, or <strong>.pdf</strong> resume files, or click to select
        </p>
      </div>
      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((f, i) => (
            <li
              key={`${f.file.name}-${i}`}
              className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"
            >
              <span className="flex items-center gap-2">
                {f.type === "tex" ? (
                  <FileCode className="h-4 w-4 text-[var(--primary)]" />
                ) : f.type === "pdf" ? (
                  <FileText className="h-4 w-4 text-[var(--primary)]" />
                ) : (
                  <FileText className="h-4 w-4 text-[var(--muted-foreground)]" />
                )}
                {f.file.name}
              </span>
              <button
                type="button"
                onClick={() => removeFile(i)}
                className="text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function getLatexContent(files: UploadedFile[]): string {
  const tex = files.find((f) => f.type === "tex");
  return tex?.content ?? "";
}

export function getRefTxtContents(files: UploadedFile[]): string[] {
  return files.filter((f) => f.type === "txt").map((f) => f.content);
}

export function getPdfFile(files: UploadedFile[]): File | null {
  const pdf = files.find((f) => f.type === "pdf");
  return pdf?.file ?? null;
}
