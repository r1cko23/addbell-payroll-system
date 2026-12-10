import * as XLSX from "xlsx";
import {
  matchAppEmployee,
  parseThirteenthMonthWorkbook,
} from "@/lib/year-end-payout";

/** Same layout as HR's "13th-Month-pay-2026-Manpower.xlsx" Admin sheet. */
function workbook() {
  const ws = XLSX.utils.aoa_to_sheet([
    ["ADD-BELL 13TH MONTH"],
    ["ID #", "", "NAMES"],
    [],
    ["", "", "Names", "RATE", "Dec 10-16", "Dec 17-23", "Total days (12)", "Amount", "New Rate", "Mar 4-10", "Mar 11-17"],
    ["", 5, "Conte Eleazar", 800, 6, 5.4, 11.4, 9120, 850, 6, 5.7],
    // Resigned mid-year: totals typed into week columns (Milo Gilbert row).
    ["", 4, "Milo Gilbert", 700, 6, 6, 12, 8400, 750, 66, 49500],
    ["", "", "Resigned"],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Admin");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["no header here"]]), "Notes");
  return wb;
}

describe("13th month from HR's sheet", () => {
  test("basic = Amount cells + open weeks × latest rate", () => {
    const [eleazar] = parseThirteenthMonthWorkbook(workbook());
    expect(eleazar).toMatchObject({ sheet: "Admin", name: "Conte Eleazar", rate: 850 });
    expect(eleazar.basic).toBe(9120 + 11.7 * 850);
  });

  test("week cells that cannot be one week's days are skipped and reported", () => {
    const rows = parseThirteenthMonthWorkbook(workbook());
    const gilbert = rows.find((r) => r.name === "Milo Gilbert")!;
    expect(gilbert.basic).toBe(8400);
    expect(gilbert.skipped).toEqual(["J6", "K6"]);
    expect(rows.find((r) => r.name === "Resigned")).toBeUndefined();
  });

  test("matches app employees by name words, preferring active", () => {
    const employees = [
      { id: "old", employee_id: "AX2025-24", full_name: "KEVEN JABONERO PABLO", is_active: false },
      { id: "new", employee_id: "75", full_name: "KEVEN JABONERO PABLO", is_active: true },
      { id: "e", employee_id: "2025-004", full_name: "ELEAZAR DACPANO CONTE", is_active: true },
    ];
    const row = (name: string, code = "") => ({ sheet: "S", code, name, basic: 1, rate: 1, skipped: [] });
    expect(matchAppEmployee(row("Keven Pablo"), employees)?.id).toBe("new");
    expect(matchAppEmployee(row("Conte Eleazar"), employees)?.id).toBe("e");
    expect(matchAppEmployee(row("Someone Else"), employees)).toBeNull();
    expect(matchAppEmployee(row("x", "2025-004"), employees)?.id).toBe("e");
  });
});
