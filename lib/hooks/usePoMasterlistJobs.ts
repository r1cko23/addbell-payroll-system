"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queries/query-keys";
import type { PoMasterlistJob } from "@/types/po-masterlist";
import type { PoMasterlistEditableColumn } from "@/lib/po-masterlist-column-acl";

export const PO_MASTERLIST_PAGE_SIZES = [20, 50, 100] as const;
export const PO_MASTERLIST_PAGE_SIZE = 50;
/** Default backtrack window for Projects year filter options. */
export const PO_MASTERLIST_MIN_YEAR = 2022;

export type PoMasterlistJobsFilterOptions = {
  clients: string[];
  years: number[];
};

export type PoMasterlistJobsListResponse = {
  jobs: PoMasterlistJob[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  filterOptions: PoMasterlistJobsFilterOptions;
  lastSyncedAt: string | null;
  syncErrorCount: number;
  canSyncSheet: boolean;
  editableColumns: PoMasterlistEditableColumn[];
  canCreate: boolean;
};

export type PoMasterlistJobFilters = {
  q?: string;
  project_statuses?: string[];
  payment_statuses?: string[];
  clients?: string[];
  years?: string[];
  page?: number;
  pageSize?: number;
};

async function fetchPoMasterlistJobs(
  filters: PoMasterlistJobFilters
): Promise<PoMasterlistJobsListResponse> {
  const page = filters.page && filters.page > 0 ? filters.page : 1;
  const pageSize =
    filters.pageSize && filters.pageSize > 0
      ? filters.pageSize
      : PO_MASTERLIST_PAGE_SIZE;

  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  for (const status of filters.project_statuses ?? []) {
    if (status.trim()) params.append("project_statuses", status.trim());
  }
  for (const status of filters.payment_statuses ?? []) {
    if (status.trim()) params.append("payment_statuses", status.trim());
  }
  for (const client of filters.clients ?? []) {
    if (client.trim()) params.append("clients", client.trim());
  }
  for (const year of filters.years ?? []) {
    if (year.trim()) params.append("years", year.trim());
  }

  const res = await fetch(`/api/po-masterlist/jobs?${params.toString()}`, {
    credentials: "include",
  });
  const json = (await res.json()) as PoMasterlistJobsListResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || "Failed to load masterlist jobs");
  }
  return {
    jobs: json.jobs ?? [],
    total: json.total ?? 0,
    page: json.page ?? page,
    pageSize: json.pageSize ?? pageSize,
    pageCount: json.pageCount ?? 1,
    filterOptions: {
      clients: json.filterOptions?.clients ?? [],
      years: json.filterOptions?.years ?? [],
    },
    editableColumns: json.editableColumns ?? [],
    canCreate: Boolean(json.canCreate),
    lastSyncedAt: json.lastSyncedAt ?? null,
    syncErrorCount: json.syncErrorCount ?? 0,
    canSyncSheet: Boolean(json.canSyncSheet),
  };
}

export const PO_MASTERLIST_PICKER_PAGE_SIZE = 20;

export function usePoMasterlistJobs(
  filters: PoMasterlistJobFilters = {},
  options?: { enabled?: boolean }
) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.poMasterlistJobs.list(filters),
    queryFn: () => fetchPoMasterlistJobs(filters),
    enabled: options?.enabled ?? true,
  });

  const invalidate = useCallback(() => {
    return queryClient.invalidateQueries({
      queryKey: queryKeys.poMasterlistJobs.all,
    });
  }, [queryClient]);

  return {
    jobs: query.data?.jobs ?? [],
    total: query.data?.total ?? 0,
    page: query.data?.page ?? filters.page ?? 1,
    pageSize: query.data?.pageSize ?? filters.pageSize ?? PO_MASTERLIST_PAGE_SIZE,
    pageCount: query.data?.pageCount ?? 1,
    filterOptions: query.data?.filterOptions ?? { clients: [], years: [] },
    lastSyncedAt: query.data?.lastSyncedAt ?? null,
    syncErrorCount: query.data?.syncErrorCount ?? 0,
    canSyncSheet: query.data?.canSyncSheet ?? false,
    editableColumns: query.data?.editableColumns ?? [],
    canCreate: query.data?.canCreate ?? false,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    invalidate,
  };
}

export async function patchPoMasterlistJob(
  id: string,
  fields: Partial<Record<PoMasterlistEditableColumn, unknown>>
): Promise<PoMasterlistJob> {
  const res = await fetch(`/api/po-masterlist/jobs/${id}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
  const json = (await res.json()) as {
    job?: PoMasterlistJob;
    error?: string;
    fields?: string[];
  };
  if (!res.ok) {
    const suffix = json.fields?.length ? ` (${json.fields.join(", ")})` : "";
    throw new Error((json.error || "Failed to update job") + suffix);
  }
  if (!json.job) throw new Error("Missing job in response");
  return json.job;
}

export async function createPoMasterlistJob(
  fields: Record<string, unknown>
): Promise<PoMasterlistJob> {
  const res = await fetch(`/api/po-masterlist/jobs`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
  const json = (await res.json()) as {
    job?: PoMasterlistJob;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || "Failed to create job");
  }
  if (!json.job) throw new Error("Missing job in response");
  return json.job;
}

export type PoMasterlistSheetPullResult = {
  inserted: number;
  updated: number;
  skippedHeader: number;
  skippedAppNewer: number;
  skippedInSync: number;
  errors: number;
  rowsRead: number;
};

let pullInFlight: Promise<PoMasterlistSheetPullResult> | null = null;

/** Sync from Google Sheets. Asking again while a sync runs joins it: two at once slow each other down. */
export function pullPoMasterlistSheet(): Promise<PoMasterlistSheetPullResult> {
  pullInFlight ??= requestPoMasterlistSheetPull().finally(() => {
    pullInFlight = null;
  });
  return pullInFlight;
}

async function requestPoMasterlistSheetPull(): Promise<PoMasterlistSheetPullResult> {
  const res = await fetch("/api/po-masterlist/sheet-pull", {
    method: "POST",
    credentials: "include",
  });
  const json = (await res.json()) as {
    error?: string;
    inserted?: number;
    updated?: number;
    skippedHeader?: number;
    skippedAppNewer?: number;
    skippedInSync?: number;
    errors?: number;
    rowsRead?: number;
  };
  if (!res.ok) {
    throw new Error(json.error || "Failed to sync from Google Sheets");
  }
  return {
    inserted: json.inserted ?? 0,
    updated: json.updated ?? 0,
    skippedHeader: json.skippedHeader ?? 0,
    skippedAppNewer: json.skippedAppNewer ?? 0,
    skippedInSync: json.skippedInSync ?? 0,
    errors: json.errors ?? 0,
    rowsRead: json.rowsRead ?? 0,
  };
}

export const PO_MASTERLIST_AUTO_PULL_INTERVAL_MS = 60_000;
export const PO_MASTERLIST_LAST_PULL_STORAGE_KEY =
  "po-masterlist-last-sheet-pull-ms";

export function shouldAutoPullPoMasterlistSheet(args: {
  canSyncSheet: boolean;
  lastPullAtMs: number | null;
  nowMs: number;
}): boolean {
  if (!args.canSyncSheet) return false;
  if (args.lastPullAtMs == null) return true;
  return args.nowMs - args.lastPullAtMs >= PO_MASTERLIST_AUTO_PULL_INTERVAL_MS;
}

/**
 * Keeps the page in step with the Google Sheet: checks on opening, when the tab is
 * looked at again, and every minute while it stays open. `onChanged` runs only when rows changed.
 */
export function usePoMasterlistSheetSync(args: {
  canSyncSheet: boolean;
  paused: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const [syncing, setSyncing] = useState(false);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(args);
  latest.current = args;

  const syncNow = useCallback(async () => {
    sessionStorage.setItem(PO_MASTERLIST_LAST_PULL_STORAGE_KEY, String(Date.now()));
    setSyncing(true);
    try {
      const result = await pullPoMasterlistSheet();
      if (result.inserted + result.updated > 0) await latest.current.onChanged();
      setCheckedAt(new Date());
      setError(null);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
      throw err;
    } finally {
      setSyncing(false);
    }
  }, []);

  const { canSyncSheet } = args;
  useEffect(() => {
    if (!canSyncSheet) return;
    const check = () => {
      if (document.hidden || latest.current.paused) return;
      const stored = Number(sessionStorage.getItem(PO_MASTERLIST_LAST_PULL_STORAGE_KEY));
      const lastPullAtMs = stored > 0 ? stored : null;
      if (!shouldAutoPullPoMasterlistSheet({ canSyncSheet, lastPullAtMs, nowMs: Date.now() })) return;
      syncNow().catch(() => {}); // shown on the page through `error`
    };
    check();
    const timer = setInterval(check, 5_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [canSyncSheet, syncNow]);

  return { syncing, checkedAt, error, syncNow };
}
