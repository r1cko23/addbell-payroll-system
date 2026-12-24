"use client";

import { LoadError } from "@/components/ui/load-error";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PortalPageHeader } from "@/components/portal/PortalPageHeader";
import { BodySmall, Caption } from "@/components/ui/typography";
import { HStack, VStack } from "@/components/ui/stack";
import { Icon, IconSizes } from "@/components/ui/phosphor-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatPHTime, formatTime12h } from "@/utils/format";

/** Punch timestamps arrive as UTC ISO strings; show them in Manila time with the date. */
function punchLabel(value?: string | null): string {
  if (!value) return "—";
  return value.includes("T") ? formatPHTime(value, "MMM d, h:mm a") : formatTime12h(value);
}
import {
  EpMobileBlock,
  EpDesktopBlock,
} from "@/components/employee-portal/EmployeePortalViewport";
import {
  epPageWrapper,
  epPageHeaderRow,
  epHeaderActions,
  epTouchButton,
  epCardInteractive,
} from "@/lib/employee-portal-ui";
import { useEmployeeSession } from "@/contexts/EmployeeSessionContext";
import { useSessionQuery } from "@/lib/hooks/useSessionQuery";
import {
  getWednesdayWeekStart,
  getWeeklyCutoffEnd,
  getNextWeeklyCutoff,
  getPreviousWeeklyCutoff,
  formatWeeklyCutoffPeriod,
} from "@/utils/bimonthly";

type TimesheetDay = {
  date: string;
  dayType?: string;
  regularHours?: number;
  overtimeHours?: number;
  nightDiffHours?: number;
  clockInTime?: string;
  clockOutTime?: string;
};

type TimesheetPayload = {
  period_start: string;
  period_end: string;
  source: "saved" | "live";
  timesheet_status: string;
  finalized_at: string | null;
  total_regular_hours: number;
  total_overtime_hours: number;
  total_night_diff_hours: number;
  days: TimesheetDay[];
};

const statusBadge: Record<string, string> = {
  finalized: "bg-success/15 text-success border-success/30",
  draft: "bg-muted text-foreground border-border",
  preview: "bg-info/15 text-info border-info/30",
};

export default function EmployeeMyTimesheetPage() {
  const { employee } = useEmployeeSession();
  const [weekStart, setWeekStart] = useState(() => getWednesdayWeekStart(new Date()));

  const weekEnd = useMemo(() => getWeeklyCutoffEnd(weekStart), [weekStart]);
  const periodStartStr = format(weekStart, "yyyy-MM-dd");
  const periodEndStr = format(weekEnd, "yyyy-MM-dd");
  const periodLabel = formatWeeklyCutoffPeriod(weekStart, weekEnd);

  const timesheetKey = `my-timesheet:${employee.id}:${periodStartStr}:${periodEndStr}`;
  const timesheetUrl = `/api/employee-portal/my-timesheet?employee_id=${encodeURIComponent(
    employee.id
  )}&period_start=${periodStartStr}&period_end=${periodEndStr}`;

  const { data, loading, error, refresh } = useSessionQuery<TimesheetPayload>(
    timesheetKey,
    timesheetUrl,
    { enabled: !!employee?.id }
  );

  useEffect(() => {
    if (error) {
      toast.error(error || "Failed to load timesheet");
    }
  }, [error]);

  const statusKey = data?.timesheet_status || "preview";
  const statusLabel =
    statusKey === "finalized"
      ? "Finalized"
      : statusKey === "draft"
        ? "Draft"
        : "Live preview";

  return (
    <div className="w-full py-1 sm:py-2">
      <div className={cn("mx-auto w-full max-w-6xl", epPageWrapper)}>
        <div className={epPageHeaderRow}>
          <PortalPageHeader
            title="My timesheet"
            description="Weekly attendance summary by cutoff period."
            className="min-w-0 flex-1 border-0 pb-0 sm:pb-0 md:pb-0 lg:pb-0"
          />
          <HStack gap="2" className={epHeaderActions}>
            <Button
              variant="outline"
              className={epTouchButton}
              onClick={() => setWeekStart(getPreviousWeeklyCutoff(weekStart))}
            >
              <Icon name="CaretLeft" size={IconSizes.sm} />
              Previous
            </Button>
            <Button
              variant="outline"
              className={epTouchButton}
              onClick={() => setWeekStart(getNextWeeklyCutoff(weekStart))}
            >
              Next
              <Icon name="CaretRight" size={IconSizes.sm} />
            </Button>
          </HStack>
        </div>

        <Card className={cn("border-border/80", epCardInteractive)}>
          <CardContent className="p-4 sm:p-5">
            <HStack justify="between" align="start" className="flex-wrap gap-3 mb-4">
              <VStack gap="1" align="start">
                <BodySmall className="font-semibold text-foreground">{periodLabel}</BodySmall>
              </VStack>
              {!loading && data && (
                <Badge variant="outline" className={statusBadge[statusKey] || statusBadge.preview}>
                  {statusLabel}
                  {data.source === "live" ? " · from punches" : ""}
                </Badge>
              )}
            </HStack>

            {loading ? (
              <VStack gap="2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </VStack>
            ) : error && !data ? (
              <LoadError what="your timesheet" note="Your punches are safe. Check your connection and try again." onRetry={() => refresh({ force: true })} />
            ) : !data || data.days.length === 0 ? (
              <BodySmall className="text-muted-foreground py-6 text-center">
                No attendance recorded for this week yet.
              </BodySmall>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 mb-4 text-center sm:max-w-md">
                  <div className="rounded-lg border bg-muted/40 p-2">
                    <Caption>Regular</Caption>
                    <p className="text-sm font-semibold tabular-nums">
                      {data.total_regular_hours.toFixed(2)}h
                    </p>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2">
                    <Caption>OT</Caption>
                    <p className="text-sm font-semibold tabular-nums">
                      {data.total_overtime_hours.toFixed(2)}h
                    </p>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2">
                    <Caption>Night diff</Caption>
                    <p className="text-sm font-semibold tabular-nums">
                      {data.total_night_diff_hours.toFixed(2)}h
                    </p>
                  </div>
                </div>

                <EpMobileBlock>
                  <div className="space-y-2">
                    {data.days.map((day) => (
                      <div
                        key={day.date}
                        className="rounded-lg border border-border/80 bg-card p-3"
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {format(parseISO(day.date), "EEE, MMM d")}
                          </span>
                          <span className="shrink-0 rounded border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold capitalize">
                            {(day.dayType || "regular").replace(/-/g, " ")}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="rounded-md border bg-muted/40 p-1.5">
                            <Caption>Reg</Caption>
                            <p className="font-semibold tabular-nums text-foreground">
                              {Number(day.regularHours || 0).toFixed(2)}
                            </p>
                          </div>
                          <div className="rounded-md border bg-muted/40 p-1.5">
                            <Caption>OT</Caption>
                            <p className="font-semibold tabular-nums text-foreground">
                              {Number(day.overtimeHours || 0).toFixed(2)}
                            </p>
                          </div>
                          <div className="rounded-md border bg-muted/40 p-1.5">
                            <Caption>ND</Caption>
                            <p className="font-semibold tabular-nums text-foreground">
                              {Number(day.nightDiffHours || 0).toFixed(2)}
                            </p>
                          </div>
                        </div>
                        {(day.clockInTime || day.clockOutTime) && (
                          <div className="mt-2 grid grid-cols-2 gap-x-3 text-xs text-muted-foreground">
                            <span>
                              <strong className="text-foreground">In:</strong>{" "}
                              {punchLabel(day.clockInTime)}
                            </span>
                            <span>
                              <strong className="text-foreground">Out:</strong>{" "}
                              {punchLabel(day.clockOutTime)}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </EpMobileBlock>

                <EpDesktopBlock>
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead className="text-right">Reg</TableHead>
                          <TableHead className="text-right">OT</TableHead>
                          <TableHead className="text-right">ND</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.days.map((day) => (
                          <TableRow key={day.date}>
                            <TableCell className="text-sm">{day.date}</TableCell>
                            <TableCell className="text-sm capitalize">
                              {(day.dayType || "regular").replace(/-/g, " ")}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-sm">
                              {Number(day.regularHours || 0).toFixed(2)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-sm">
                              {Number(day.overtimeHours || 0).toFixed(2)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-sm">
                              {Number(day.nightDiffHours || 0).toFixed(2)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </EpDesktopBlock>
              </>
            )}

            <Card className="mt-4 border-dashed bg-muted/30">
              <CardContent className="p-4">
                <BodySmall className="text-muted-foreground">
                  Hours look wrong or missing? File a{" "}
                  <Link
                    href="/employee-portal/failure-to-log"
                    className="text-primary font-medium underline-offset-4 hover:underline"
                  >
                    Failure to log
                  </Link>{" "}
                  request so HR can correct your cutoff.
                </BodySmall>
              </CardContent>
            </Card>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
