export type WeekRun = { id: string; status: string; selected_employee_ids: string[] | null };

/** The run whose payslips cover this employee, among the runs of one cutoff week. The linked run wins, even when cancelled, unless only another run names this employee. */
export function runForEmployee(runs: WeekRun[], employeeId: string, linkedRunId: string | null): WeekRun | null {
  const linked = runs.find((run) => run.id === linkedRunId);
  const open = runs.filter((run) => run.status !== "cancelled");
  if (linked) {
    const leftOut = linked.selected_employee_ids?.length && !linked.selected_employee_ids.includes(employeeId);
    // Saving into the linked run would pay this person twice.
    return (leftOut && open.find((run) => run.selected_employee_ids?.includes(employeeId))) || linked;
  }
  return (
    open.find((run) => run.selected_employee_ids?.includes(employeeId)) ??
    open.find((run) => !run.selected_employee_ids?.length) ??
    null
  );
}

/** The database refuses payslip changes in these runs (payslips_run_guard). */
export function isRunLocked(status: string | null | undefined): boolean {
  return status === "submitted" || status === "finalized" || status === "cancelled";
}
