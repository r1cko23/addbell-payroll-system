/**
 * Add-bell brand kit: one place for the logo, colors and company details used on every
 * payslip, PDF and Excel export (and mirrored in app/globals.css as --brand-*).
 *
 * Colors come from the logo (blue #436BB0, gold #CB9816) and the app chrome (navy).
 */

import { COMPANY_ADDRESS, COMPANY_LEGAL_NAME } from "@/lib/company";
import { BRAND_LOGO_PNG_DATA_URL } from "@/lib/brand-logo-data";

export const BRAND = {
  legalName: COMPANY_LEGAL_NAME,
  legalNameUpper: COMPANY_LEGAL_NAME.toUpperCase(),
  address: COMPANY_ADDRESS,
  logo: {
    /** Full logo for screens and HTML prints. */
    full: "/add-bell-logo-new.png",
    /** 480×136 PNG for PDFs and emails, also embedded as a data URL so server-made PDFs have it. */
    document: "/add-bell-logo-document.png",
    documentDataUrl: BRAND_LOGO_PNG_DATA_URL,
    /** width ÷ height */
    aspect: 480 / 136,
  },
  colors: {
    /** App chrome and document headings. */
    navy: "#1F3351",
    /** Logo blue: rules, table headers. */
    blue: "#436BB0",
    /** Logo gold: accent rules and highlights. */
    gold: "#CB9816",
    ink: "#1E2633",
    muted: "#5E6878",
    line: "#D9DDE3",
    /** Light fills for table header bands and totals. */
    blueTint: "#E8EEF8",
    goldTint: "#FBF3DE",
  },
  font: { pdf: "helvetica" },
} as const;

export type BrandColor = keyof typeof BRAND.colors;

/** "#436BB0" → [67, 107, 176] for jsPDF. */
export function brandRgb(color: BrandColor): [number, number, number] {
  const hex = BRAND.colors[color].slice(1);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

/** "#436BB0" → "436BB0" for Excel cell styles. */
export const brandArgb = (color: BrandColor) => BRAND.colors[color].slice(1).toUpperCase();

type PdfDoc = {
  internal: { pageSize: { getWidth(): number } };
  addImage(data: string, format: string, x: number, y: number, w: number, h: number): unknown;
  setFont(name: string, style?: string): unknown;
  setFontSize(size: number): unknown;
  setTextColor(r: number, g: number, b: number): unknown;
  setDrawColor(r: number, g: number, b: number): unknown;
  setLineWidth(w: number): unknown;
  line(x1: number, y1: number, x2: number, y2: number): unknown;
  text(text: string | string[], x: number, y: number, options?: Record<string, unknown>): unknown;
};

/**
 * Document header for jsPDF (mm units): logo on the left, title (and subtitle) on the right in
 * navy, a blue rule with a short gold accent under it. Returns the y to continue from.
 */
export function drawPdfBrandHeader(
  doc: PdfDoc,
  input: { title: string; subtitle?: string; margin?: number; top?: number; logoHeight?: number }
): number {
  const margin = input.margin ?? 14;
  const top = input.top ?? margin;
  const pageW = doc.internal.pageSize.getWidth();
  const logoH = input.logoHeight ?? 12;
  const logoW = logoH * BRAND.logo.aspect;
  doc.addImage(BRAND.logo.documentDataUrl, "PNG", margin, top, logoW, logoH);

  doc.setFont(BRAND.font.pdf, "bold");
  doc.setFontSize(14);
  doc.setTextColor(...brandRgb("navy"));
  doc.text(input.title, pageW - margin, top + 5, { align: "right" });
  if (input.subtitle) {
    doc.setFont(BRAND.font.pdf, "normal");
    doc.setFontSize(9);
    doc.setTextColor(...brandRgb("muted"));
    doc.text(input.subtitle, pageW - margin, top + 10, { align: "right" });
  }
  if (BRAND.address) {
    doc.setFont(BRAND.font.pdf, "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...brandRgb("muted"));
    doc.text(BRAND.address, margin, top + logoH + 3.5);
  }

  const ruleY = top + logoH + (BRAND.address ? 6 : 3);
  doc.setDrawColor(...brandRgb("blue"));
  doc.setLineWidth(0.8);
  doc.line(margin, ruleY, pageW - margin, ruleY);
  doc.setDrawColor(...brandRgb("gold"));
  doc.setLineWidth(0.8);
  doc.line(margin, ruleY + 1, margin + 30, ruleY + 1);

  doc.setTextColor(...brandRgb("ink"));
  doc.setFont(BRAND.font.pdf, "normal");
  return ruleY + 7;
}

/** jspdf-autotable styles in brand colors. */
export const BRAND_PDF_TABLE = {
  headStyles: { fillColor: brandRgb("blue"), textColor: [255, 255, 255] as [number, number, number], fontStyle: "bold" as const },
  alternateRowStyles: { fillColor: [247, 249, 252] as [number, number, number] },
  footStyles: { fillColor: brandRgb("blueTint"), textColor: brandRgb("navy"), fontStyle: "bold" as const },
  styles: { textColor: brandRgb("ink"), lineColor: brandRgb("line") },
};

/** xlsx-js-style cell styles for branded Excel exports. */
export const BRAND_XLSX_STYLES = {
  company: { font: { bold: true, sz: 14, color: { rgb: brandArgb("navy") } } },
  title: { font: { bold: true, sz: 12, color: { rgb: brandArgb("blue") } } },
  subtitle: { font: { sz: 10, color: { rgb: brandArgb("muted") } } },
  header: {
    font: { bold: true, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: brandArgb("blue") } },
    alignment: { vertical: "center", wrapText: true },
    border: { bottom: { style: "medium", color: { rgb: brandArgb("gold") } } },
  },
  total: {
    font: { bold: true, color: { rgb: brandArgb("navy") } },
    fill: { patternType: "solid", fgColor: { rgb: brandArgb("blueTint") } },
  },
} as const;
