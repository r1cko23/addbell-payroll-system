/**
 * Pairs masterlist sheet rows with app jobs by what they are, not by row number:
 * people insert and delete rows in the Google Sheet, which shifts every row below.
 */

import type { ParsedAddBellMasterlistRow } from "@/lib/po-masterlist-sheet-import";
import { poMasterlistSheetRowFingerprint } from "@/lib/po-masterlist-sheet-row";
import type { PoMasterlistJob, PoMasterlistSheetRowSource } from "@/types/po-masterlist";

export type SheetMatchRow = {
  sheetRow: number;
  poNumber: string;
  projectTitle: string | null;
  fingerprint: string;
};

export type SheetMatchJob = {
  id: string;
  sheetRow: number | null;
  poNumber: string;
  projectTitle: string | null;
  /** The job as it is in the app now. */
  fingerprint: string;
  /** The job as it was in the sheet at the last sync. */
  lastSyncFingerprint: string | null;
  neverSynced: boolean;
};

export function sheetSourceFromParsedRow(
  row: ParsedAddBellMasterlistRow
): PoMasterlistSheetRowSource {
  return {
    po_date: row.poDate,
    po_received_date: row.poReceivedDate,
    po_number: row.poNumber,
    po_amount: row.poAmount,
    project_title: row.projectTitle,
    client_name: row.clientName,
    location: row.location,
    payment_terms: row.paymentTerms,
    cari: row.cari,
    cari_expiry: row.cariExpiry,
    project_status: row.projectStatus,
    payment_status: row.paymentStatus,
    invoice_numbers: row.invoiceNumbers,
    general_remarks: row.generalRemarks,
  };
}

export function toSheetMatchRow(row: ParsedAddBellMasterlistRow): SheetMatchRow {
  return {
    sheetRow: row.sheetRow,
    poNumber: row.poNumber,
    projectTitle: row.projectTitle,
    fingerprint: poMasterlistSheetRowFingerprint(sheetSourceFromParsedRow(row)),
  };
}

export function toSheetMatchJob(job: PoMasterlistJob): SheetMatchJob {
  return {
    id: job.id,
    sheetRow: job.sheet_row,
    poNumber: job.po_number,
    projectTitle: job.project_title,
    fingerprint: poMasterlistSheetRowFingerprint(job),
    lastSyncFingerprint: job.sheet_sync_fingerprint,
    neverSynced: !job.sheet_synced_at,
  };
}

const key = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim().toUpperCase();
const samePo = (row: SheetMatchRow, job: SheetMatchJob) => key(row.poNumber) === key(job.poNumber);
const sameTitle = (row: SheetMatchRow, job: SheetMatchJob) => key(row.projectTitle) === key(job.projectTitle);
const sameRow = (row: SheetMatchRow, job: SheetMatchJob) => row.sheetRow === job.sheetRow;

/** Surest match first. Each pass takes only rows and jobs the earlier passes left. */
const PASSES: {
  rowKey: (row: SheetMatchRow) => string | null;
  jobKey: (job: SheetMatchJob) => string | null;
}[] = [
  { rowKey: (r) => `${r.sheetRow}|${r.fingerprint}`, jobKey: (j) => `${j.sheetRow}|${j.fingerprint}` },
  { rowKey: (r) => r.fingerprint, jobKey: (j) => j.lastSyncFingerprint },
  { rowKey: (r) => r.fingerprint, jobKey: (j) => j.fingerprint },
  { rowKey: (r) => `${key(r.poNumber)}|${key(r.projectTitle)}`, jobKey: (j) => `${key(j.poNumber)}|${key(j.projectTitle)}` },
  { rowKey: (r) => `${key(r.poNumber)}|${r.sheetRow}`, jobKey: (j) => `${key(j.poNumber)}|${j.sheetRow}` },
  { rowKey: (r) => key(r.poNumber), jobKey: (j) => key(j.poNumber) },
  // The P.O. number itself was corrected in the sheet: same row, same title.
  { rowKey: (r) => `${r.sheetRow}|${key(r.projectTitle)}`, jobKey: (j) => `${j.sheetRow}|${key(j.projectTitle)}` },
];

/** Sheet row number → job. Rows not in the map are new; jobs not in it are no longer in the sheet. */
export function matchPoMasterlistJobs<J extends SheetMatchJob>(rows: SheetMatchRow[], jobs: J[]): Map<number, J> {
  const matched = new Map<number, J>();
  let openRows = [...rows].sort((a, b) => a.sheetRow - b.sheetRow);
  let openJobs = [...jobs].sort((a, b) => (a.sheetRow ?? Infinity) - (b.sheetRow ?? Infinity));

  for (const { rowKey, jobKey } of PASSES) {
    const waiting = new Map<string, J[]>();
    for (const job of openJobs) {
      const k = jobKey(job);
      if (k) waiting.set(k, [...(waiting.get(k) ?? []), job]);
    }
    const used = new Set<J>();
    openRows = openRows.filter((row) => {
      const job = waiting.get(rowKey(row) ?? "")?.shift();
      if (!job) return true;
      matched.set(row.sheetRow, job);
      used.add(job);
      return false;
    });
    openJobs = openJobs.filter((job) => !used.has(job));
  }
  return matched;
}

/**
 * Where to write an app edit: a row number, "new" for a fresh row at the bottom,
 * or null when the job's row can't be told for sure, so nothing gets overwritten.
 */
export function sheetRowForWriteback(
  job: SheetMatchJob,
  rows: SheetMatchRow[],
  isBlankRow: (sheetRow: number) => boolean
): number | "new" | null {
  const alreadyThere = rows.filter((row) => row.fingerprint === job.fingerprint);
  const own = alreadyThere.find((row) => sameRow(row, job)) ?? alreadyThere[0];

  if (job.neverSynced) {
    if (own) return own.sheetRow;
    return job.sheetRow != null && isBlankRow(job.sheetRow) ? job.sheetRow : "new";
  }

  const asLastSynced = rows.filter((row) => row.fingerprint === job.lastSyncFingerprint);
  const last = asLastSynced.find((row) => sameRow(row, job)) ?? (asLastSynced.length === 1 ? asLastSynced[0] : undefined);
  if (last) return last.sheetRow;
  if (own) return own.sheetRow;

  const withPo = rows.filter((row) => samePo(row, job));
  if (withPo.length === 1) return withPo[0].sheetRow;
  return withPo.find((row) => sameRow(row, job) && sameTitle(row, job))?.sheetRow ?? null;
}
