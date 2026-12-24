"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A failed load, in place of the list it belongs to. Never show the empty state for a failure: people read it as "my data is gone". */
export function LoadError({
  what,
  onRetry,
  note,
  className,
}: {
  /** Fits "Couldn't load ___." */
  what: string;
  onRetry: () => unknown;
  note?: string;
  className?: string;
}) {
  const [retrying, setRetrying] = useState(false);
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 px-4 py-10 text-center", className)}>
      <div className="space-y-1">
        <p className="font-medium">Couldn&apos;t load {what}.</p>
        <p className="text-sm text-muted-foreground">{note ?? "Nothing was deleted. Check your connection and try again."}</p>
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={retrying}
        onClick={async () => {
          setRetrying(true);
          try {
            await onRetry();
          } finally {
            setRetrying(false);
          }
        }}
      >
        {retrying ? "Trying again..." : "Try again"}
      </Button>
    </div>
  );
}
