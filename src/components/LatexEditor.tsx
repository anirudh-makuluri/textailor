"use client";

import { useCallback } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { cn } from "@/lib/utils";

interface LatexEditorProps {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  className?: string;
  minHeight?: string;
}

export function LatexEditor({
  value,
  onChange,
  readOnly = false,
  className,
  minHeight = "320px",
}: LatexEditorProps) {
  const handleChange = useCallback(
    (v: string) => {
      onChange?.(v);
    },
    [onChange]
  );

  return (
    <div className={cn("overflow-hidden rounded-lg", className)}>
      <CodeMirror
        value={value}
        height={minHeight}
        readOnly={readOnly}
        onChange={handleChange}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLineGutter: !readOnly,
          foldGutter: true,
        }}
        className="text-sm"
      />
    </div>
  );
}
