import { describe, expect, it } from "vitest";
import {
  matchPoMasterlistJobs,
  sheetRowForWriteback,
  type SheetMatchJob,
  type SheetMatchRow,
} from "@/lib/po-masterlist-sheet-match";

const row = (sheetRow: number, po: string, title: string, rest = "x"): SheetMatchRow => ({
  sheetRow, poNumber: po, projectTitle: title, fingerprint: `${po}|${title}|${rest}`,
});
const job = (id: string, sheetRow: number | null, po: string, title: string, over: Partial<SheetMatchJob> = {}): SheetMatchJob => ({
  id, sheetRow, poNumber: po, projectTitle: title,
  fingerprint: `${po}|${title}|x`, lastSyncFingerprint: `${po}|${title}|x`, neverSynced: false, ...over,
});
const pairs = (rows: SheetMatchRow[], jobs: SheetMatchJob[]) =>
  Object.fromEntries([...matchPoMasterlistJobs(rows, jobs)].map(([r, j]) => [r, j.id]));

describe("matching sheet rows to jobs", () => {
  it("follows each P.O. when a row is inserted above it", () => {
    expect(pairs(
      [row(4, "NEW", "New"), row(5, "A", "Tiles"), row(6, "B", "Paint", "edited")],
      [job("a", 4, "A", "Tiles"), job("b", 5, "B", "Paint")]
    )).toEqual({ 5: "a", 6: "b" });
  });

  it("keeps rows that share a P.O. number apart by their content", () => {
    expect(pairs(
      [row(4, "NEW", "New"), row(5, "A", "Phase 1"), row(6, "A", "Phase 2", "edited")],
      [job("p1", 4, "A", "Phase 1"), job("p2", 5, "A", "Phase 2")]
    )).toEqual({ 5: "p1", 6: "p2" });
  });

  it("keeps the job when its P.O. number is corrected in place", () => {
    expect(pairs([row(4, "A-FIXED", "Tiles")], [job("a", 4, "A", "Tiles")])).toEqual({ 4: "a" });
  });

  it("never gives a row to a job for different work", () => {
    expect(pairs([row(4, "Z", "Roof")], [job("a", 4, "A", "Tiles")])).toEqual({});
  });

  it("finds a job whose P.O. number was edited in the app but not yet in the sheet", () => {
    expect(pairs(
      [row(5, "A", "Tiles")],
      [job("a", 4, "A2", "Tiles", { lastSyncFingerprint: "A|Tiles|x" })]
    )).toEqual({ 5: "a" });
  });

  it("handles an empty sheet and an empty app", () => {
    expect(pairs([], [job("a", 4, "A", "Tiles")])).toEqual({});
    expect(pairs([row(4, "A", "Tiles")], [])).toEqual({});
  });
});

describe("choosing the sheet row an app edit is written to", () => {
  const sheet = [row(4, "NEW", "New"), row(5, "A", "Tiles"), row(6, "B", "Paint")];
  const blank = (r: number) => r > 6;

  it("writes to the row the P.O. moved to", () => {
    expect(sheetRowForWriteback(job("a", 4, "A", "Tiles", { fingerprint: "A|Tiles|app edit" }), sheet, blank)).toBe(5);
  });

  it("refuses to write when the P.O. can't be found", () => {
    expect(sheetRowForWriteback(job("q", 5, "GONE", "Old"), sheet, blank)).toBeNull();
  });

  it("puts a new app job on its blank row, or asks for a new row when that one is taken", () => {
    const fresh = { neverSynced: true, lastSyncFingerprint: null };
    expect(sheetRowForWriteback(job("n", 7, "N", "New job", fresh), sheet, blank)).toBe(7);
    expect(sheetRowForWriteback(job("n", 6, "N", "New job", fresh), sheet, blank)).toBe("new");
    expect(sheetRowForWriteback(job("n", null, "N", "New job", fresh), sheet, blank)).toBe("new");
  });

  it("does not overwrite another row that happens to share the new job's P.O. number", () => {
    expect(sheetRowForWriteback(job("n", 5, "A", "Phase 2", { neverSynced: true, lastSyncFingerprint: null }), sheet, blank)).toBe("new");
  });
});
