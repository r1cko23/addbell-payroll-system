"use client";

import { LoadError } from "@/components/ui/load-error";
import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parse } from "date-fns";
import { Search } from "lucide-react";
import { useProfile } from "@/lib/hooks/useProfile";
import { useSessionQuery } from "@/lib/hooks/useSessionQuery";
import { bustCache } from "@/lib/cache-client";
import { Card, CardContent } from "@/components/ui/card";
import { MetricCard } from "@/components/ui/metric-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { epPeriodNavButton } from "@/lib/employee-portal-ui";
import { Icon, IconSizes } from "@/components/ui/phosphor-icon";
import type { FundRequestRow } from "@/types/fund-request";
import {
  FUND_REQUEST_FORWARD_CUTOFF_WEEKS,
  formatFundRequestCutoffPeriod,
  fundRequestBelongsToApproverCutoff,
  getActiveFundRequestCutoffIndex,
  getFundRequestHistoryCutoffs,
  shouldShowFundRequestCutoffDeadlineTimeForPeriod,
} from "@/lib/fund-request-cutoff";
import type { WeeklyCutoffPeriod } from "@/utils/weekly";
import { FundRequestAllList } from "@/components/fund-request/FundRequestAllList";

type FundRequestAllRequestRow = FundRequestRow & {
  projects: { name: string; code: string } | null;
  vendors?: { name?: string | null } | null;
  employees?: { full_name?: string | null } | null;
};

type FundRequestAllRequestsProps = {
  detailHrefBase: string;
  requesterEmployeeId: string | null;
  requesterUserId?: string | null;
  requesterIsOperationsManager?: boolean;
};

function sumAmount(rows: FundRequestAllRequestRow[]): number {
  return rows.reduce((total, row) => total + Number(row.total_requested_amount ?? 0), 0);
}

function isActiveFundRequestInCutoff(row: FundRequestRow): boolean {
  if (row.rejected_at || row.status === "rejected") return false;
  return ["pending", "project_manager_approved", "purchasing_officer_approved"].includes(
    row.status
  );
}

type FundRequestListResponse = {
  rows: FundRequestAllRequestRow[];
  tab: string;
  cutoff_start: string;
};

export function FundRequestAllRequests({
  detailHrefBase,
  requesterEmployeeId,
  requesterUserId,
  requesterIsOperationsManager = false,
}: FundRequestAllRequestsProps) {
  const { profile } = useProfile();
  const userId = profile?.id ?? null;
  const [historyCutoffs, setHistoryCutoffs] = useState<WeeklyCutoffPeriod[]>([]);
  const [selectedCutoffIndex, setSelectedCutoffIndex] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const listCache = useMemo(() => {
    if (!userId) return null;
    const todayYmd = format(new Date(), "yyyy-MM-dd");
    const history = getFundRequestHistoryCutoffs(todayYmd, {
      forwardWeeks: FUND_REQUEST_FORWARD_CUTOFF_WEEKS,
    });
    if (!history) return null;
    const params = new URLSearchParams({
      tab: "all-requests",
      fetch_from: history.fetch_from,
      fetch_to: history.fetch_to,
      cutoff_start: "",
    });
    return {
      key: `fund-requests:all-requests:${userId}:${history.fetch_from}:${history.fetch_to}`,
      url: `/api/fund-requests/list?${params.toString()}`,
      history,
    };
  }, [userId]);

  const {
    data: listData,
    loading: listLoading,
    error: listError,
    refresh,
  } = useSessionQuery<FundRequestListResponse>(
    listCache?.key ?? null,
    listCache?.url ?? null,
    { enabled: !!listCache }
  );
  const loading = listLoading && !listData;

  useEffect(() => {
    const cutoffs = listCache?.history.cutoffs ?? [];
    if (cutoffs.length === 0) return;
    setHistoryCutoffs(cutoffs);
    setSelectedCutoffIndex(getActiveFundRequestCutoffIndex(cutoffs));
  }, [listCache?.history.cutoffs]);

  const rows = useMemo(() => {
    const loaded = listData?.rows ?? [];
    const cutoffs = listCache?.history.cutoffs ?? [];
    if (cutoffs.length === 0) return loaded;
    return loaded.filter((row) =>
      cutoffs.some((cutoff) =>
        fundRequestBelongsToApproverCutoff(row, cutoff, "admin")
      )
    );
  }, [listData?.rows, listCache?.history.cutoffs]);

  const selectedCutoff = historyCutoffs[selectedCutoffIndex] ?? null;

  const cutoffNavLabel = useMemo(() => {
    if (!selectedCutoff) return "";
    const start = parse(selectedCutoff.start_ymd, "yyyy-MM-dd", new Date());
    const end = parse(selectedCutoff.end_ymd, "yyyy-MM-dd", new Date());
    return formatFundRequestCutoffPeriod(start, end);
  }, [selectedCutoff]);

  const cutoffRows = useMemo(() => {
    if (!selectedCutoff) return rows;
    return rows.filter((row) =>
      fundRequestBelongsToApproverCutoff(row, selectedCutoff, "admin")
    );
  }, [rows, selectedCutoff]);

  const activeRows = useMemo(
    () => cutoffRows.filter(isActiveFundRequestInCutoff),
    [cutoffRows]
  );

  const canGoToOlderCutoff = selectedCutoffIndex < historyCutoffs.length - 1;
  const canGoToNewerCutoff = selectedCutoffIndex > 0;

  const handleRequestDeleted = useCallback(
    async (requestId: string) => {
      void requestId;
      await bustCache();
      await refresh({ force: true });
    },
    [refresh]
  );

  if (listError && !listData) {
    return (
      <Card>
        <LoadError what="the fund requests" onRetry={() => refresh({ force: true })} />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {historyCutoffs.length > 0 ? (
        <div className="space-y-1">
          <div className="flex items-center gap-2 rounded-lg border bg-card px-2 py-2 sm:px-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={epPeriodNavButton}
              disabled={!canGoToOlderCutoff || loading}
              onClick={() =>
                setSelectedCutoffIndex((index) =>
                  Math.min(index + 1, historyCutoffs.length - 1)
                )
              }
              aria-label="Previous cutoff"
            >
              <Icon name="CaretLeft" size={IconSizes.sm} />
            </Button>
            <p className="min-w-0 flex-1 text-center text-xs font-medium leading-tight text-foreground sm:text-sm">
              {cutoffNavLabel}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={epPeriodNavButton}
              disabled={!canGoToNewerCutoff || loading}
              onClick={() => setSelectedCutoffIndex((index) => Math.max(index - 1, 0))}
              aria-label="Next cutoff"
            >
              <Icon name="CaretRight" size={IconSizes.sm} />
            </Button>
          </div>
          <p className="text-center text-xs text-muted-foreground">
            Cutoff period: Friday – Thursday
            {selectedCutoff &&
            shouldShowFundRequestCutoffDeadlineTimeForPeriod(selectedCutoff.start_ymd)
              ? ", 10:00 AM Manila"
              : null}
          </p>
        </div>
      ) : null}

      <MetricCard
        label="Active requests this cutoff"
        value={loading ? "—" : String(activeRows.length)}
        meta={
          loading
            ? "Loading..."
            : activeRows.length === 0
              ? "No active requests"
              : activeRows.length === 1
                ? `₱${sumAmount(activeRows).toLocaleString()} total · 1 request in progress`
                : `₱${sumAmount(activeRows).toLocaleString()} total · ${activeRows.length} requests in progress`
        }
      />

      <Card className="border-border/80 bg-card/95">
        <div className="flex flex-col gap-4 border-b px-4 py-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by requester, purpose or project"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
              aria-label="Search all fund requests"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="min-h-11 w-full sm:min-h-9 sm:w-[220px]">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending (Operations Manager)</SelectItem>
              <SelectItem value="project_manager_approved">
                Pending (Purchasing Officer)
              </SelectItem>
              <SelectItem value="purchasing_officer_approved">
                Pending (Upper Management)
              </SelectItem>
              <SelectItem value="management_approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <CardContent className="p-0">
          <FundRequestAllList
              showRequester
            rows={cutoffRows}
            loading={loading}
            searchTerm={searchTerm}
            statusFilter={statusFilter}
            base={detailHrefBase}
            requesterEmployeeId={requesterEmployeeId}
            requesterUserId={requesterUserId}
            requesterIsOperationsManager={requesterIsOperationsManager}
            onRequestDeleted={handleRequestDeleted}
            emptyLabel="No fund requests filed in this cutoff."
            filteredEmptyLabel="No fund requests match your filters for this cutoff."
          />
        </CardContent>
      </Card>
    </div>
  );
}
