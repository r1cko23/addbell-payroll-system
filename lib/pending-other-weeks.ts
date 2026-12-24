export type PendingRange = { start: string; end: string };

/** Requests outside the shown week, oldest first. Dates are yyyy-MM-dd; a request that overlaps the week is already on screen. */
export function pendingOutsideWeek(items: PendingRange[], week: PendingRange): PendingRange[] {
  return items
    .filter((item) => item.end < week.start || item.start > week.end)
    .sort((a, b) => a.start.localeCompare(b.start));
}
