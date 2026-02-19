"use client";

import { useMemo } from "react";
import { extractKeywords } from "@/lib/jd-keywords";
import { cn } from "@/lib/utils";

interface JDInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function JDInput({ value, onChange, placeholder, className }: JDInputProps) {
  const keywords = useMemo(() => extractKeywords(value), [value]);

  return (
    <div className={cn("space-y-3", className)}>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "Paste the job description here..."}
        className="min-h-[180px] w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
        spellCheck={false}
      />
      {/* {keywords.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-[var(--muted-foreground)] self-center">
            Keywords:
          </span>
          {keywords.map((kw) => (
            <span
              key={kw}
              className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--foreground)]"
            >
              {kw}
            </span>
          ))}
        </div>
      )} */}
    </div>
  );
}
