import type { getAdminClient } from "@/lib/fund-request-api";
import {
  collectAddBellMasterlistRows,
  type ParsedAddBellMasterlistRow,
} from "@/lib/po-masterlist-sheet-import";
import {
  loadAddBellMasterlistJobs,
  syncCatalogFromMasterlistJob,
} from "@/lib/po-masterlist-job-sync";
import {
  matchPoMasterlistJobs,
  sheetSourceFromParsedRow,
  toSheetMatchJob,
  toSheetMatchRow,
} from "@/lib/po-masterlist-sheet-match";
import {
  cancelPoMasterlistSheetWriteback,
  enqueuePoMasterlistSheetWriteback,
} from "@/lib/po-masterlist-sheet-writeback";
import {
  poMasterlistSheetRowFingerprint,
  poMasterlistSheetRowsEqual,
} from "@/lib/po-masterlist-sheet-row";
import type { PoMasterlistJob } from "@/types/po-masterlist";

export type PoMasterlistPullDecision =
  | "insert"
  | "update"
  | "skip_app_newer"
  | "skip_in_sync"
  | "skip_header";

export type PoMasterlistPullExistingJob = {
  id?: string;
  updated_at: string;
  sheet_synced_at: string | null;
};

const HEADER_LABELS = new Set([
  "P.O. NUMBER",
  "PO NUMBER",
  "P.O. NO.",
  "P.O. NO",
  "PROJECT TITLE",
  "PROJECT STATUS",
  "PAYMENT STATUS",
  "CLIENT",
]);

export function isPoMasterlistHeaderLikeRow(row: {
  poNumber?: string | null;
  projectTitle?: string | null;
  projectStatus?: string | null;
  paymentStatus?: string | null;
}): boolean {
  const values = [
    row.poNumber,
    row.projectTitle,
    row.projectStatus,
    row.paymentStatus,
  ]
    .map((value) => (value ?? "").trim().toUpperCase())
    .filter(Boolean);

  return values.some((value) => HEADER_LABELS.has(value));
}

export function decidePoMasterlistPullAction(args: {
  existing: PoMasterlistPullExistingJob | null;
  isHeaderRow: boolean;
  sheetMatchesApp?: boolean;
  sheetMatchesLastSync?: boolean;
  appMatchesLastSync?: boolean;
}): PoMasterlistPullDecision {
  if (args.isHeaderRow) return "skip_header";
  if (!args.existing) return "insert";
  if (args.sheetMatchesApp) return "skip_in_sync";

  // Never-synced app rows stay in the app until they are written to the sheet.
  if (!args.existing.sheet_synced_at) return "skip_app_newer";

  // Google Sheet is the source of truth. Copy it into the app unless we know
  // the sheet is unchanged and only the app moved.
  if (args.sheetMatchesLastSync === true) return "skip_app_newer";
  return "update";
}

function jobPayloadFromSheetRow(
  row: ParsedAddBellMasterlistRow,
  syncedAt: string
) {
  const fingerprint = poMasterlistSheetRowFingerprint(
    sheetSourceFromParsedRow(row)
  );
  return {
    po_number: row.poNumber,
    po_date: row.poDate,
    po_received_date: row.poReceivedDate,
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
    sheet_tab: row.sheetTab,
    sheet_row: row.sheetRow,
    sheet_synced_at: syncedAt,
    sheet_sync_error: null,
    sheet_sync_fingerprint: fingerprint,
    updated_at: syncedAt,
  };
}

export type PullPoMasterlistResult = {
  rowsRead: number;
  inserted: number;
  updated: number;
  skippedHeader: number;
  skippedAppNewer: number;
  skippedInSync: number;
  errors: number;
};

const WRITE_BATCH = 100;
const PARALLEL_WRITES = 10;

/** Let go of old row numbers first, so jobs can take their new rows without hitting the unique index. */
async function releaseSheetRows(admin: ReturnType<typeof getAdminClient>, jobIds: string[]) {
  for (let i = 0; i < jobIds.length; i += WRITE_BATCH) {
    const { error } = await admin
      .from("po_masterlist_jobs")
      .update({ sheet_row: null })
      .in("id", jobIds.slice(i, i + WRITE_BATCH));
    if (error) throw new Error(error.message);
  }
}

export async function pullPoMasterlistFromSheet(
  admin: ReturnType<typeof getAdminClient>
): Promise<PullPoMasterlistResult> {
  const rows = await collectAddBellMasterlistRows();
  const result: PullPoMasterlistResult = {
    rowsRead: rows.length,
    inserted: 0,
    updated: 0,
    skippedHeader: 0,
    skippedAppNewer: 0,
    skippedInSync: 0,
    errors: 0,
  };

  const jobs = await loadAddBellMasterlistJobs(admin);
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const jobByRow = new Map(
    [...matchPoMasterlistJobs(rows.map(toSheetMatchRow), jobs.map(toSheetMatchJob))].map(
      ([sheetRow, match]) => [sheetRow, jobById.get(match.id)!]
    )
  );

  const stillInSheet = new Set([...jobByRow.values()].map((job) => job.id));
  const usedRows = new Set(rows.map((row) => row.sheetRow));
  const moved = [...jobByRow].filter(([sheetRow, job]) => job.sheet_row !== sheetRow).map(([, job]) => job);
  // Not in the sheet (deleted there, or created here and not written yet) while another P.O. is on its row.
  const displaced = jobs.filter(
    (job) => !stillInSheet.has(job.id) && job.sheet_row != null && usedRows.has(job.sheet_row)
  );
  await releaseSheetRows(
    admin,
    [...moved, ...displaced].filter((job) => job.sheet_row != null).map((job) => job.id)
  );
  for (const job of displaced) {
    if (!job.sheet_synced_at) await enqueuePoMasterlistSheetWriteback(job.id, admin);
  }

  const inSyncPatches: { id: string; patch: Record<string, string | number | null> }[] = [];
  const syncedAt = new Date().toISOString();

  for (const row of rows) {
    const isHeaderRow = isPoMasterlistHeaderLikeRow({
      poNumber: row.poNumber,
      projectTitle: row.projectTitle,
      projectStatus: row.projectStatus,
      paymentStatus: row.paymentStatus,
    });
    const existing = jobByRow.get(row.sheetRow) ?? null;
    const sheetSource = sheetSourceFromParsedRow(row);
    const sheetMatchesApp = Boolean(
      existing && poMasterlistSheetRowsEqual(sheetSource, existing)
    );
    const sheetFingerprint = poMasterlistSheetRowFingerprint(sheetSource);
    const lastFingerprint = existing?.sheet_sync_fingerprint ?? null;
    const appFingerprint = existing
      ? poMasterlistSheetRowFingerprint(existing)
      : null;
    const action = decidePoMasterlistPullAction({
      existing,
      isHeaderRow,
      sheetMatchesApp,
      sheetMatchesLastSync:
        lastFingerprint != null
          ? sheetFingerprint === lastFingerprint
          : existing?.sheet_synced_at && !sheetMatchesApp
            ? false
            : undefined,
      appMatchesLastSync:
        lastFingerprint == null || appFingerprint == null
          ? undefined
          : appFingerprint === lastFingerprint,
    });

    if (action === "skip_header") {
      result.skippedHeader += 1;
      continue;
    }
    if (action === "skip_in_sync") {
      result.skippedInSync += 1;
      if (existing) {
        const patch: Record<string, string | number | null> = {};
        if (existing.sheet_row !== row.sheetRow) patch.sheet_row = row.sheetRow;
        if (existing.sheet_sync_error) patch.sheet_sync_error = null;
        if (existing.sheet_sync_fingerprint !== sheetFingerprint) {
          patch.sheet_sync_fingerprint = sheetFingerprint;
        }
        if (existing.updated_at > (existing.sheet_synced_at ?? "")) {
          patch.sheet_synced_at = existing.updated_at;
        }
        if (Object.keys(patch).length > 0) inSyncPatches.push({ id: existing.id, patch });
        if (!existing.project_id) {
          // An earlier sync saved the job but was cut off before linking its project.
          try {
            await syncCatalogFromMasterlistJob(admin, existing);
          } catch (err) {
            result.errors += 1;
            console.error("[po-masterlist-sheet-pull] project not linked", row.poNumber, err instanceof Error ? err.message : err);
          }
        }
      }
      continue;
    }
    if (action === "skip_app_newer") {
      result.skippedAppNewer += 1;
      if (existing?.id) {
        if (existing.sheet_row !== row.sheetRow) {
          inSyncPatches.push({ id: existing.id, patch: { sheet_row: row.sheetRow } });
        }
        await enqueuePoMasterlistSheetWriteback(existing.id, admin);
      }
      continue;
    }

    const payload = jobPayloadFromSheetRow(row, syncedAt);
    try {
      if (action === "insert") {
        const { data: created, error } = await admin
          .from("po_masterlist_jobs")
          .insert({ ...payload, created_at: syncedAt })
          .select("*")
          .single();
        if (error || !created) throw new Error(error?.message ?? "Insert failed");
        await syncCatalogFromMasterlistJob(
          admin,
          created as unknown as PoMasterlistJob
        );
        result.inserted += 1;
        continue;
      }

      if (!existing) continue;
      await cancelPoMasterlistSheetWriteback(existing.id, admin);
      const { data: updated, error } = await admin
        .from("po_masterlist_jobs")
        .update(payload)
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error || !updated) throw new Error(error?.message ?? "Update failed");
      await syncCatalogFromMasterlistJob(
        admin,
        updated as unknown as PoMasterlistJob
      );
      result.updated += 1;
    } catch (err) {
      result.errors += 1;
      console.error(
        "[po-masterlist-sheet-pull] row failed",
        row.sheetRow,
        row.poNumber,
        err instanceof Error ? err.message : err
      );
    }
  }

  for (let i = 0; i < inSyncPatches.length; i += PARALLEL_WRITES) {
    const outcomes = await Promise.all(
      inSyncPatches
        .slice(i, i + PARALLEL_WRITES)
        .map(({ id, patch }) => admin.from("po_masterlist_jobs").update(patch).eq("id", id))
    );
    for (const { error } of outcomes) {
      if (!error) continue;
      result.errors += 1;
      console.error("[po-masterlist-sheet-pull] row number not saved", error.message);
    }
  }

  return result;
}
