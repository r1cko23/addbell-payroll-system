"use client";

import { PendingOtherWeeks } from "@/components/approval/PendingOtherWeeks";
import { writeApprovedFtlPunches } from "@/lib/ftl-approval-punches";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useUserRole } from "@/lib/hooks/useUserRole";
import { useSessionQuery } from "@/lib/hooks/useSessionQuery";
import { bustCache } from "@/lib/cache-client";
import { FREE_TIER_POLL_EPOCH_MS } from "@/lib/cache-epoch-client";
import { isOvertimeGroupQueueApproverRole } from "@/lib/user-roles";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CardSection } from "@/components/ui/card-section";
import { H3, BodySmall, Caption } from "@/components/ui/typography";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { dbPageWrapper, dbPeriodNavButton, dbPeriodNavRow, dbHeaderButton, dbToolbarActions, dbDialogContent, dbDialogFooter } from "@/lib/dashboard-ui";
import { HStack, VStack } from "@/components/ui/stack";
import { Icon, IconSizes } from "@/components/ui/phosphor-icon";
import { toast } from "sonner";
import { formatPHTime, formatTime12h } from "@/utils/format";
import { format, startOfWeek, endOfWeek, addWeeks, subWeeks } from "date-fns";
import { EmployeeAvatar } from "@/components/EmployeeAvatar";
import { EmployeeSearchSelect } from "@/components/EmployeeSearchSelect";
import { MetricCard } from "@/components/ui/metric-card";
import {
  canDedicatedApproverActOnEmployeeRequest,
  employeeIdsForDedicatedApprover,
  hasDedicatedFirstApprover,
  isDedicatedFirstApproverUser,
  passesDedicatedApproverRequestFilter,
} from "@/lib/dedicated-employee-approver-routing";
import {
  filterFtlRequestsByStatus,
  shouldApplyServerStatusFilter,
} from "@/lib/approval-status-filter";
import {
  FINAL_HR_APPROVER_ID,
  isFinalHrApprover,
  normalizeGroupName,
} from "@/lib/requestApprovalRouting";
import {
  approvalQueueUrlWithRequest,
  isUserApproverForOvertimeGroup,
} from "@/lib/manager-approval-queue";
import {
  canHrViewFtlRequest,
  canOperationsManagerViewFtlRequest,
  ftlRequestInHrQueue,
  ftlRequestInOperationsManagerQueue,
} from "@/lib/approval-queue-visibility";
import { normalizeApprovedFtlClockPair } from "@/lib/ftl-ot-synthesis";
import { } from "@/lib/timeEntries";
import { ftlToApprovalFields } from "@/lib/dual-approval-display";
import { RequestApprovalLabels } from "@/components/approval/RequestApprovalLabels";
import { fetchApproverNameMap } from "@/lib/load-approver-names";
import {
  approvalQueueCardHeaderMeta,
  approvalQueueCardHeaderRow,
  approvalQueueStatusBadge,
} from "@/lib/approval-queue-card-ui";
import {
  approvalApprovedStatusBadgeClass,
  approvalCancelledStatusBadgeClass,
  approvalPendingStatusBadgeClass,
  approvalRejectedStatusBadgeClass,
} from "@/lib/approval-status-badge";
import { cn } from "@/lib/utils";

interface FailureToLog {
  id: string;
  employee_id: string;
  time_entry_id: string | null;
  missed_date: string | null;
  actual_clock_in_time: string | null;
  actual_clock_out_time: string | null;
  entry_type: "in" | "out" | "both";
  manual_notes: string | null;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  rejection_reason: string | null;
  account_manager_id: string | null;
  approved_by: string | null;
  approved_at: string | null;
  updated_at: string | null;
  created_at: string;
  employees: {
    employee_id: string;
    full_name: string;
    profile_picture_url?: string | null;
  };
  time_clock_entries?: {
    clock_in_time: string;
    clock_out_time: string | null;
  };
}

type FtlApprovalListResponse = {
  requests: FailureToLog[];
  date_from: string;
  date_to: string;
};

type ViewerFtlStatus = "pending" | "approved" | "rejected";

type EmployeeFilterOption = {
  id: string;
  employee_id: string;
  full_name: string;
  last_name?: string | null;
  first_name?: string | null;
};

export default function FailureToLogApprovalPage() {
  const supabase = createClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const closeRequestModal = () => {
    setSelectedRequest(null);
    setRejectionReason("");
    if (
      !searchParams.get("requestId") &&
      searchParams.get("focus") !== "1"
    ) {
      return;
    }
    router.replace(
      approvalQueueUrlWithRequest(pathname, searchParams, null),
      { scroll: false }
    );
  };

  const openRequestModal = (request: FailureToLog) => {
    setSelectedRequest(request);
    if (searchParams.get("requestId") === request.id) return;
    router.replace(
      approvalQueueUrlWithRequest(pathname, searchParams, request.id),
      { scroll: false }
    );
  };
  const { isAdmin, isManagement, role, isHR, isOvertimeGroupQueueApprover, loading: roleLoading } = useUserRole();
  const normalizedRole = (role || "").trim().toLowerCase();
  const canManageFailureToLog =
    isManagement ||
    isHR ||
    isOvertimeGroupQueueApprover;

  const canActOnFailureToLog = canManageFailureToLog;

  // All hooks must be declared before any conditional returns
  const [requests, setRequests] = useState<FailureToLog[]>([]);
  const [employees, setEmployees] = useState<EmployeeFilterOption[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedEmployee, setSelectedEmployee] = useState<string>("all");
  const [selectedWeek, setSelectedWeek] = useState(new Date());
  const [groupsFailed, setGroupsFailed] = useState(false);
  // A link opens its request once; without this, changing the week jumps back to it.
  const linkedRequest = useRef<{ id: string; opened: boolean } | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<FailureToLog | null>(
    null
  );
  const [rejectionReason, setRejectionReason] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [employeeGroupNameByEmployeeId, setEmployeeGroupNameByEmployeeId] =
    useState<Record<string, string>>({});
  const [groupApproverIdByGroupName, setGroupApproverIdByGroupName] = useState<
    Record<string, string>
  >({});
  const [approverNames, setApproverNames] = useState<Record<string, string>>(
    {}
  );

  const getRequestGroupName = (request: FailureToLog): string | null =>
    employeeGroupNameByEmployeeId[request.employee_id] || null;

  const isUserApproverForGroup = (
    userId: string | null | undefined,
    groupName?: string | null
  ): boolean =>
    isUserApproverForOvertimeGroup(userId, groupName, groupApproverIdByGroupName);

  const isManagerStagePending = (request: FailureToLog): boolean =>
    request.status === "pending" && !request.account_manager_id;

  const isHrStagePending = (request: FailureToLog): boolean =>
    request.status === "pending" && Boolean(request.account_manager_id);

  const canCurrentUserActOnRequest = (request: FailureToLog): boolean => {
    if (request.status !== "pending") return false;
    if (!currentUserId) return false;

    if (hasDedicatedFirstApprover(request.employee_id)) {
      return canDedicatedApproverActOnEmployeeRequest(
        currentUserId,
        request.employee_id
      );
    }

    if (isDedicatedFirstApproverUser(currentUserId)) {
      return false;
    }

    if (isManagement) return true;

    const managerStage = isManagerStagePending(request);
    const skipManagerStageForHr =
      isHR &&
      isFinalHrApprover(currentUserId) &&
      managerStage &&
      isUserApproverForGroup(currentUserId, getRequestGroupName(request));

    // Upper management can only approve the groups where they are the first approver.
    if (normalizedRole === "upper_management") {
      return (
        managerStage &&
        isUserApproverForGroup(currentUserId, getRequestGroupName(request))
      );
    }

    if (isOvertimeGroupQueueApproverRole(normalizedRole) && managerStage) {
      return isUserApproverForGroup(currentUserId, getRequestGroupName(request));
    }

    if (isHR) {
      if (isHrStagePending(request)) return isFinalHrApprover(currentUserId);
      // HR skip: if HR is the first approver for the group, manager-stage is skipped.
      return skipManagerStageForHr;
    }

    return false;
  };

  const isFirstApproverDashboardView =
    isOvertimeGroupQueueApproverRole(normalizedRole) ||
    normalizedRole === "upper_management";

  const getViewerStatus = (request: FailureToLog): ViewerFtlStatus => {
    if (request.status === "approved" || request.status === "rejected") {
      return request.status;
    }
    if (!isFirstApproverDashboardView) return "pending";
    const endorsedToHr = Boolean(request.account_manager_id);
    if (
      endorsedToHr &&
      isUserApproverForGroup(currentUserId, getRequestGroupName(request))
    ) {
      return "approved";
    }
    return "pending";
  };

  // HR users also have approver permissions, so they can access this page

  const weekStart = startOfWeek(selectedWeek, { weekStartsOn: 1 }); // Monday
  const weekEnd = endOfWeek(selectedWeek, { weekStartsOn: 1 }); // Sunday
  const weekStartStr = format(weekStart, "yyyy-MM-dd");
  const weekEndStr = format(weekEnd, "yyyy-MM-dd");
  const safeFormat = (value: string | null | undefined, fmt: string) =>
    value ? formatPHTime(value, fmt) : "—";

  const ftlServerStatus = shouldApplyServerStatusFilter(statusFilter, {
    isHR,
    isFirstApproverDashboardView,
    queueKind: "ftl",
  })
    ? statusFilter
    : "all";

  const ftlListKey =
    currentUserId && canManageFailureToLog
      ? `ftl-approval:${currentUserId}:${weekStartStr}:${weekEndStr}:${ftlServerStatus}:${selectedEmployee}`
      : null;
  const ftlListUrl = ftlListKey
    ? `/api/failure-to-log-approval?date_from=${weekStartStr}&date_to=${weekEndStr}&status=${encodeURIComponent(
        ftlServerStatus
      )}&employee_id=${encodeURIComponent(selectedEmployee)}`
    : null;

  const {
    data: ftlListData,
    loading: ftlQueryLoading,
    error: ftlError,
    refresh: refreshFtlList,
  } = useSessionQuery<FtlApprovalListResponse>(ftlListKey, ftlListUrl, {
    enabled: Boolean(ftlListKey),
    pollEpochMs: FREE_TIER_POLL_EPOCH_MS,
  });

  const loading = ftlQueryLoading && !ftlListData;

  // Everything still pending, whatever the week on screen.
  const {
    data: waitingData,
    error: waitingError,
    refresh: refreshWaiting,
  } = useSessionQuery<FtlApprovalListResponse>(
    currentUserId && canManageFailureToLog ? `ftl-approval-waiting:${currentUserId}` : null,
    "/api/failure-to-log-approval?date_from=2000-01-01&date_to=2999-12-31&status=pending",
    { enabled: Boolean(currentUserId && canManageFailureToLog), pollEpochMs: FREE_TIER_POLL_EPOCH_MS }
  );

  useEffect(() => {
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setCurrentUserId(user?.id || null);
    })();
  }, [supabase]);

  const statusStyles: Record<FailureToLog["status"], string> = {
    pending: approvalPendingStatusBadgeClass,
    approved: approvalApprovedStatusBadgeClass,
    rejected: approvalRejectedStatusBadgeClass,
    cancelled: approvalCancelledStatusBadgeClass,
  };

  const getWorkflowStep = (request: FailureToLog): 1 | 2 | 3 => {
    if (request.status === "approved" || request.status === "rejected") return 3;
    if (isHrStagePending(request)) return 2;
    // HR skip: if HR is the first approver for the group, manager-stage is skipped.
    if (
      currentUserId &&
      isManagerStagePending(request) &&
      isUserApproverForGroup(currentUserId, getRequestGroupName(request)) &&
      ((isHR && isFinalHrApprover(currentUserId)) ||
        normalizedRole === "upper_management")
    ) {
      return 2;
    }
    return 1;
  };

  useEffect(() => {
    if (canManageFailureToLog) {
      loadEmployees();
    }
  }, [
    canManageFailureToLog,
    isAdmin,
    isHR,
    normalizedRole,
    currentUserId,
    employeeGroupNameByEmployeeId,
  ]);

  useEffect(() => {
    if (canManageFailureToLog) {
      void loadEmployeeGroupMap();
    }
  }, [canManageFailureToLog]);

  async function loadEmployeeGroupMap() {
    const employeesRes = await supabase
      .from("employees")
      .select("id, employee_id, overtime_group_id");
    let groupsRes = await supabase
      .from("overtime_groups")
      .select("id, name, approver_id");
    if (groupsRes.error) {
      // Fallback for environments where approver_id column is not present yet.
      groupsRes = await supabase.from("overtime_groups").select("id, name");
    }

    setGroupsFailed(Boolean(employeesRes.error || groupsRes.error));
    if (employeesRes.error || groupsRes.error) {
      setEmployeeGroupNameByEmployeeId({});
      return;
    }

    const groupNameById: Record<string, string> = {};
    const approverByGroupName: Record<string, string> = {};
    (groupsRes.data || []).forEach((g: any) => {
      groupNameById[g.id] = g.name;
      const normalized = normalizeGroupName(g.name);
      const forcedHrFirstApprover =
        normalized === "hr laguna" || normalized === "laguna hr";
      const effectiveApproverId = forcedHrFirstApprover
        ? FINAL_HR_APPROVER_ID
        : g.approver_id;
      if (g.name && effectiveApproverId) {
        approverByGroupName[g.name] = effectiveApproverId;
        approverByGroupName[String(g.name).trim().toLowerCase()] = effectiveApproverId;
        approverByGroupName[normalized] = effectiveApproverId;
      }
    });

    const map: Record<string, string> = {};
    (employeesRes.data || []).forEach((emp: any) => {
      if (emp.overtime_group_id && groupNameById[emp.overtime_group_id]) {
        // overtime_requests/failure_to_log.employee_id may be either employees.employee_id
        // or employees.id (UUID), depending on how the row was created.
        map[emp.employee_id] = groupNameById[emp.overtime_group_id];
        map[emp.id] = groupNameById[emp.overtime_group_id];
      }
    });
    setEmployeeGroupNameByEmployeeId(map);
    setGroupApproverIdByGroupName(approverByGroupName);
  }

  async function loadEmployees() {
    if (!canManageFailureToLog) {
      setEmployees([]);
      return;
    }
    let data: any[] | null = null;
    const withPosition = await supabase
      .from("employees")
      .select("id, employee_id, full_name, last_name, first_name")
      .order("last_name", { ascending: true, nullsFirst: false })
      .order("first_name", { ascending: true, nullsFirst: false });

    if (withPosition.error) {
      console.warn(
        "Failed to load employees with position join, retrying basic employee list:",
        withPosition.error
      );
      const basic = await supabase
        .from("employees")
        .select("id, employee_id, full_name, last_name, first_name")
        .order("last_name", { ascending: true, nullsFirst: false })
        .order("first_name", { ascending: true, nullsFirst: false });
      if (basic.error) {
        console.error("Failed to load employees", basic.error);
        return;
      }
      data = basic.data as any[] | null;
    } else {
      data = withPosition.data as any[] | null;
    }

    const filteredEmployees = (data || []).filter((employee: any) => {
      if (isDedicatedFirstApproverUser(currentUserId)) {
        return employeeIdsForDedicatedApprover(currentUserId).includes(employee.id);
      }
      if (hasDedicatedFirstApprover(employee.id) && !isAdmin) {
        return false;
      }
      if (isManagement) return true;
      if (isOvertimeGroupQueueApproverRole(normalizedRole)) {
        return isUserApproverForGroup(
          currentUserId,
          employeeGroupNameByEmployeeId[employee.employee_id]
        );
      }
      if (isHR) {
        return isFinalHrApprover(currentUserId);
      }
      return false;
    });

    setEmployees(filteredEmployees);
  }

  useEffect(() => {
    const status = searchParams.get("status");
    if (status) {
      setStatusFilter(status);
      return;
    }
    if (isOvertimeGroupQueueApprover || isHR) setStatusFilter("pending");
  }, [searchParams, isOvertimeGroupQueueApprover, isHR]);

  useEffect(() => {
    if (loading) return;
    if (
      !isFirstApproverDashboardView &&
      !isHR &&
      !isOvertimeGroupQueueApproverRole(normalizedRole)
    ) {
      return;
    }

    const requestId = searchParams.get("requestId");
    if (requestId) {
      const linked = linkedRequest.current?.id === requestId ? linkedRequest.current : null;
      if (linked?.opened) return;
      const match = requests.find((r) => r.id === requestId);
      if (match) {
        linkedRequest.current = { id: requestId, opened: true };
        setSelectedRequest(match);
        return;
      }
      if (linked) return;
      void (async () => {
        const { data, error } = await supabase
          .from("failure_to_log")
          .select("*")
          .eq("id", requestId)
          .maybeSingle();
        if (!error && data) {
          linkedRequest.current = { id: requestId, opened: false };
          setSelectedRequest(data as FailureToLog);
          if (data.missed_date) {
            setSelectedWeek(new Date(data.missed_date));
          }
        }
      })();
      return;
    }

    if (searchParams.get("focus") !== "1") return;

    const firstActionable = requests.find((r) => {
      const groupName = getRequestGroupName(r);
      if (isOvertimeGroupQueueApproverRole(normalizedRole)) {
        return (
          ftlRequestInOperationsManagerQueue(
            r,
            currentUserId,
            groupName,
            groupApproverIdByGroupName
          ) && canCurrentUserActOnRequest(r)
        );
      }
      if (isHR) {
        return (
          ftlRequestInHrQueue(r, currentUserId, groupName, groupApproverIdByGroupName) &&
          canCurrentUserActOnRequest(r)
        );
      }
      return getViewerStatus(r) === "pending" && canCurrentUserActOnRequest(r);
    });
    if (firstActionable) setSelectedRequest(firstActionable);
  }, [
    loading,
    requests,
    searchParams,
    isFirstApproverDashboardView,
    currentUserId,
    employeeGroupNameByEmployeeId,
  ]);

  useEffect(() => {
    if (!ftlListData) {
      if (!ftlQueryLoading) {
        setRequests([]);
      }
      return;
    }

    const rawRequests = (ftlListData.requests || []) as any[];

    let filteredData = rawRequests;
    if (!isManagement) {
      filteredData = rawRequests.filter((request: any) => {
        if (!currentUserId) return false;
        const groupName =
          employeeGroupNameByEmployeeId[request.employee_id] || null;
        if (isOvertimeGroupQueueApproverRole(normalizedRole)) {
          return canOperationsManagerViewFtlRequest(
            request,
            currentUserId,
            groupName,
            groupApproverIdByGroupName,
            statusFilter
          );
        }
        if (isHR) {
          return canHrViewFtlRequest(
            request,
            currentUserId,
            groupName,
            groupApproverIdByGroupName,
            statusFilter
          );
        }
        return false;
      });
    } else {
      filteredData = rawRequests.filter((request: any) =>
        passesDedicatedApproverRequestFilter(
          currentUserId,
          isAdmin,
          request.employee_id
        )
      );
    }

    const cleaned = filteredData.filter((r: any) => r.status !== "cancelled");
    const statusFiltered = filterFtlRequestsByStatus(
      cleaned as FailureToLog[],
      statusFilter,
      isFirstApproverDashboardView,
      getViewerStatus
    );
    setRequests(statusFiltered);

    const approverIds = Array.from(
      new Set(
        statusFiltered.flatMap((r) =>
          [r.account_manager_id, r.approved_by].filter((id): id is string =>
            Boolean(id)
          )
        )
      )
    );
    if (approverIds.length > 0) {
      loadApproverNames(approverIds);
    }
  }, [
    ftlListData,
    ftlQueryLoading,
    isManagement,
    isAdmin,
    isHR,
    currentUserId,
    normalizedRole,
    statusFilter,
    isFirstApproverDashboardView,
    employeeGroupNameByEmployeeId,
    groupApproverIdByGroupName,
  ]);

  async function loadApproverNames(ids: string[]) {
    const next = await fetchApproverNameMap(ids);
    if (Object.keys(next).length === 0) return;
    setApproverNames((prev) => ({ ...prev, ...next }));
  }

  async function handleApprove(requestId: string) {
    const selectedFailureToLog = requests.find((request) => request.id === requestId);
    if (selectedFailureToLog) {
      const ok = await askConfirm({
        title: `Approve ${selectedFailureToLog.employees?.full_name || "this employee"}'s missed punches?`,
        description: `${safeFormat(selectedFailureToLog.missed_date, "MMM dd, yyyy")}: ${ftlTimesLabel(selectedFailureToLog)}. After final approval these times count for pay and replace a shorter shift on that day.`,
        confirmLabel: "Approve",
      });
      if (!ok) return;
    }
    setApproveLoading(true);
    if (!selectedFailureToLog || !canCurrentUserActOnRequest(selectedFailureToLog)) {
      toast.error("You do not have permission to approve this request.");
      setApproveLoading(false);
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setApproveLoading(false);
      return;
    }

    // First, get the failure to log request details
    const { data: request, error: fetchError } = await supabase
      .from("failure_to_log")
      .select(
        `
        id,
        employee_id,
        time_entry_id,
        missed_date,
        entry_type,
        actual_clock_in_time,
        actual_clock_out_time,
        reason
      `
      )
      .eq("id", requestId)
      .single();

    if (fetchError || !request) {
      console.error("Error fetching request:", fetchError);
      toast.error("Failed to fetch request details", {
        description: fetchError?.message || "Unable to load request information",
      });
      setApproveLoading(false);
      return;
    }

    const requestData = request as {
      entry_type: "in" | "out" | "both";
      actual_clock_in_time: string | null;
      actual_clock_out_time: string | null;
      missed_date: string | null;
    };

    // Validate required times based on entry_type
    if (
      (requestData.entry_type === "in" && !requestData.actual_clock_in_time) ||
      (requestData.entry_type === "out" &&
        !requestData.actual_clock_out_time) ||
      (requestData.entry_type === "both" &&
        (!requestData.actual_clock_in_time ||
          !requestData.actual_clock_out_time))
    ) {
      toast.error("Missing clock times", {
        description: "Please ensure all required clock times are provided for this request",
      });
      setApproveLoading(false);
      return;
    }

    const now = new Date().toISOString();
    const managerStage = isManagerStagePending(selectedFailureToLog);

    const skipManagerStageForHr =
      isHR &&
      isFinalHrApprover(user.id) &&
      managerStage &&
      isUserApproverForGroup(user.id, getRequestGroupName(selectedFailureToLog));

    const skipManagerStageForUpperManagement =
      normalizedRole === "upper_management" &&
      managerStage &&
      isUserApproverForGroup(user.id, getRequestGroupName(selectedFailureToLog));

    const skipManagerStageForDedicatedApprover =
      hasDedicatedFirstApprover(selectedFailureToLog.employee_id) &&
      canDedicatedApproverActOnEmployeeRequest(
        user.id,
        selectedFailureToLog.employee_id
      );

    const effectiveManagerStageFinal =
      managerStage &&
      !skipManagerStageForHr &&
      !skipManagerStageForUpperManagement &&
      !skipManagerStageForDedicatedApprover;

    const patch: Record<string, unknown> = effectiveManagerStageFinal
      ? {
          // Manager-stage endorsement to HR
          status: "pending",
          account_manager_id: user.id,
          updated_at: now,
        }
      : {
          // Final approval (either HR skip or direct final)
          status: "approved",
          approved_by: user.id,
          approved_at: now,
          updated_at: now,
        };

    if (
      !effectiveManagerStageFinal &&
      requestData.entry_type === "both" &&
      requestData.actual_clock_in_time &&
      requestData.actual_clock_out_time
    ) {
      const n = normalizeApprovedFtlClockPair(
        requestData.actual_clock_in_time,
        requestData.actual_clock_out_time
      );
      if (
        n.clockInIso !== requestData.actual_clock_in_time ||
        n.clockOutIso !== requestData.actual_clock_out_time
      ) {
        patch.actual_clock_in_time = n.clockInIso;
        patch.actual_clock_out_time = n.clockOutIso;
        requestData.actual_clock_in_time = n.clockInIso;
        requestData.actual_clock_out_time = n.clockOutIso;
      }
    }
    const { data: changedRows, error: updateError } = await supabase
      .from("failure_to_log")
      .update(patch)
      .eq("id", requestId)
      .eq("status", "pending")
      .select("id");
    // Zero rows means another approver acted first; do not report success.
    const finalError = updateError ?? (changedRows?.length ? null : { message: "This request was already decided or changed by someone else. Refresh to see its current status." });

    if (finalError) {
      console.error("Error approving request:", finalError);
      toast.error("Failed to approve failure to log request", {
        description: finalError.message || "An error occurred while approving the request",
      });
      setApproveLoading(false);
      return;
    }

    // On final approval, materialize approved FTL times into time_entries so
    // Time Entries and downstream payroll/timesheet flows see real punch rows.
    if (!effectiveManagerStageFinal) {
      const punchRows: Array<{
        employee_id: string;
        punch_type: "in" | "out";
        punched_at: string;
        device_info: string;
      }> = [];

      if (
        (requestData.entry_type === "in" || requestData.entry_type === "both") &&
        requestData.actual_clock_in_time
      ) {
        punchRows.push({
          employee_id: request.employee_id,
          punch_type: "in",
          punched_at: requestData.actual_clock_in_time,
          device_info: `FTL approved (${requestData.entry_type}) - ${request.reason || "No reason provided"}`,
        });
      }

      if (
        (requestData.entry_type === "out" || requestData.entry_type === "both") &&
        requestData.actual_clock_out_time
      ) {
        punchRows.push({
          employee_id: request.employee_id,
          punch_type: "out",
          punched_at: requestData.actual_clock_out_time,
          device_info: `FTL approved (${requestData.entry_type}) - ${request.reason || "No reason provided"}`,
        });
      }

      try {
        await writeApprovedFtlPunches(supabase, {
          employeeId: request.employee_id,
          missedDate: requestData.missed_date,
          punches: punchRows,
        });
      } catch (punchError) {
        console.error("Error saving punches for approved FTL:", punchError);
        const reason = punchError instanceof Error ? punchError.message : "Unknown error";
        // Without its punches an approved request pays nothing, so put it back in the queue.
        const { data: reopened } = await supabase
          .from("failure_to_log")
          .update({ status: "pending", approved_by: null, approved_at: null, updated_at: new Date().toISOString() })
          .eq("id", requestId)
          .eq("status", "approved")
          .select("id");
        if (reopened?.length) {
          toast.error("Not approved: the punches couldn't be saved", {
            description: `The request is still pending, so you can approve it again. (${reason})`,
          });
        } else {
          toast.error("Approved, but the punches were not saved", {
            description: `Add them in Time entries or the hours won't be paid. (${reason})`,
          });
        }
        await bustCache();
        await Promise.all([refreshFtlList({ force: true }), refreshWaiting({ force: true })]);
        setApproveLoading(false);
        return;
      }
    }

    // Get employee name for toast message
    const approvedRequest = requests.find((r) => r.id === requestId);
    const employeeName = approvedRequest?.employees?.full_name || "Employee";
    if (effectiveManagerStageFinal) {
      toast.success("Failure-to-log request endorsed to HR", {
        description: `${employeeName}'s request is now awaiting HR approval`,
      });
    } else {
      toast.success("Failure to log request approved!", {
        description: `${employeeName}'s time entry has been updated successfully`,
      });
    }
    await bustCache();
    await Promise.all([refreshFtlList({ force: true }), refreshWaiting({ force: true })]);
    closeRequestModal();
    setApproveLoading(false);
  }

  async function handleReject(requestId: string) {
    const selectedFailureToLog = requests.find((request) => request.id === requestId);
    if (!selectedFailureToLog || !canCurrentUserActOnRequest(selectedFailureToLog)) {
      toast.error("You do not have permission to reject this request.");
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    // Get request details for toast message
    const request = requests.find((r) => r.id === requestId);
    const employeeName = request?.employees?.full_name || "Employee";

    const now = new Date().toISOString();
    const managerStage = isManagerStagePending(selectedFailureToLog);

    const skipManagerStageForHr =
      isHR &&
      isFinalHrApprover(user.id) &&
      managerStage &&
      isUserApproverForGroup(user.id, getRequestGroupName(selectedFailureToLog));

    const skipManagerStageForUpperManagement =
      normalizedRole === "upper_management" &&
      managerStage &&
      isUserApproverForGroup(user.id, getRequestGroupName(selectedFailureToLog));

    const skipManagerStageForDedicatedApprover =
      hasDedicatedFirstApprover(selectedFailureToLog.employee_id) &&
      canDedicatedApproverActOnEmployeeRequest(
        user.id,
        selectedFailureToLog.employee_id
      );

    const effectiveManagerStageFinal =
      managerStage &&
      !skipManagerStageForHr &&
      !skipManagerStageForUpperManagement &&
      !skipManagerStageForDedicatedApprover;

    const patch: Record<string, unknown> = effectiveManagerStageFinal
      ? {
          // Manager-stage rejection (endorsed to HR)
          status: "rejected",
          account_manager_id: user.id,
          approved_by: user.id,
          approved_at: now,
          updated_at: now,
          rejection_reason: rejectionReason.trim() || "Request rejected",
        }
      : {
          // Skip scenario: rejected directly
          status: "rejected",
          approved_by: user.id,
          approved_at: now,
          updated_at: now,
          rejection_reason: rejectionReason.trim() || "Request rejected",
        };
    const { data: changedRows, error: updateError } = await supabase
      .from("failure_to_log")
      .update(patch)
      .eq("id", requestId)
      .eq("status", "pending")
      .select("id");
    // Zero rows means another approver acted first; do not report success.
    const finalError = updateError ?? (changedRows?.length ? null : { message: "This request was already decided or changed by someone else. Refresh to see its current status." });

    if (finalError) {
      console.error("Error rejecting request:", finalError);
      toast.error("Failed to reject failure to log request", {
        description: finalError.message || "An error occurred while rejecting the request",
      });
      return;
    }

    toast.success("Failure to log request rejected", {
      description: `${employeeName}'s request has been declined`,
    });
    await bustCache();
    await Promise.all([refreshFtlList({ force: true }), refreshWaiting({ force: true })]);
    closeRequestModal();
  }

  const ftlTimesLabel = (request: FailureToLog): string => {
    const time = (value?: string | null) => (value ? safeFormat(value, "MMM dd, h:mm a") : "missing");
    if (request.entry_type === "in") return `In ${time(request.actual_clock_in_time)}`;
    if (request.entry_type === "out") return `Out ${time(request.actual_clock_out_time)}`;
    return `In ${time(request.actual_clock_in_time)}, out ${time(request.actual_clock_out_time)}`;
  };

  const stats = {
    total: requests.length,
    pending: requests.filter((r) => isManagerStagePending(r)).length,
    approvedByManager: requests.filter((r) => isHrStagePending(r)).length,
    approvedByHR: requests.filter((r) => r.status === "approved").length,
    rejected: requests.filter((r) => r.status === "rejected").length,
  };

  if (roleLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <Icon
            name="ArrowsClockwise"
            size={IconSizes.lg}
            className="animate-spin text-muted-foreground"
          />
        </div>
      </DashboardLayout>
    );
  }

  if (!canManageFailureToLog) {
    return (
      <DashboardLayout>
        <VStack gap="4" className="p-8">
          <BodySmall>
            Only Admin, Upper Management, HR, Operations Managers, and Purchasing Officers can access failure to log approvals.
          </BodySmall>
        </VStack>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className={cn("w-full", dbPageWrapper)}>
        <DashboardPageHeader
          title="Failure to log"
        />

        {/* Stats */}
        <div hidden={Boolean(ftlError && !ftlListData)} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4 w-full items-stretch">
          <MetricCard label="Total" value={loading ? "–" : stats.total} />
          <MetricCard label="Pending" value={loading ? "–" : stats.pending} />
          <MetricCard label="Manager approved" value={loading ? "–" : stats.approvedByManager} />
          <MetricCard label="HR approved" value={loading ? "–" : stats.approvedByHR} />
          <MetricCard label="Rejected" value={loading ? "–" : stats.rejected} />
        </div>

        <PendingOtherWeeks
          items={(waitingData?.requests ?? [])
            .filter((request) => canCurrentUserActOnRequest(request))
            .map((request) => ({ start: request.missed_date ?? "", end: request.missed_date ?? "" }))}
          week={{ start: weekStartStr, end: weekEndStr }}
          failed={groupsFailed || Boolean(waitingError && !waitingData)}
          onRetry={() => Promise.all([loadEmployeeGroupMap(), refreshWaiting({ force: true })])}
          onGo={(date) => {
            setStatusFilter("all");
            setSelectedEmployee("all");
            setSelectedWeek(date);
          }}
        />

        {/* Filters */}
        <Card className="w-full">
          <CardContent className="p-4 sm:p-6 w-full">
            <div className="flex flex-col gap-4 md:flex-row md:items-center w-full">
              {/* Week Navigation */}
              <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <div className={dbPeriodNavRow}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedWeek(subWeeks(selectedWeek, 1))}
                    className={dbPeriodNavButton}
                    aria-label="Previous week"
                  >
                    <Icon name="CaretLeft" size={IconSizes.sm} />
                  </Button>
                  <p className="min-w-0 flex-1 px-1 text-center text-xs font-medium leading-tight sm:text-sm">
                    {format(weekStart, "MMM d")} – {format(weekEnd, "MMM d, yyyy")}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedWeek(addWeeks(selectedWeek, 1))}
                    className={dbPeriodNavButton}
                    aria-label="Next week"
                  >
                    <Icon name="CaretRight" size={IconSizes.sm} />
                  </Button>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedWeek(new Date())}
                  className="w-full sm:w-auto"
                >
                  Today
                </Button>
              </div>

              {/* Spacer to push filters to the right (hidden on mobile) */}
              <div className="hidden md:block flex-1 min-w-0" />

              {/* Filters Section */}
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 w-full sm:w-auto">
                {/* Status Filter */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Icon
                    name="MagnifyingGlass"
                    size={IconSizes.sm}
                    className="text-muted-foreground flex-shrink-0 hidden sm:block"
                  />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by status"
                    className="flex h-10 w-full sm:w-[160px] lg:w-[180px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <option value="all">All Status</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                {/* Employee Filter */}
                <EmployeeSearchSelect
                  employees={employees.map((e) => ({
                    id: e.id,
                    employee_id: e.employee_id,
                    full_name: e.full_name ?? "",
                    first_name: e.first_name,
                    last_name: e.last_name,
                  }))}
                  value={selectedEmployee}
                  onValueChange={setSelectedEmployee}
                  showAllOption={true}
                  placeholder="Search by name or employee ID..."
                  className="w-full sm:w-[200px] lg:w-[240px]"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Requests List */}
        {loading ? (
          <div className="flex justify-center py-12">
            <Icon
              name="ArrowsClockwise"
              size={IconSizes.lg}
              className="animate-spin text-primary"
            />
          </div>
        ) : ftlError && !ftlListData ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 p-12 text-center" role="alert">
              <p className="font-medium">Couldn&apos;t load the requests.</p>
              <BodySmall>There may be some waiting for you. {ftlError}</BodySmall>
              <Button variant="outline" onClick={() => void refreshFtlList({ force: true })}>
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : requests.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <VStack gap="4" align="center">
                <Icon
                  name="WarningCircle"
                  size={IconSizes.xl}
                  className="text-muted-foreground"
                />
                <BodySmall>{statusFilter === "all" ? "No requests for this week." : "No requests with this status for this week. Choose All Status to see the rest."}</BodySmall>
              </VStack>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {requests.map((request) => (
              <Card
                key={request.id}
                className="border-muted/60 transition-shadow hover:shadow-hover h-full min-h-[220px]"
              >
                <CardContent className="p-4 flex flex-col gap-3 h-full">
                  <div className={approvalQueueCardHeaderRow}>
                    <HStack gap="3" align="center" className={approvalQueueCardHeaderMeta}>
                      <EmployeeAvatar
                        profilePictureUrl={
                          request.employees?.profile_picture_url
                        }
                        fullName={
                          request.employees?.full_name || "Unknown employee"
                        }
                        size="sm"
                      />
                      <span className="font-bold text-lg">
                        {request.employees?.full_name || "Unknown employee"}
                      </span>
                      <Caption>
                        ({request.employees?.employee_id || "Unknown ID"})
                      </Caption>
                      <Badge variant="secondary">FTL</Badge>
                    </HStack>
                    <Badge
                      variant={
                        getViewerStatus(request) === "approved"
                          ? "default"
                          : getViewerStatus(request) === "rejected"
                          ? "destructive"
                          : "outline"
                      }
                      className={cn(
                        statusStyles[getViewerStatus(request)],
                        approvalQueueStatusBadge
                      )}
                    >
                      {getViewerStatus(request).toUpperCase()}
                    </Badge>
                  </div>
                  <div className="flex-1">
                      <HStack
                        gap="4"
                        align="center"
                        className="text-sm text-muted-foreground mb-2 flex-wrap"
                      >
                        <HStack gap="1" align="center">
                          <Icon name="CalendarBlank" size={IconSizes.sm} />
                          Missed{" "}
                          {safeFormat(request.missed_date, "MMM dd, yyyy")}
                        </HStack>
                        <HStack gap="1" align="center">
                          <Icon name="ClockClockwise" size={IconSizes.sm} />
                          Entry type: {request.entry_type.toUpperCase()}
                        </HStack>
                        {request.actual_clock_in_time ||
                        request.actual_clock_out_time ? (
                          <HStack gap="1" align="center">
                            <Icon name="Timer" size={IconSizes.sm} />
                            {ftlTimesLabel(request)}
                          </HStack>
                        ) : null}
                      </HStack>
                      {request.reason ? (
                        <BodySmall className="mt-2 line-clamp-2">
                          <strong>Reason:</strong> {request.reason}
                        </BodySmall>
                      ) : (
                        <BodySmall className="mt-2 italic text-muted-foreground">
                          No reason provided
                        </BodySmall>
                      )}
                      {request.created_at ? (
                        <Caption className="mt-1 block text-muted-foreground">
                          Filed{" "}
                          {format(new Date(request.created_at), "MMM d, yyyy h:mm a")}
                        </Caption>
                      ) : null}
                      {request.manual_notes && (
                        <BodySmall className="mt-2">
                          <strong>Employee notes:</strong>{" "}
                          {request.manual_notes}
                        </BodySmall>
                      )}
                      <RequestApprovalLabels
                        fields={ftlToApprovalFields(request)}
                        names={approverNames}
                      />
                  </div>
                  <div className={cn(dbToolbarActions, "mt-auto pt-2 border-t")}>
                    <Button
                      variant="secondary"
                      className={dbHeaderButton}
                      onClick={() => openRequestModal(request)}
                    >
                      View details
                    </Button>
                    {canActOnFailureToLog && canCurrentUserActOnRequest(request) && (
                      <>
                        <Button
                          variant="destructive"
                          className={dbHeaderButton}
                          onClick={() => {
                            setRejectionReason("");
                            openRequestModal(request);
                          }}
                        >
                          <Icon name="X" size={IconSizes.sm} />
                          Reject
                        </Button>
                        <Button
                          className={dbHeaderButton}
                          onClick={() => void handleApprove(request.id)}
                          disabled={approveLoading}
                        >
                          <Icon name="Check" size={IconSizes.sm} />
                          {approveLoading ? "Processing..." : "Approve"}
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Dialog
          open={!!selectedRequest}
          onOpenChange={(open) => {
            if (!open) closeRequestModal();
          }}
        >
          <DialogContent className={dbDialogContent}>
            <DialogHeader>
              <DialogTitle>Failure-to-log details</DialogTitle>
            </DialogHeader>
            {selectedRequest && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1 sm:col-span-2">
                    <p className="text-sm text-muted-foreground">Workflow</p>
                    <HStack gap="2" align="center" className="flex-wrap">
                      {[
                        "Operations Manager Review",
                        "HR Review",
                        "Final Decision",
                      ].map((label, index) => {
                        const step = getWorkflowStep(selectedRequest);
                        const isDone = step > index + 1;
                        const isCurrent = step === index + 1;
                        return (
                          <Badge
                            key={label}
                            variant="outline"
                            className={
                              isDone
                                  ? "bg-success text-white border-success"
                                : isCurrent
                                  ? "bg-success/10 text-success border-success/30"
                                  : "bg-muted/60 text-muted-foreground border-border"
                            }
                          >
                            {index + 1}. {label}
                          </Badge>
                        );
                      })}
                    </HStack>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Employee</p>
                    <HStack gap="2" align="center">
                      <EmployeeAvatar
                        profilePictureUrl={
                          selectedRequest.employees?.profile_picture_url
                        }
                        fullName={
                          selectedRequest.employees?.full_name || "Unknown"
                        }
                        size="md"
                      />
                      <p className="text-base font-semibold">
                        {selectedRequest.employees?.full_name || "Unknown"}
                      </p>
                    </HStack>
                    <p className="text-sm text-muted-foreground">
                      ID: {selectedRequest.employees?.employee_id || "—"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Status</p>
                    <Badge
                      variant="outline"
                      className={statusStyles[getViewerStatus(selectedRequest)]}
                    >
                      {getViewerStatus(selectedRequest).toUpperCase()}
                    </Badge>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Missed date</p>
                    <p className="text-base font-medium">
                      {safeFormat(selectedRequest.missed_date, "MMM dd, yyyy")}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Entry type</p>
                    <p className="text-base font-medium uppercase">
                      {selectedRequest.entry_type}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">
                      Actual clock-in
                    </p>
                    <p className="text-base font-medium">
                      {safeFormat(
                        selectedRequest.actual_clock_in_time,
                        "MMM dd, h:mm a"
                      )}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">
                      Actual clock-out
                    </p>
                    <p className="text-base font-medium">
                      {safeFormat(
                        selectedRequest.actual_clock_out_time,
                        "MMM dd, h:mm a"
                      )}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm">Reason</Label>
                  <p className="rounded-md border border-dashed border-muted bg-muted/40 p-3 text-sm text-muted-foreground">
                    {selectedRequest.reason || "No reason provided."}
                  </p>
                </div>

                {selectedRequest.manual_notes && (
                  <div className="space-y-2">
                    <Label className="text-sm">Employee notes</Label>
                    <p className="rounded-md border border-dashed border-muted bg-muted/40 p-3 text-sm text-muted-foreground">
                      {selectedRequest.manual_notes}
                    </p>
                  </div>
                )}

                {selectedRequest.rejection_reason && (
                  <div className="space-y-2">
                    <Label className="text-sm">Previous rejection</Label>
                    <p className="rounded-md border border-dashed border-muted bg-muted/40 p-3 text-sm text-muted-foreground">
                      {selectedRequest.rejection_reason}
                    </p>
                  </div>
                )}

                <RequestApprovalLabels
                  fields={ftlToApprovalFields(selectedRequest)}
                  names={approverNames}
                  className="text-sm text-muted-foreground"
                />

                {selectedRequest && canCurrentUserActOnRequest(selectedRequest) && (
                  <div className="space-y-2">
                    <Label htmlFor="rejection-reason">Rejection reason</Label>
                    <textarea
                      id="rejection-reason"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Add an optional reason for rejection"
                      className="min-h-[120px] w-full rounded-xl border border-input bg-background/70 px-4 py-3 text-sm text-foreground shadow-sm transition-all duration-200 placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    />
                  </div>
                )}
              </div>
            )}
            <DialogFooter className={dbDialogFooter}>
              <Button variant="secondary" className={dbHeaderButton} onClick={closeRequestModal}>
                Close
              </Button>
              {selectedRequest && canActOnFailureToLog && canCurrentUserActOnRequest(selectedRequest) && (
                <>
                  <Button
                    variant="destructive"
                    className={dbHeaderButton}
                    onClick={() => {
                      if (!selectedRequest) return;
                      handleReject(selectedRequest.id);
                    }}
                  >
                    <Icon name="X" size={IconSizes.sm} />
                    Reject
                  </Button>
                  <Button
                    className={dbHeaderButton}
                    onClick={() => {
                      if (!selectedRequest) return;
                      handleApprove(selectedRequest.id);
                    }}
                    disabled={approveLoading}
                  >
                    <Icon name="Check" size={IconSizes.sm} />
                    {approveLoading ? "Processing..." : "Approve"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}