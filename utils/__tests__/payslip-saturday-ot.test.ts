import { mapPayslipAttendanceDays } from "@/lib/map-payslip-attendance-days";

describe("payslip keeps approved Saturday OT in half-hour steps", () => {
  test("7.5h approved Saturday OT stays 7.5 (was paid as 7)", () => {
    const [day] = mapPayslipAttendanceDays(
      [{ date: "2026-11-28", dayType: "regular", regularHours: 0, overtimeHours: 7.5 }],
      []
    );
    expect(day.overtimeHours).toBe(7.5);
    expect(day.regularHours).toBe(0);
  });

  test("weekday OT is unchanged", () => {
    const [day] = mapPayslipAttendanceDays(
      [{ date: "2026-11-27", dayType: "regular", regularHours: 8, overtimeHours: 2.5 }],
      []
    );
    expect(day.overtimeHours).toBe(2.5);
  });
});
