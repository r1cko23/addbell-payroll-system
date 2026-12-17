import { regularHoursBasicGross, resolveCutoffGrossPay } from "@/lib/ph-payroll/cutoff-gross";

const week = (hours: number[]) =>
  hours.map((h, i) => ({ date: `2026-12-${String(9 + i).padStart(2, "0")}`, dayType: "regular", regularHours: h, overtimeHours: 0, nightDiffHours: 0 }));

describe("basic pay uses the hourly rate rounded to centavos (as the payslip editor does)", () => {
  test("6 days at ₱645/day is ₱3,870.24 (₱80.63/h)", () => {
    expect(regularHoursBasicGross(week([8, 8, 8, 8, 8, 8]), 645 / 8)).toBe(3870.24);
  });
  test("5 days at ₱755/day is ₱3,775.20 (₱94.38/h)", () => {
    expect(regularHoursBasicGross(week([8, 8, 8, 8, 8]), 755 / 8)).toBe(3775.2);
  });
  test("rates already in centavos are unchanged", () => {
    expect(regularHoursBasicGross(week([8, 8, 8, 8, 8, 8]), 700 / 8)).toBe(4200);
  });
});
