import { removeShorterBundyPunchesForApprovedFtl } from "@/lib/timeEntries";

type FtlPunch = { employee_id: string; punch_type: "in" | "out"; punched_at: string; device_info: string };

/**
 * Writes the punches of an approved failure-to-log request, replacing shorter ones when both times are given.
 * Throws when they can't be saved, after putting back any punch it had removed. Safe to run again.
 */
export async function writeApprovedFtlPunches(
  supabase: any,
  { employeeId, missedDate, punches }: { employeeId: string; missedDate: string | null; punches: FtlPunch[] }
): Promise<void> {
  if (punches.length === 0) return;
  const day = String(missedDate ?? "").slice(0, 10);
  const timeIn = punches.find((p) => p.punch_type === "in")?.punched_at;
  const timeOut = punches.find((p) => p.punch_type === "out")?.punched_at;

  let removed: Array<{ id: string }> = [];
  if (day && timeIn && timeOut) {
    const { data: before, error } = await supabase
      .from("time_entries")
      .select("*")
      .eq("employee_id", employeeId)
      .gte("punched_at", `${day}T00:00:00+08:00`)
      .lte("punched_at", `${day}T23:59:59.999+08:00`);
    if (error) throw new Error(error.message);
    const { deletedPunchIds } = await removeShorterBundyPunchesForApprovedFtl(supabase, employeeId, day, timeIn, timeOut);
    removed = (before ?? []).filter((p: { id: string }) => deletedPunchIds.includes(p.id));
  }

  // A lost reply on an earlier try may have saved them already.
  const { data: saved, error: savedError } = await supabase
    .from("time_entries")
    .select("punch_type, punched_at")
    .eq("employee_id", employeeId)
    .in("punched_at", punches.map((p) => p.punched_at));
  const isSaved = (p: FtlPunch) =>
    (saved ?? []).some(
      (s: { punch_type: string; punched_at: string }) =>
        s.punch_type === p.punch_type && Date.parse(s.punched_at) === Date.parse(p.punched_at)
    );
  const missing = punches.filter((p) => !isSaved(p));
  const { error } = savedError || missing.length === 0 ? { error: savedError } : await supabase.from("time_entries").insert(missing);
  if (!error) return;

  if (removed.length > 0) {
    const { error: restoreError } = await supabase.from("time_entries").insert(removed);
    if (restoreError) {
      throw new Error(`${error.message}. The earlier punches for ${day} could not be put back either, so check Time entries.`);
    }
  }
  throw new Error(error.message);
}
