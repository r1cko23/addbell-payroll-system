import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { BRAND, BRAND_PDF_TABLE, drawPdfBrandHeader } from "@/lib/brand";
import {
  getAttendanceDataFromEarningsBreakdown,
  resolveAllowanceForPayslipDisplay,
  resolveAdjustmentForPayslipDisplay,
  type PayslipRowForDisplay,
  type EmployeeProfileForPayslip,
} from "@/lib/payslip-display";

export type PayslipPdfInput = {
  payslip: PayslipRowForDisplay & {
    payslip_number?: string;
    id?: string;
  };
  profile: EmployeeProfileForPayslip;
  companyName?: string;
};

// jsPDF's built-in Helvetica has no ₱ glyph (it prints "±" and spaced digits), so amounts go out bare under an "Amount (PHP)" head.
function money(value: number): string {
  return Number(value || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function generatePayslipPdfBytes(input: PayslipPdfInput): ArrayBuffer {
  const doc = new jsPDF("portrait", "mm", "letter");
  let y = drawPdfBrandHeader(doc, {
    title: "Payslip",
    subtitle: input.companyName && input.companyName !== BRAND.legalName ? input.companyName : BRAND.legalName,
  });

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Employee: ${input.profile.full_name}`, 14, y);
  y += 5;
  doc.text(`ID: ${input.profile.employee_id}`, 14, y);
  y += 5;
  if (input.profile.position) {
    doc.text(`Position: ${input.profile.position}`, 14, y);
    y += 5;
  }
  doc.text(
    `Period: ${input.payslip.period_start} – ${input.payslip.period_end}`,
    14,
    y
  );
  y += 5;
  const slipNo =
    input.payslip.payslip_number || input.payslip.id?.slice(0, 8) || "—";
  doc.text(`Payslip #: ${slipNo}`, 14, y);
  y += 8;

  const attendance = getAttendanceDataFromEarningsBreakdown(
    input.payslip.earnings_breakdown
  );

  if (attendance.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [["Date", "Day Type", "Regular Hrs", "OT Hrs", "ND Hrs"]],
      body: attendance.map((day: any) => [
        String(day.date || "—"),
        String(day.dayType || "regular"),
        String(Number(day.regularHours || 0).toFixed(2)),
        String(Number(day.overtimeHours || 0).toFixed(2)),
        String(Number(day.nightDiffHours || 0).toFixed(2)),
      ]),
      ...BRAND_PDF_TABLE,
      styles: { ...BRAND_PDF_TABLE.styles, fontSize: 8 },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  const ded = input.payslip.deductions_breakdown || {};
  const { amount: adjustment, reason: adjustmentReason } =
    resolveAdjustmentForPayslipDisplay(input.payslip);
  const { amount: allowanceAmount, lines: allowanceLines } =
    resolveAllowanceForPayslipDisplay(input.payslip);
  const deductionRows: [string, string][] = [
    ["SSS", money(Number(input.payslip.sss_amount || ded.sss || 0))],
    ["PhilHealth", money(Number(input.payslip.philhealth_amount || ded.philhealth || 0))],
    ["Pag-IBIG", money(Number(input.payslip.pagibig_amount || ded.pagibig || 0))],
    [
      "Withholding Tax",
      money(Number(input.payslip.withholding_tax || ded.withholding_tax || ded.tax || 0)),
    ],
  ];

  const summaryRows: [string, string][] = [
    ["Gross Pay", money(input.payslip.gross_pay)],
  ];

  if (adjustment !== 0) {
    summaryRows.push([
      adjustmentReason
        ? `Adjustment (${adjustmentReason})`
        : "Adjustment",
      `${adjustment >= 0 ? "+" : ""}${money(adjustment)}`,
    ]);
  }

  if (allowanceAmount > 0) {
    const visibleLines = allowanceLines?.filter((line) => line.amount > 0) ?? [];
    if (visibleLines.length > 0) {
      for (const line of visibleLines) {
        summaryRows.push([`${line.type} Allowance`, `+${money(line.amount)}`]);
      }
    } else {
      summaryRows.push(["Allowance", `+${money(allowanceAmount)}`]);
    }
  }

  summaryRows.push(
    ...deductionRows,
    ["Total Deductions", money(input.payslip.total_deductions)],
    ["Net Pay", money(input.payslip.net_pay)]
  );

  autoTable(doc, {
    startY: y,
    head: [["Summary", "Amount (PHP)"]],
    body: summaryRows,
    ...BRAND_PDF_TABLE,
    styles: { ...BRAND_PDF_TABLE.styles, fontSize: 9 },
    didParseCell: (cell: any) => {
      if (cell.section === "body" && cell.row.index === summaryRows.length - 1) {
        cell.cell.styles.fontStyle = "bold";
        cell.cell.styles.fillColor = BRAND_PDF_TABLE.footStyles.fillColor;
        cell.cell.styles.textColor = BRAND_PDF_TABLE.footStyles.textColor;
      }
      if (cell.section === "body" && cell.column.index === 1) cell.cell.styles.halign = "right";
    },
    margin: { left: 14, right: 14 },
  });

  return doc.output("arraybuffer") as ArrayBuffer;
}
