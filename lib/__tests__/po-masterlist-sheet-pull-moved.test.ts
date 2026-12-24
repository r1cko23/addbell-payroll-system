import { beforeEach, describe, expect, it, vi } from "vitest";

const { collect } = vi.hoisted(() => ({ collect: vi.fn() }));
vi.mock("@/lib/po-masterlist-sheet-import", async (orig) => ({
  ...(await orig<object>()),
  collectAddBellMasterlistRows: collect,
}));
vi.mock("@/lib/po-masterlist-job-sync", async (orig) => ({
  ...(await orig<object>()),
  syncCatalogFromMasterlistJob: vi.fn(),
}));

import { syncCatalogFromMasterlistJob } from "@/lib/po-masterlist-job-sync";
import { pullPoMasterlistFromSheet } from "@/lib/po-masterlist-sheet-pull";
import { poMasterlistSheetRowFingerprint } from "@/lib/po-masterlist-sheet-row";

type Row = Record<string, any>;
const blank = {
  po_date: null, po_received_date: null, po_amount: 1, client_name: "Acme", location: null, payment_terms: null,
  cari: null, cari_expiry: null, project_status: null, payment_status: null, invoice_numbers: null, general_remarks: null,
};
const dbJob = (n: number, sheetRow: number): Row => {
  const j: Row = { id: `job-${n}`, ...blank, po_number: `PO-${n}`, project_title: `Work ${n}`, project_id: `project-${n}` };
  return { ...j, sheet_tab: "ADD-BELL", sheet_row: sheetRow, updated_at: "2026-11-06", sheet_synced_at: "2026-11-06", sheet_sync_error: null, sheet_sync_fingerprint: poMasterlistSheetRowFingerprint(j as never) };
};
const sheetRow = (n: number, at: number, over: Row = {}) => ({
  sheetTab: "ADD-BELL", sheetRow: at, poNumber: `PO-${n}`, poDate: null, poReceivedDate: null, poAmount: 1, projectTitle: `Work ${n}`,
  clientName: "Acme", location: null, paymentTerms: null, cari: null, cariExpiry: null, projectStatus: null, paymentStatus: null,
  invoiceNumbers: null, generalRemarks: null, appProjectStatus: "active", ...over,
});

/** In-memory jobs table with the real unique (sheet_tab, sheet_row) rule and the API's 1,000-row page cap. */
function fakeAdmin(jobs: Row[]) {
  return {
    from: (table: string) => {
      let act = "select", payload: Row = {}, single = false, from = 0, to = 999;
      const tests: ((r: Row) => boolean)[] = [];
      const run = () => {
        if (table !== "po_masterlist_jobs") return { data: single ? null : [], error: null };
        const taken = (r: Row, self?: Row) => r.sheet_row != null && jobs.some((j) => j !== self && j.sheet_row === r.sheet_row);
        const dup = { data: null, error: { message: "duplicate key" } };
        if (act === "insert") {
          const made = { id: `new-${jobs.length}`, ...payload };
          if (taken(made)) return dup;
          jobs.push(made);
          return { data: made, error: null };
        }
        const hit = jobs.filter((j) => tests.every((t) => t(j)));
        if (act === "update") for (const j of hit) { if (taken({ ...j, ...payload }, j)) return dup; Object.assign(j, payload); }
        const page = hit.slice(from, Math.min(to + 1, from + 1000)).map((j) => ({ ...j }));
        return { data: single ? page[0] ?? null : page, error: null };
      };
      const q: Row = {
        select: () => q, order: () => q, limit: () => q, delete: () => q,
        range: (a: number, b: number) => ((from = a), (to = b), q),
        insert: (p: Row) => ((act = "insert"), (payload = p), q),
        update: (p: Row) => ((act = "update"), (payload = p), q),
        eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
        in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q),
        single: () => ((single = true), q), maybeSingle: () => ((single = true), q),
        then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
      };
      return q;
    },
  } as never;
}

describe("pulling a sheet whose rows moved", () => {
  beforeEach(() => collect.mockReset());

  it("keeps each job with its own P.O. and project, and adds only the new row", async () => {
    const jobs = [dbJob(1, 4), dbJob(2, 5), dbJob(3, 6)];
    collect.mockResolvedValue([sheetRow(1, 4), sheetRow(9, 5), sheetRow(2, 6), sheetRow(3, 7, { paymentStatus: "PAID" })]);

    const result = await pullPoMasterlistFromSheet(fakeAdmin(jobs));

    expect(result).toMatchObject({ inserted: 1, updated: 1, skippedInSync: 2, errors: 0 });
    expect(jobs.map((j) => [j.id, j.po_number, j.project_id, j.sheet_row])).toEqual([
      ["job-1", "PO-1", "project-1", 4],
      ["job-2", "PO-2", "project-2", 6],
      ["job-3", "PO-3", "project-3", 7],
      ["new-3", "PO-9", undefined, 5],
    ]);
    expect(jobs[2].payment_status).toBe("PAID");
  });

  it("keeps a job deleted from the sheet and frees its row for the P.O. now there", async () => {
    const jobs = [dbJob(1, 4), dbJob(2, 5)];
    collect.mockResolvedValue([sheetRow(2, 4)]);
    const result = await pullPoMasterlistFromSheet(fakeAdmin(jobs));
    expect(result.errors).toBe(0);
    expect(jobs.map((j) => [j.po_number, j.sheet_row])).toEqual([["PO-1", null], ["PO-2", 4]]);
  });

  it("links a job left without a project by an interrupted sync, and only that one", async () => {
    const jobs = [dbJob(1, 4), { ...dbJob(2, 5), project_id: null }];
    collect.mockResolvedValue([sheetRow(1, 4), sheetRow(2, 5)]);
    vi.mocked(syncCatalogFromMasterlistJob).mockClear();
    await pullPoMasterlistFromSheet(fakeAdmin(jobs));
    expect(vi.mocked(syncCatalogFromMasterlistJob).mock.calls.map(([, job]) => job.id)).toEqual(["job-2"]);
  });

  it("adds no duplicates once there are more than 1,000 jobs", async () => {
    const n = Array.from({ length: 1005 }, (_, i) => i);
    const jobs = n.map((i) => dbJob(i, i + 4));
    collect.mockResolvedValue(n.map((i) => sheetRow(i, i + 4)));
    const result = await pullPoMasterlistFromSheet(fakeAdmin(jobs));
    expect(result).toMatchObject({ inserted: 0, updated: 0, skippedInSync: 1005, errors: 0 });
  });
});
