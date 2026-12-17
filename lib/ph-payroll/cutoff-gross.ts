/**
 * Shared gross pay resolution for weekly cutoffs (Frappe HR: one engine, multiple views).
 */

import { calculateWeeklyPayroll } from "@/utils/payroll-calculator";
import { sumRegularDayHours } from "./attendance-cutoff";

/**
 * Sum of Mon–Sat `regular` day hours × the hourly rate rounded to centavos, as the payslip editor's
 * basic row does (HR, 2026-12-17: 48 h at ₱645/day is ₱3,870.24, from ₱80.63/h). Premiums use the exact rate.
 */
export function regularHoursBasicGross(
  attendanceData: any[],
  ratePerHour: number
): number {
  if (ratePerHour <= 0 || !Array.isArray(attendanceData)) return 0;
  const regularHours = sumRegularDayHours(attendanceData);
  return Math.round(regularHours * (Math.round(ratePerHour * 100) / 100) * 100) / 100;
}

/** Full weekly gross including premiums (OT, holiday, ND, etc.). */
export function computeWeeklyGrossFromAttendance(
  attendanceData: any[],
  ratePerHour: number
): number {
  if (ratePerHour <= 0 || !Array.isArray(attendanceData) || attendanceData.length === 0) {
    return 0;
  }
  const payrollResult = calculateWeeklyPayroll(attendanceData, ratePerHour);
  return Math.round(payrollResult.grossPay * 100) / 100;
}

/**
 * Unified cutoff gross: max(basic regular-day gross, full payroll calculator gross).
 * Used by payslip UI, bulk payroll runs, and exports.
 */
export function resolveCutoffGrossPay(
  attendanceData: any[],
  ratePerHour: number
): number {
  if (ratePerHour <= 0 || !Array.isArray(attendanceData) || attendanceData.length === 0) {
    return 0;
  }
  const basicGross = regularHoursBasicGross(attendanceData, ratePerHour);
  // The calculator pays basic at the exact rate; move it onto the rounded-rate basic like the editor.
  const exactBasic = Math.round(sumRegularDayHours(attendanceData) * ratePerHour * 100) / 100;
  const fullGross = computeWeeklyGrossFromAttendance(attendanceData, ratePerHour) + (basicGross - exactBasic);
  return Math.round(Math.max(basicGross, fullGross) * 100) / 100;
}
