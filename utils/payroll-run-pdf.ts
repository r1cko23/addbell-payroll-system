import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  BRAND,
  BRAND_PDF_TABLE,
  brandRgb,
  drawPdfBrandHeader,
} from "@/lib/brand";
import { formatTemplateCell } from "@/lib/payroll-export/build-payroll-run-template";

/** Clear single-line labels for the PDF (the Excel keeps the two-row template headings). */
const PDF_LABELS: Record<string, string> = {
  id_no: "ID no.",
  nos: "No.",
  name: "Name",
  rateday: "Rate/day",
  days: "Days",
  regular_total: "Regular pay",
  rate_hr: "Rate/hr",
  ot_reg_hr: "Reg OT hrs",
  ot_rest_hr: "Rest day hrs",
  night_diff_hr: "Night diff hrs",
  ot_reg_amt: "Reg OT pay",
  ot_rest_amt: "Rest day pay",
  ot_reg_hol_amt: "Regular holiday pay",
  night_diff_amt: "Night diff pay",
  late_hr: "Late hrs",
  undertime_hr: "Undertime hrs",
  gross: "Gross",
  sss: "SSS",
  philhealth: "PhilHealth",
  pagibig: "Pag-IBIG",
  salary_loan: "Salary loan",
  pagibig_loan: "Pag-IBIG loan",
  calamity: "Calamity loan",
  tax: "Tax",
  vale: "Vale",
  uniform: "Uniform / shoes / PPE / gasul",
  adjustments: "Adjustments",
  allowances: "Allowances",
  net: "Net",
  net_payroll: "Net payroll",
};

/** Columns that are rates, counts or IDs, so they get no total. */
const NO_TOTAL = new Set([
  "id_no",
  "nos",
  "name",
  "rateday",
  "rate_hr",
  "days",
]);

function headerLabel(key: string, c: number, headerRows: unknown[][]): string {
  // Holiday columns carry the holiday's name and date in the template's second header row.
  if (key === "ot_nwh_hr" || key === "ot_reg_hol_hr")
    return `${formatTemplateCell(headerRows[3]?.[c])} hrs`;
  if (key === "ot_nwh_amt") return "Non-working holiday pay";
  if (PDF_LABELS[key]) return PDF_LABELS[key];
  const parts = [
    formatTemplateCell(headerRows[2]?.[c]),
    formatTemplateCell(headerRows[3]?.[c]),
  ].filter(Boolean);
  return [...new Set(parts)].join(" ");
}

/**
 * Payroll summary PDF (A3 landscape). Every value stays on one line: columns are sized to their
 * content, headers wrap, and columns that don't fit roll onto the next page with ID, No. and
 * Name repeated. Empty columns are left out; a totals row closes the table.
 */
export function generatePayrollRunTemplatePDF(params: {
  title: string;
  subtitle: string;
  columns: Array<{ key?: string; wch: number }>;
  headerRows: any[][];
  dataRows: any[][];
  colorGroups: {
    earningsCols: number[];
    deductionCols: number[];
    netCols: number[];
  };
}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a3" });
  const M = 8;
  const MIN_BODY_FONT = 6.5;
  let BODY_FONT = 8;
  let HEAD_FONT = 7.5;
  let PAD = 1.6;

  const keys = params.columns.map((c, i) => c.key ?? `col${i}`);
  const visible = keys
    .map((key, c) => ({ key, c }))
    .filter(({ key, c }) => {
      if (key === "blank" || key.startsWith("spacer")) return false;
      if (["id_no", "nos", "name"].includes(key)) return true;
      return params.dataRows.some((r) => formatTemplateCell(r?.[c]) !== "");
    });

  const head = visible.map(({ key, c }) =>
    headerLabel(key, c, params.headerRows)
  );
  const cell = (key: string, v: unknown) =>
    key === "nos" && typeof v === "number" ? String(v) : formatTemplateCell(v);
  const body = params.dataRows.map((r) =>
    visible.map(({ key, c }) => cell(key, r?.[c]))
  );
  const totals = visible.map(({ key, c }, i) => {
    if (i === 0) return "Total";
    if (NO_TOTAL.has(key)) return "";
    const sum = params.dataRows.reduce(
      (s, r) => s + (typeof r?.[c] === "number" ? r[c] : 0),
      0
    );
    return sum ? formatTemplateCell(sum) : "";
  });

  const width = (text: string, size: number, bold = false) => {
    doc.setFont(BRAND.font.pdf, bold ? "bold" : "normal");
    doc.setFontSize(size);
    return doc.getTextWidth(text);
  };
  let columnStyles: Record<number, Record<string, unknown>> = {};
  const measure = () => {
    columnStyles = {};
    visible.forEach(({ c }, i) => {
      const values = [...body.map((r) => r[i]), totals[i]];
      const dataW = Math.max(
        0,
        ...values.map((v) => width(v, BODY_FONT, true))
      );
      const words = head[i].split(/\s+/);
      const wordW = Math.max(0, ...words.map((w) => width(w, HEAD_FONT, true)));
      const headThird = width(head[i], HEAD_FONT, true) / 3;
      const isNumeric = params.dataRows.some((r) => typeof r?.[c] === "number");
      const tint = params.colorGroups.deductionCols.includes(c)
        ? ([255, 244, 244] as [number, number, number])
        : params.colorGroups.netCols.includes(c)
          ? brandRgb("goldTint")
          : undefined;
      columnStyles[i] = {
        cellWidth: Math.max(dataW, wordW, headThird) + PAD * 2 + 0.5,
        halign: isNumeric ? "right" : "left",
        ...(tint ? { fillColor: tint } : {}),
      };
    });
  };
  measure();

  // Slightly too wide for one page: shrink the type (not below 6.5pt) rather than split.
  const available = doc.internal.pageSize.getWidth() - M * 2;
  const total = Object.values(columnStyles).reduce(
    (sum, st) => sum + Number(st.cellWidth),
    0
  );
  if (total > available && (available / total) * BODY_FONT >= MIN_BODY_FONT) {
    const scale = (available / total) * 0.99;
    BODY_FONT *= scale;
    HEAD_FONT *= scale;
    PAD *= scale;
    measure();
  }

  // Fill each page with as many columns as fit, repeating ID, No. and Name on every page.
  const colW = (i: number) => Number(columnStyles[i].cellWidth);
  const repeat = [0, 1, 2];
  const repeatW = repeat.reduce((sum, i) => sum + colW(i), 0);
  const pages: number[][] = [];
  let current: number[] = [];
  let used = repeatW;
  for (let i = 3; i < visible.length; i++) {
    if (current.length > 0 && used + colW(i) > available) {
      pages.push(current);
      current = [];
      used = repeatW;
    }
    current.push(i);
    used += colW(i);
  }
  if (current.length > 0 || pages.length === 0) pages.push(current);

  pages.forEach((cols, pageIdx) => {
    if (pageIdx > 0) doc.addPage();
    const idx = [...repeat, ...cols];
    const top = drawPdfBrandHeader(doc, {
      title: params.title || BRAND.legalNameUpper,
      subtitle:
        [
          params.subtitle,
          pages.length > 1 ? `Part ${pageIdx + 1} of ${pages.length}` : "",
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      margin: M,
      top: M,
      logoHeight: 10,
    });
    const pick = (row: string[]) => idx.map((i) => row[i]);
    const styles: Record<number, Record<string, unknown>> = {};
    idx.forEach((i, j) => (styles[j] = columnStyles[i]));
    drawTable(top, [pick(head)], body.map(pick), [pick(totals)], styles);
  });

  return doc;

  function drawTable(
    startY: number,
    headRows: string[][],
    bodyRows: string[][],
    footRows: string[][],
    colStyles: Record<number, Record<string, unknown>>
  ) {
    autoTable(doc, {
      head: headRows,
      body: bodyRows,
      foot: footRows,
      startY,
      margin: { left: M, right: M, top: M },
      theme: "grid",
      showFoot: "lastPage",
      showHead: "everyPage",
      styles: {
        ...BRAND_PDF_TABLE.styles,
        font: BRAND.font.pdf,
        fontSize: BODY_FONT,
        cellPadding: PAD,
        overflow: "linebreak",
        lineWidth: 0.1,
        valign: "middle",
      },
      headStyles: {
        ...BRAND_PDF_TABLE.headStyles,
        fontSize: HEAD_FONT,
        halign: "center",
        valign: "middle",
      },
      footStyles: {
        ...BRAND_PDF_TABLE.footStyles,
        fontSize: BODY_FONT,
        halign: "right",
      },
      alternateRowStyles: BRAND_PDF_TABLE.alternateRowStyles,
      columnStyles: colStyles,
    });
  }
}
