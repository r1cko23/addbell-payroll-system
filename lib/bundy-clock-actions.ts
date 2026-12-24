/** Why a punch can't be made, or null when it can. A rest day blocks only a new time in: an open shift can always be closed. */
export function clockBlockedReason(
  event: "in" | "out",
  { isRestDay, hasOpenShift }: { isRestDay: boolean; hasOpenShift: boolean }
): string | null {
  if (event === "out") return hasOpenShift ? null : "No active time in found. Clock in before clocking out.";
  if (hasOpenShift) return "You are still clocked in. Time out first before starting another session.";
  return isRestDay ? "Today is your rest day, so time in is off." : null;
}
