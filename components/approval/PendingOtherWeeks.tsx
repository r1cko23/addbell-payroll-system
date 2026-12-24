"use client";

import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { pendingOutsideWeek, type PendingRange } from "@/lib/pending-other-weeks";

/** Requests waiting for this approver that the selected week hides. */
export function PendingOtherWeeks({
  items,
  week,
  failed,
  onRetry,
  onGo,
}: {
  items: PendingRange[];
  week: PendingRange;
  failed: boolean;
  onRetry: () => unknown;
  onGo: (date: Date) => void;
}) {
  if (failed) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
        <p>Couldn&apos;t check if requests are waiting in other weeks.</p>
        <Button variant="outline" size="sm" onClick={() => void onRetry()}>
          Try again
        </Button>
      </div>
    );
  }
  const others = pendingOutsideWeek(items, week);
  if (others.length === 0) return null;
  const oldest = parseISO(others[0].start);
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
      <p>
        <span className="font-medium">
          {others.length} {others.length === 1 ? "request is" : "requests are"} waiting for you in other weeks.
        </span>{" "}
        The oldest is for {format(oldest, "MMM d, yyyy")}.
      </p>
      <Button variant="outline" size="sm" onClick={() => onGo(oldest)}>
        Go to the oldest
      </Button>
    </div>
  );
}
