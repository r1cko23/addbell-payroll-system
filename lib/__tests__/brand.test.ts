import { describe, expect, test } from "vitest";
import { BRAND, brandArgb, brandRgb, drawPdfBrandHeader } from "@/lib/brand";

describe("brand kit", () => {
  test("colors convert for jsPDF and Excel", () => {
    expect(brandRgb("blue")).toEqual([67, 107, 176]);
    expect(brandRgb("gold")).toEqual([203, 152, 22]);
    expect(brandArgb("navy")).toBe("1F3351");
  });

  test("document logo is an embedded PNG", () => {
    expect(BRAND.logo.documentDataUrl.startsWith("data:image/png;base64,iVBOR")).toBe(true);
  });

  test("PDF header draws the logo and title and returns the next y", () => {
    const calls: string[] = [];
    const doc = new Proxy(
      { internal: { pageSize: { getWidth: () => 210 } } } as any,
      {
        get(target, key) {
          if (key in target) return target[key];
          return (...args: unknown[]) => calls.push(`${String(key)}:${String(args[0]).slice(0, 10)}`);
        },
      }
    );
    const y = drawPdfBrandHeader(doc, { title: "Payslip" });
    expect(calls.some((c) => c.startsWith("addImage:data:image"))).toBe(true);
    expect(calls).toContain("text:Payslip");
    expect(y).toBeGreaterThan(14 + 12);
  });
});
