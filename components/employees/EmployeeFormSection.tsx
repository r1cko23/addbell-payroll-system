"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { CaretDown } from "phosphor-react";
import { cn } from "@/lib/utils";
import { toSentenceCase } from "@/lib/to-sentence-case";

type EmployeeFormSectionProps = {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  /** Change when switching employees so section open state resets */
  sectionKey?: string;
  children: React.ReactNode;
};

export function EmployeeFormSection({
  title,
  description,
  defaultOpen = false,
  sectionKey,
  children,
}: EmployeeFormSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    setOpen(defaultOpen);
  }, [sectionKey, defaultOpen]);

  return (
    <div
      className="rounded-lg border bg-card overflow-hidden"
      // A required field in a closed section would block saving without a word, so open it.
      onInvalidCapture={() => flushSync(() => setOpen(true))}
    >
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{toSentenceCase(title)}</p>
          {description ? (
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          ) : null}
        </div>
        <CaretDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
          weight="bold"
        />
      </button>
      <div hidden={!open} className="border-t px-4 py-4 space-y-4">{children}</div>
    </div>
  );
}
