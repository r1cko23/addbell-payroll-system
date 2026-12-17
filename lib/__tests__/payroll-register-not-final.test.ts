import { markNotFinal, type PayrollRunTemplateTable } from "@/lib/payroll-export/build-payroll-run-template";

const table = {
  title: "ADD-BELL",
  subtitle: "PAYROLL FOR DECEMBER 9-15, 2026",
  columns: [],
  headerRows: [["", "", "", "ADD-BELL"], ["", "", "", "PAYROLL FOR DECEMBER 9-15, 2026"]],
  dataRows: [],
  colorGroups: { earningsCols: [], deductionCols: [], netCols: [] },
} as unknown as PayrollRunTemplateTable;

describe("payroll register before approval", () => {
  test("waiting for approval is marked not final in the PDF subtitle and the sheet header", () => {
    const t = markNotFinal(table, "submitted");
    expect(t.subtitle).toBe("PAYROLL FOR DECEMBER 9-15, 2026 (FOR APPROVAL, NOT FINAL)");
    expect(t.headerRows[1][3]).toBe(t.subtitle);
    expect(table.headerRows[1][3]).toBe("PAYROLL FOR DECEMBER 9-15, 2026");
  });

  test("finalized stays as is", () => {
    expect(markNotFinal(table, "finalized")).toBe(table);
  });
});
