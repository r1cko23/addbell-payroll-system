/** Leave days charged for the picked dates: holidays are free, a half-day counts 0.5. Weekends count. */
export function countLeaveDays(
  dates: Iterable<string>,
  halfDays: Iterable<string>,
  holidays: Iterable<string>
): number {
  const half = new Set(halfDays);
  const free = new Set(holidays);
  let days = 0;
  for (const date of new Set(dates)) if (!free.has(date)) days += half.has(date) ? 0.5 : 1;
  return days;
}
