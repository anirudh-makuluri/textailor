"use client";

import type { TailorAnalysis } from "@/lib/tailor";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface ResultsPanelProps {
  analysis: TailorAnalysis | null;
  className?: string;
}

export function ResultsPanel({ analysis, className }: ResultsPanelProps) {
  if (!analysis) return null;

  const scoreColor =
    analysis.matchScore >= 70
      ? "text-emerald-400"
      : analysis.matchScore >= 40
        ? "text-amber-400"
        : "text-red-400";

  return (
    <Card className={cn(className)}>
      <CardHeader>
        <CardTitle>Tailoring results</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <span className="text-sm text-[var(--muted-foreground)]">
            Match score
          </span>
          <div className="flex items-center gap-2">
            <div
              className={cn(
                "text-2xl font-bold",
                scoreColor
              )}
            >
              {analysis.matchScore}%
            </div>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-[var(--muted)]">
              <div
                className={cn("h-full rounded-full", analysis.matchScore >= 70 ? "bg-emerald-500" : analysis.matchScore >= 40 ? "bg-amber-500" : "bg-red-500")}
                style={{ width: `${analysis.matchScore}%` }}
              />
            </div>
          </div>
        </div>
        {analysis.gaps.length > 0 && (
          <div>
            <p className="text-xs font-medium text-[var(--muted-foreground)] mb-1">
              Keyword gaps (added or suggested)
            </p>
            <div className="flex flex-wrap gap-1">
              {analysis.gaps.map((g) => (
                <span
                  key={g}
                  className="rounded border border-amber-500/50 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-200"
                >
                  {g} → added bullet rewrite
                </span>
              ))}
            </div>
          </div>
        )}
        {analysis.changes.length > 0 && (
          <div>
            <p className="text-xs font-medium text-[var(--muted-foreground)] mb-1">
              Changes
            </p>
            <ul className="list-inside list-disc space-y-0.5 text-sm text-[var(--muted-foreground)]">
              {analysis.changes.map((c, i) => (
                <li key={i}>
                  <span className="text-[var(--foreground)]">{c.section}</span>:{" "}
                  {c.action}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
