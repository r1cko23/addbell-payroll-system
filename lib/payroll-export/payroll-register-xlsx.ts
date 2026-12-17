import XLSX from "xlsx-js-style";
import { brandArgb } from "@/lib/brand";
import { fitTemplateColumnWidths, type PayrollRunTemplateTable } from "@/lib/payroll-export/build-payroll-run-template";

function styleRgb(rgb: string) {
  return { rgb };
}

const styles = {
  title: {
    font: { bold: true, sz: 14, color: { rgb: brandArgb("navy") } },
    alignment: { horizontal: "center", vertical: "center" },
  } as XLSX.CellStyle,
  subtitle: {
    font: { bold: true, sz: 12, color: { rgb: brandArgb("blue") } },
    alignment: { horizontal: "center", vertical: "center" },
  } as XLSX.CellStyle,
  header: {
    font: { bold: true, sz: 10, color: { rgb: brandArgb("navy") } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    fill: { fgColor: { rgb: brandArgb("blueTint") } },
    border: {
      top: { style: "thin", color: styleRgb("FFBDBDBD") },
      left: { style: "thin", color: styleRgb("FFBDBDBD") },
      bottom: { style: "thin", color: styleRgb("FFBDBDBD") },
      right: { style: "thin", color: styleRgb("FFBDBDBD") },
    },
  } as XLSX.CellStyle,
  money: {
    numFmt: "#,##0.00",
    alignment: { horizontal: "right", vertical: "center" },
  } as XLSX.CellStyle,
  hours: {
    numFmt: "0.00",
    alignment: { horizontal: "right", vertical: "center" },
  } as XLSX.CellStyle,
  text: {
    alignment: { horizontal: "left", vertical: "center" },
  } as XLSX.CellStyle,
  num: {
    alignment: { horizontal: "right", vertical: "center" },
  } as XLSX.CellStyle,
  earningsFill: { fill: { fgColor: styleRgb("FFEAF6EA") } } as XLSX.CellStyle,
  deductionsFill: { fill: { fgColor: styleRgb("FFFFEAEA") } } as XLSX.CellStyle,
  netFill: { fill: { fgColor: { rgb: brandArgb("goldTint") } } } as XLSX.CellStyle,
};

/** Styled payroll register workbook (Sheet1) as an xlsx buffer. */
export function buildPayrollRegisterXlsx(table: PayrollRunTemplateTable): Buffer {
  const columns = table.columns;
  const aoa: any[][] = [...table.headerRows, ...table.dataRows];
  const lastColIndex = columns.length - 1;

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = fitTemplateColumnWidths(table).map((c) => ({ wch: c.wch }));
  // Prevent the header from looking "compressed" in Excel.
  ws["!rows"] = [
    { hpt: 20 }, // company name
    { hpt: 18 }, // subtitle
    { hpt: 32 }, // header row 1 (two lines)
    { hpt: 54 }, // header row 2 (long holiday labels wrap to 3 lines, with room for bigger fonts)
  ];

  // Merges similar to the template (best-effort).
  ws["!merges"] = [
    { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },
    { s: { r: 2, c: 2 }, e: { r: 3, c: 2 } },
    { s: { r: 2, c: 3 }, e: { r: 3, c: 3 } },
    { s: { r: 2, c: 7 }, e: { r: 3, c: 7 } },
    { s: { r: 2, c: 4 }, e: { r: 2, c: 5 } },
  ];

  // Apply styles
  function setCellStyle(addr: string, style: XLSX.CellStyle) {
    if (!ws[addr]) ws[addr] = { t: "s", v: "" };
    ws[addr].s = { ...(ws[addr].s || {}), ...style };
  }

  // Titles
  setCellStyle("D1", styles.title);
  setCellStyle("D2", styles.subtitle);

  // Header rows 3-4
  for (let c = 0; c <= lastColIndex; c++) {
    const a3 = XLSX.utils.encode_cell({ r: 2, c });
    const a4 = XLSX.utils.encode_cell({ r: 3, c });
    if (ws[a3]?.v != null && String(ws[a3].v).trim() !== "") setCellStyle(a3, styles.header);
    if (ws[a4]?.v != null && String(ws[a4].v).trim() !== "") setCellStyle(a4, styles.header);
  }

  // Color-coded column groups for data rows
  const dataStartRow = 4; // 0-based row index; first data row begins after headers
  const dataEndRow = aoa.length - 1;
  const earningsCols = new Set(table.colorGroups.earningsCols);
  const deductionCols = new Set(table.colorGroups.deductionCols);
  const netCols = new Set(table.colorGroups.netCols);

  for (let r = dataStartRow; r <= dataEndRow; r++) {
    for (let c = 0; c <= lastColIndex; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (!cell) continue;

      let base: XLSX.CellStyle | null = null;
      if (c === 1 || c === 3) base = styles.text;
      else if (c === 2) base = styles.num;
      else if (earningsCols.has(c)) base = c === 8 || c === 12 ? styles.hours : styles.money;
      else if (deductionCols.has(c)) base = styles.money;
      else if (netCols.has(c)) base = styles.money;
      else if (typeof cell.v === "number") base = styles.money;

      const fills: XLSX.CellStyle[] = [];
      if (earningsCols.has(c)) fills.push(styles.earningsFill);
      if (deductionCols.has(c)) fills.push(styles.deductionsFill);
      if (netCols.has(c)) fills.push(styles.netFill);

      cell.s = {
        ...(cell.s || {}),
        ...(base || {}),
        ...(fills.reduce((acc, s) => ({ ...acc, ...s }), {}) as XLSX.CellStyle),
      };
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return buf;
}
