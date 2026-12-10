import { describe, expect, test } from "vitest";
import { fitTemplateColumnWidths } from "@/lib/payroll-export/build-payroll-run-template";
import { generatePayrollRunTemplatePDF } from "@/utils/payroll-run-pdf";

const keys = ["blank", "id_no", "nos", "name", "ot_reg_amt", "spacer1", "late_hr", "net"];
const header = (cells: Record<number, string>) => Object.assign(Array(keys.length).fill(""), cells);
const table = {
  title: "ADD-BELL",
  subtitle: "PAYROLL FOR December 2-8, 2026",
  columns: keys.map((key) => ({ key, wch: 4 })),
  headerRows: [[], [], header({ 4: "Regular" }), header({ 4: "Overtime", 7: " NET " })],
  dataRows: [header({ 1: "AX2026-020", 2: 1, 3: "NICOLAS, ENGILBEN E.", 4: 3623, 6: 0.5, 7: 10051.21 })] as any[][],
  colorGroups: { earningsCols: [4], deductionCols: [], netCols: [7] },
};

describe("payroll summary layout", () => {
  test("Excel widths fit the longest value so nothing shows ###", () => {
    const w = Object.fromEntries(fitTemplateColumnWidths(table).map((c) => [c.key, c.wch]));
    expect(w.ot_reg_amt).toBeGreaterThanOrEqual("3,623.00".length + 1);
    expect(w.net).toBeGreaterThanOrEqual("10,051.21".length + 1);
    expect(w.name).toBeGreaterThanOrEqual("NICOLAS, ENGILBEN E.".length);
    expect(w.spacer1).toBeLessThanOrEqual(3);
  });

  test("a narrow summary fits on one PDF page", () => {
    const doc = generatePayrollRunTemplatePDF(table);
    expect(doc.getNumberOfPages()).toBe(1);
  });
});
