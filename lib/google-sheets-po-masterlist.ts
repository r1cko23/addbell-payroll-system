/**
 * Google Sheets client for the client P.O. masterlist workbook.
 * Kept separate from billing invoice lookup (which stays spreadsheets.readonly).
 */

import { google } from "googleapis";
import {
  PO_MASTERLIST_SHEET_RANGE_COLUMNS,
  buildPoMasterlistSheetBatchValueRanges,
} from "@/lib/po-masterlist-sheet-row";
import { recordGoogleSpreadsheetValuesUpdateCall } from "@/lib/platform-runtime-metrics";

/** The "ATSI" tab (once named "ADD-BELL"). Its ID stays the same when someone renames it. */
const PO_MASTERLIST_TAB_ID = 713106972;
const WRITE_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

let masterlistSheetsClient: ReturnType<typeof google.sheets> | null = null;

function getMasterlistSheetsClient() {
  if (masterlistSheetsClient) return masterlistSheetsClient;

  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(
    /\\n/g,
    "\n"
  );

  if (!clientEmail || !privateKey) {
    throw new Error(
      "Google Sheets is not configured. Set GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY."
    );
  }

  const auth = new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: [WRITE_SCOPE],
  });

  masterlistSheetsClient = google.sheets({ version: "v4", auth });
  return masterlistSheetsClient;
}

export function getPoMasterlistSpreadsheetId(): string | null {
  return process.env.GOOGLE_SHEETS_PO_MASTERLIST_SPREADSHEET_ID?.trim() || null;
}

export function isPoMasterlistSheetWritebackConfigured(): boolean {
  return Boolean(
    getPoMasterlistSpreadsheetId() &&
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
      process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim()
  );
}

function requirePoMasterlistSpreadsheetId(): string {
  const spreadsheetId = getPoMasterlistSpreadsheetId();
  if (!spreadsheetId) {
    throw new Error(
      "Google Sheets P.O. masterlist is not configured. Set GOOGLE_SHEETS_PO_MASTERLIST_SPREADSHEET_ID."
    );
  }
  return spreadsheetId;
}

async function getPoMasterlistTabName(spreadsheetId: string): Promise<string> {
  const { data } = await getMasterlistSheetsClient().spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title)",
  });
  const title = data.sheets?.find((s) => s.properties?.sheetId === PO_MASTERLIST_TAB_ID)?.properties?.title;
  if (!title) {
    throw new Error("The P.O. masterlist tab was deleted from the Google Sheet, so the app can't sync with it.");
  }
  return title;
}

/** Every cell of the masterlist tab, columns A to N, as shown in the sheet. */
export async function readPoMasterlistSheetValues(): Promise<string[][]> {
  const spreadsheetId = requirePoMasterlistSpreadsheetId();
  const tab = await getPoMasterlistTabName(spreadsheetId);
  const { data } = await getMasterlistSheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: `'${tab.replace(/'/g, "''")}'!${PO_MASTERLIST_SHEET_RANGE_COLUMNS}`,
    majorDimension: "ROWS",
  });
  return (data.values ?? []) as string[][];
}

export type PoMasterlistSheetRowWrite = {
  sheetRow: number;
  values: string[];
};

function assertPoMasterlistSheetRowWrite(params: PoMasterlistSheetRowWrite): {
  sheetRow: number;
  values: string[];
} {
  if (!Number.isFinite(params.sheetRow) || params.sheetRow < 1) {
    throw new Error("sheetRow must be a 1-based row index.");
  }
  if (params.values.length === 0) {
    throw new Error("values must include at least one cell.");
  }
  return { sheetRow: params.sheetRow, values: params.values };
}

/**
 * Push one or more full masterlist rows (A:N) in a single Sheets write request.
 * Caller must already have committed the jobs in Postgres.
 */
export async function updatePoMasterlistSheetRows(
  rows: PoMasterlistSheetRowWrite[]
): Promise<void> {
  if (rows.length === 0) return;

  const spreadsheetId = requirePoMasterlistSpreadsheetId();
  const normalized = rows.map(assertPoMasterlistSheetRowWrite);
  const sheets = getMasterlistSheetsClient();
  const sheetTab = await getPoMasterlistTabName(spreadsheetId);

  recordGoogleSpreadsheetValuesUpdateCall();
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data: buildPoMasterlistSheetBatchValueRanges(
        normalized.map((row) => ({ sheetTab, ...row }))
      ),
    },
  });
}

/**
 * Push one full masterlist row (A:N) to a known sheet row.
 * Caller must already have committed the job in Postgres.
 */
export async function updatePoMasterlistSheetRow(
  params: PoMasterlistSheetRowWrite
): Promise<void> {
  await updatePoMasterlistSheetRows([params]);
}

export function getPoMasterlistSheetValueRangeLabel(): string {
  return PO_MASTERLIST_SHEET_RANGE_COLUMNS;
}
