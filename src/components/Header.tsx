"use client";

import Link from "next/link";
import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";

export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur">
      <div className="container flex h-14 items-center px-4">
        <Link
          href="/"
          className="flex items-center gap-2 font-semibold text-[var(--foreground)]"
        >
          <FileText className="h-6 w-6 text-[var(--primary)]" />
          <span className="text-lg">TexTailor</span>
        </Link>
      </div>
    </header>
  );
}
