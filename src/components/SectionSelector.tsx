"use client";

import { useMemo } from "react";
import { parseLatexSections } from "@/lib/parse-latex";
import { cn } from "@/lib/utils";

interface SectionSelectorProps {
  latex: string;
  selected: string[];
  onChange: (selected: string[]) => void;
  className?: string;
}

export function SectionSelector({
  latex,
  selected,
  onChange,
  className,
}: SectionSelectorProps) {
  const sections = useMemo(
    () => (latex.trim() ? parseLatexSections(latex).map((s) => s.name) : []),
    [latex]
  );

  const toggle = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter((s) => s !== name));
    } else {
      onChange([...selected, name]);
    }
  };

  const selectAll = () => onChange([...sections]);
  const clearAll = () => onChange([]);

  if (sections.length === 0) return null;

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-[var(--foreground)]">
          Sections to tailor
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          >
            All
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          >
            None
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {sections.map((name) => (
          <label
            key={name}
            className="flex items-center gap-2 cursor-pointer text-sm"
          >
            <input
              type="checkbox"
              checked={selected.includes(name)}
              onChange={() => toggle(name)}
              className="rounded border-[var(--border)] bg-[var(--card)] text-[var(--primary)] focus:ring-[var(--ring)]"
            />
            <span className="text-[var(--foreground)]">{name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
