import { generateTimesheetFromClockEntries } from "@/lib/timesheet-auto-generator";

// Carizza's Dec 9: time in 6:21 AM, never timed out, auto-closed 5:21 AM next day.
const autoClosed = {
  id: "s1",
  employee_id: "employee-1",
  clock_in_time: "2026-12-09T06:21:00+08:00",
  clock_out_time: "2026-12-10T05:21:00+08:00",
  regular_hours: null,
  overtime_hours: 7,
  total_night_diff_hours: 7.36,
  status: "auto_approved",
};
const start = new Date(2026, 11, 9, 12);
const end = new Date(2026, 11, 15, 12);
const dec9 = (r: ReturnType<typeof generateTimesheetFromClockEntries>) =>
  r.attendance_data.find((d) => d.date === "2026-12-09")!;

describe("night diff and OT need an approved OT request", () => {
  test("no approved OT: punches past the shift earn no OT or night diff", () => {
    const day = dec9(generateTimesheetFromClockEntries([autoClosed], start, end, []));
    expect(day.overtimeHours).toBe(0);
    expect(day.nightDiffHours).toBe(0);
    expect(day.regularHours).toBeGreaterThan(0);
  });

  test("approved OT: night diff comes from the approved request", () => {
    const day = dec9(
      generateTimesheetFromClockEntries(
        [autoClosed], start, end, [], undefined, true, true, false,
        new Map([["2026-12-09", 3]]),
        new Map([["2026-12-09", 1]])
      )
    );
    expect(day.overtimeHours).toBe(3);
    expect(day.nightDiffHours).toBe(1);
  });
});
