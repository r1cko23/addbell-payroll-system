"use client";

import { LoadError } from "@/components/ui/load-error";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { bustCache } from "@/lib/cache-client";
import { format } from "date-fns";
import {
  formatFundRequestSubmittedAtLabel,
  getFundRequestApprovalTrailApproverIds,
} from "@/lib/fund-request-history";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { useProfile } from "@/lib/hooks/useProfile";
import type { FundRequestRow } from "@/types/fund-request";
import {
  FUND_REQUEST_FIELD_LABELS,
  FUND_REQUEST_STATUS_LABELS,
  getFundRequestReferenceModeLabel,
  isSubcontractorPaymentPurpose,
  shouldShowFundRequestProjectReferenceFields,
} from "@/types/fund-request";
import { FundRequestField } from "@/components/fund-request/FundRequestField";
import { FundRequestProjectDetailsDisplay } from "@/components/fund-request/FundRequestProjectDetailsDisplay";
import { FundRequestDetailsSection } from "@/components/fund-request/FundRequestDetailsSection";
import {
  buildFundRequestApprovalUpdates,
  buildFundRequestRejectUpdates,
  buildFundRequestUndoRejectionUpdates,
  buildFundRequestUndoManagementApprovalUpdates,
  buildFundRequestUpperManagementReturnUpdates,
  type FundRequestDisposalAction,
  buildFundRequestRejectionUndoSnapshot,
  canActOnFundRequest,
  canReturnFundRequestToPurchasing,
  canUndoFundRequestManagementApproval,
  canUndoFundRequestRejection,
  getFundRequestApprovalActionCopy,
  getFundRequestDisposalReasonLabel,
  getFundRequestDisposalReasonPlaceholder,
  getFundRequestUndoRejectionLabel,
  getFundRequestStatusBadgeClass,
  getFundRequestStatusBadgeVariant,
  isFundRequestRejected,
  isFundRequestReturnedToPurchasing,
  validateFundRequestDisposalReason,
} from "@/lib/fund-request-approval";
import {
  canPurchasingOfficerEditDetails,
  createEmptyFundRequestDetail,
  createEmptyFundRequestDeduction,
  saveFundRequestDetails,
  toEditableFundRequestDetailsForm,
  type EditableFundRequestDetail,
  type EditableFundRequestDeduction,
  type EditableFundRequestDetailsForm,
  type FundRequestDetailItem,
} from "@/lib/fund-request-details";
import {
  canPurchasingOfficerEditSubcontractorPoAmount,
  isSubcontractorPoAmountReadyForPurchasingApproval,
  parseSubcontractorPoAmountInput,
  shouldShowSubcontractorPoAmountOnReview,
  validateSubcontractorPoAmountInput,
} from "@/lib/fund-request-subcontractor-po-amount";
import {
  buildFundRequestUmProjectDetailsUpdates,
  canUpperManagementEditProjectDetails,
} from "@/lib/fund-request-um-project-details";
import {
  createEmptyFundRequestProjectRow,
  stripWrappingQuotes,
  type FundRequestProjectDetailRow,
  validateFundRequestProjectRows,
} from "@/lib/fund-request-project-details";
import { fundRequestProjectsToFormRows } from "@/lib/fund-request-requester-edit";
import { normalizeUserRole } from "@/lib/user-roles";
import { Label } from "@/components/ui/label";
import type { FundRequestDocumentSummary } from "@/types/fund-request";
import { FundRequestSupportingDocuments } from "@/components/fund-request/FundRequestSupportingDocuments";
import {
  FundRequestPaymentCheckSection,
  splitFundRequestDocuments,
} from "@/components/fund-request/FundRequestPaymentCheckSection";
import {
  canDeleteFundRequestPaymentCheck,
  canUploadFundRequestPaymentCheck,
  getFundRequestCombinedChequeAmount,
  getFundRequestPaymentCheckPeerIds,
  isFundRequestSeparateCheque,
  type FundRequestPaymentCheckPeerRow,
} from "@/lib/fund-request-payment-check";
import { getFundRequestPayeeAccountName } from "@/lib/fund-request-inbox-grouping";
import { FundRequestApprovalHistory } from "@/components/fund-request/FundRequestApprovalHistory";
import { FundRequestCutoffAdjustmentActions } from "@/components/fund-request/FundRequestCutoffAdjustmentActions";
import { FundRequestBankDetailsFields } from "@/components/fund-request/FundRequestBankDetailsFields";
import { FundRequestBankDetailsDisplay } from "@/components/fund-request/FundRequestBankDetailsDisplay";
import { FundRequestReturnCorrectionForm } from "@/components/fund-request/FundRequestReturnCorrectionForm";
import {
  FundRequestCorrectionGroup,
  FundRequestCorrectionMark,
} from "@/components/fund-request/FundRequestCorrectionMark";
import {
  buildFundRequestCorrectionFieldColumnUpdates,
  buildFundRequestReturnCorrection,
  formatFundRequestReturnReason,
  parseFundRequestReturnCorrection,
  validateFundRequestReturnCorrection,
  type FundRequestReturnCorrectionInput,
  type FundRequestReturnFieldKey,
} from "@/lib/fund-request-return-correction";
import {
  emptyFundRequestBankDetails,
  hasFundRequestBankDetails,
  parseSupplierBankDetails,
  serializeSupplierBankDetails,
  validateFundRequestBankDetails,
  type FundRequestBankDetailsForm,
} from "@/lib/fund-request-bank-details";
import { applySubcontractorAccountNameToBankDetails } from "@/lib/vendor-subcontractor-account";
import { resolveFundRequestRequesterInfo } from "@/lib/fund-request-requester";
import { fetchApproverNameMap } from "@/lib/load-approver-names";
import { fetchManagedEmployeeIdsForApprover } from "@/lib/manager-approval-queue";
import {
  fundRequestSkippedOperationsManagerApproval,
  resolveFundRequestRequesterRouting,
  shouldReturnFundRequestToOperationsManager,
  type FundRequestRequesterRouting,
} from "@/lib/fund-request-routing";
import { isSchemaMissingTableOrRelationError } from "@/lib/postgrestSchema";
import { dbPageWrapper, dbFormCard, dbToolbarActions, dbHeaderButton } from "@/lib/dashboard-ui";
import { cn } from "@/lib/utils";

const STALE_REQUEST_MESSAGE =
  "This request changed since you opened it. Reload to see its current step.";

function failMessage(error: { message?: string }, fallback: string) {
  return error.message === STALE_REQUEST_MESSAGE ? STALE_REQUEST_MESSAGE : fallback;
}

const STATUS_LABELS = FUND_REQUEST_STATUS_LABELS;

type ProjectInfo = { name: string; code: string; site_address: string | null; contract_value: number | null };

export function FundRequestApprovalDetail({
  fundRequestId,
  backHref = "/fund-request?tab=inbox",
  backLabel = "← Back to For Approval",
}: {
  fundRequestId: string;
  backHref?: string;
  backLabel?: string;
}) {
  const supabase = createClient();
  const { profile, loading: profileLoading } = useProfile();
  const [request, setRequest] = useState<FundRequestRow | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [filesFailed, setFilesFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Files reload on their own, so Try again keeps unsaved edits to the request.
  const loadFilesRef = useRef<() => Promise<void>>(async () => {});
  const retryLoad = () => {
    setLoading(true);
    setReloadKey((key) => key + 1);
  };
  const [requesterName, setRequesterName] = useState<string>("");
  const [requesterUserId, setRequesterUserId] = useState<string | null>(null);
  const [requesterIsOperationsManager, setRequesterIsOperationsManager] =
    useState(false);
  const [projectInfo, setProjectInfo] = useState<ProjectInfo | null>(null);
  const [vendorName, setVendorName] = useState<string>("");
  const [approverNames, setApproverNames] = useState<Record<string, string>>({});
  const [editableDetails, setEditableDetails] = useState<EditableFundRequestDetail[]>([
    createEmptyFundRequestDetail(),
  ]);
  const [editableDeductions, setEditableDeductions] = useState<
    EditableFundRequestDeduction[]
  >([]);
  const [savingDetails, setSavingDetails] = useState(false);
  const [documents, setDocuments] = useState<FundRequestDocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [returnCorrectionInput, setReturnCorrectionInput] =
    useState<FundRequestReturnCorrectionInput>({
      fields: [],
      otherReason: "",
    });
  const [correctionEdits, setCorrectionEdits] = useState<
    Partial<Record<FundRequestReturnFieldKey, string>>
  >({});
  const [disposalForm, setDisposalForm] = useState<FundRequestDisposalAction | null>(
    null
  );
  const [pendingUndoKind, setPendingUndoKind] = useState<"approval" | "rejection" | null>(
    null
  );
  const [pendingApproveConfirm, setPendingApproveConfirm] = useState(false);
  const [supplierBankDetails, setSupplierBankDetails] =
    useState<FundRequestBankDetailsForm>(emptyFundRequestBankDetails());
  const [subcontractorPoAmount, setSubcontractorPoAmount] = useState("");
  const [editableProjectRows, setEditableProjectRows] = useState<
    FundRequestProjectDetailRow[]
  >([createEmptyFundRequestProjectRow()]);
  const [managedRequesterIds, setManagedRequesterIds] = useState<Set<string>>(
    new Set()
  );
  const [requesterRouting, setRequesterRouting] =
    useState<FundRequestRequesterRouting | null>(null);
  const [linkedPaymentCheckRequestIds, setLinkedPaymentCheckRequestIds] = useState<
    string[]
  >([]);
  const [linkedPaymentCheckAmount, setLinkedPaymentCheckAmount] = useState<
    number | undefined
  >(undefined);
  const [linkedPaymentCheckPeers, setLinkedPaymentCheckPeers] = useState<
    Array<{ id: string; total_requested_amount: number; separate_cheque: boolean }>
  >([]);

  useEffect(() => {
    if (!profile?.id || normalizeUserRole(profile.role) !== "operations_manager") {
      setManagedRequesterIds(new Set());
      return;
    }
    let active = true;
    fetchManagedEmployeeIdsForApprover(supabase, profile.id).then((ids) => {
      if (active) setManagedRequesterIds(new Set(ids));
    });
    return () => {
      active = false;
    };
  }, [profile?.id, profile?.role, supabase]);

  useEffect(() => {
    const id = fundRequestId;
    if (!id) return;
    (async () => {
      const { data: req, error } = await supabase
        .from("fund_requests")
        .select(
          "*, employees ( employee_id, first_name, last_name, full_name, user_id )"
        )
        .eq("id", id)
        .single();
      // PGRST116: no such row, which really is "not found".
      setLoadFailed(Boolean(error && error.code !== "PGRST116"));
      setFilesFailed(false);
      if (error || !req) {
        setRequest(null);
        setLoading(false);
        return;
      }
      const row = req as FundRequestRow;
      setRequest(row);
      setVendorName("");
      const form = toEditableFundRequestDetailsForm(
        row.details as FundRequestDetailItem[] | null
      );
      setEditableDetails(form.items);
      setEditableDeductions(form.deductions);
      setSubcontractorPoAmount(
        row.subcontractor_po_amount != null
          ? String(row.subcontractor_po_amount)
          : ""
      );
      setEditableProjectRows(
        fundRequestProjectsToFormRows(row).map((projectRow, index) => {
          if (projectRow.poNumber.trim()) return projectRow;
          if (index === 0 && row.po_number?.trim()) {
            return { ...projectRow, poNumber: row.po_number };
          }
          return projectRow;
        })
      );
      setCorrectionEdits({
        purpose: row.purpose ?? "",
        poNumber: row.po_number ?? "",
        projectTitle: stripWrappingQuotes(row.project_title ?? ""),
        projectLocation: row.project_location ?? "",
        poAmount: row.po_amount != null ? String(row.po_amount) : "",
        projectCompletion:
          row.current_project_percentage != null
            ? String(row.current_project_percentage)
            : "",
        subcontractorProgress:
          row.subcontractor_progress_completion_percentage != null
            ? String(row.subcontractor_progress_completion_percentage)
            : "",
        remarks: row.remarks ?? "",
        dateNeeded: row.date_needed ?? "",
        urgentReason: row.urgent_reason ?? "",
      });
      const approverIds = getFundRequestApprovalTrailApproverIds(row);

      const [requesterInfo, approverNameMap, routing] = await Promise.all([
        resolveFundRequestRequesterInfo(supabase, row.requested_by),
        approverIds.length > 0
          ? fetchApproverNameMap(approverIds)
          : Promise.resolve({} as Record<string, string>),
        resolveFundRequestRequesterRouting(supabase, row.requested_by),
      ]);

      const joinedEmployee = (
        row as FundRequestRow & {
          employees?: {
            employee_id: string;
            first_name: string | null;
            last_name: string | null;
            full_name: string | null;
          } | null;
        }
      ).employees;
      const joinedRequesterName = joinedEmployee
        ? [joinedEmployee.first_name, joinedEmployee.last_name]
            .filter(Boolean)
            .join(" ")
            .trim() ||
          joinedEmployee.full_name?.trim() ||
          joinedEmployee.employee_id
        : "";

      setRequesterName(requesterInfo.name || joinedRequesterName || "Unknown requester");
      setRequesterUserId(requesterInfo.userId);
      setRequesterIsOperationsManager(requesterInfo.isOperationsManager);
      setRequesterRouting(routing);

      setApproverNames(approverNameMap);

      if (row.project_id) {
        const { data: proj } = await supabase.from("projects").select("name, code, site_address, contract_value").eq("id", row.project_id).single();
        if (proj) setProjectInfo(proj as ProjectInfo);
      }

      if (row.vendor_id) {
        const { data: vendor } = await supabase
          .from("vendors")
          .select("name, account_name")
          .eq("id", row.vendor_id)
          .single();
        const vendorRow = vendor as { name?: string; account_name?: string | null } | null;
        setVendorName(vendorRow?.name ?? "");

        if (row.status === "project_manager_approved") {
          setSupplierBankDetails(
            applySubcontractorAccountNameToBankDetails(
              parseSupplierBankDetails(row.supplier_bank_details),
              vendorRow?.account_name,
              { onlyWhenAccountNameEmpty: true }
            )
          );
        }
      } else if (row.status === "project_manager_approved") {
        setSupplierBankDetails(
          parseSupplierBankDetails(row.supplier_bank_details)
        );
      }

      const extendedDocSelect =
        "id, fund_request_id, employee_id, file_name, file_type, file_size, created_at, document_type, uploaded_by, storage_path";

      let paymentCheckPeers: unknown[] | null = null;
      const peerSelectWithSeparate =
        "id, supplier_bank_details, status, created_at, request_date, total_requested_amount, separate_cheque";
      const peerSelectBasic =
        "id, supplier_bank_details, status, created_at, request_date, total_requested_amount";
      const { data: paymentCheckPeersWithFlag, error: peerSelectError } = await supabase
        .from("fund_requests")
        .select(peerSelectWithSeparate)
        .in("status", ["purchasing_officer_approved", "management_approved"]);
      if (peerSelectError) {
        const { data: paymentCheckPeersBasic } = await supabase
          .from("fund_requests")
          .select(peerSelectBasic)
          .in("status", ["purchasing_officer_approved", "management_approved"]);
        paymentCheckPeers = paymentCheckPeersBasic;
      } else {
        paymentCheckPeers = paymentCheckPeersWithFlag;
      }
      const peerRows = (paymentCheckPeers ?? []) as Array<
        FundRequestPaymentCheckPeerRow & {
          total_requested_amount?: number | null;
          separate_cheque?: boolean | null;
        }
      >;
      const paymentCheckGroupIds = getFundRequestPaymentCheckPeerIds(row, peerRows);
      setLinkedPaymentCheckRequestIds(paymentCheckGroupIds);
      const linkedPeers = paymentCheckGroupIds.map((peerId) => {
        if (peerId === row.id) {
          return {
            id: row.id,
            total_requested_amount: Number(row.total_requested_amount) || 0,
            separate_cheque: isFundRequestSeparateCheque(row),
          };
        }
        const peer = peerRows.find((candidate) => candidate.id === peerId);
        return {
          id: peerId,
          total_requested_amount: Number(peer?.total_requested_amount) || 0,
          separate_cheque: isFundRequestSeparateCheque(peer),
        };
      });
      setLinkedPaymentCheckPeers(linkedPeers);
      const linkedTotal = linkedPeers.reduce(
        (sum, peer) => sum + peer.total_requested_amount,
        0
      );
      setLinkedPaymentCheckAmount(
        Math.round((linkedTotal + Number.EPSILON) * 100) / 100
      );

      const loadFiles = async () => {
        let docRows: FundRequestDocumentSummary[] | null = null;
        setFilesFailed(false);
        const { data: extendedDocs, error: extendedDocsError } = await supabase
          .from("fund_request_documents")
          .select(extendedDocSelect)
          .eq("fund_request_id", row.id)
          .order("created_at", { ascending: true });
        if (extendedDocsError) {
          const { data: basicDocs, error: basicDocsError } = await supabase
            .from("fund_request_documents")
            .select("id, fund_request_id, employee_id, file_name, file_type, file_size, created_at")
            .eq("fund_request_id", row.id)
            .order("created_at", { ascending: true });
          if (basicDocsError) {
            if (!isSchemaMissingTableOrRelationError(basicDocsError)) {
              console.error("fund_request_documents load:", basicDocsError);
              setFilesFailed(true);
            }
          } else {
            docRows = (basicDocs as FundRequestDocumentSummary[]) ?? [];
          }
        } else {
          docRows = (extendedDocs as FundRequestDocumentSummary[]) ?? [];
        }

        if (paymentCheckGroupIds.length > 1) {
          const { data: groupPaymentChecks, error: groupPaymentChecksError } =
            await supabase
              .from("fund_request_documents")
              .select(extendedDocSelect)
              .in("fund_request_id", paymentCheckGroupIds)
              .eq("document_type", "payment_check")
              .order("created_at", { ascending: true });
          if (groupPaymentChecksError) {
            setFilesFailed(true);
          } else {
            const supportingOnly = (docRows ?? []).filter(
              (doc) => doc.document_type !== "payment_check"
            );
            docRows = [
              ...supportingOnly,
              ...((groupPaymentChecks as FundRequestDocumentSummary[]) ?? []),
            ];
          }
        }

        if (docRows) {
          setDocuments(docRows);
        }
      };
      loadFilesRef.current = loadFiles;
      await loadFiles();

      setLoading(false);
    })();
  }, [fundRequestId, supabase, reloadKey]);

  const canAct = Boolean(
    request &&
      profile?.id &&
      canActOnFundRequest(profile.role, request.status, {
        request,
        approverUserId: profile.id,
        requesterUserId,
        managedRequesterIds:
          normalizeUserRole(profile.role) === "operations_manager"
            ? managedRequesterIds
            : undefined,
      })
  );
  const showPurchasingBankField =
    normalizeUserRole(profile?.role) === "purchasing_officer" &&
    request?.status === "project_manager_approved";
  const showPurchasingSubcontractorPoField = Boolean(
    request &&
      canPurchasingOfficerEditSubcontractorPoAmount(
        profile?.role,
        request.status,
        request.purpose
      )
  );
  const showSubcontractorPoAmountOnReview = Boolean(
    request &&
      shouldShowSubcontractorPoAmountOnReview(
        profile?.role,
        request.purpose,
        request.status,
        request.subcontractor_po_amount
      )
  );
  const blockedPendingOperationsManagerApproval = Boolean(
    request &&
      requesterRouting &&
      fundRequestSkippedOperationsManagerApproval(
        request,
        requesterRouting.requiresOperationsManagerApproval
      )
  );
  const canActEffective =
    canAct &&
    !(
      normalizeUserRole(profile?.role) === "purchasing_officer" &&
      blockedPendingOperationsManagerApproval
    );
  const approvalActionCopy = getFundRequestApprovalActionCopy(
    profile?.role,
    request?.status,
    request ?? undefined,
    {
      blockedPendingOperationsManagerApproval,
      operationsManagerName: requesterRouting?.groupApproverName,
    }
  );
  const isUpperManagementFinalReview = Boolean(
    request && canReturnFundRequestToPurchasing(profile?.role, request.status)
  );
  const returnedToPurchasing = Boolean(
    request && isFundRequestReturnedToPurchasing(request)
  );
  const canUploadPaymentCheck = Boolean(
    request && canUploadFundRequestPaymentCheck(profile?.role, request.status)
  );
  const { supportingDocuments, paymentCheckDocuments } =
    splitFundRequestDocuments(documents);
  const showPaymentCheckSection =
    canUploadPaymentCheck || paymentCheckDocuments.length > 0;
  const subcontractorPoAmountRequired = showPurchasingSubcontractorPoField;
  const subcontractorPoAmountReady =
    !subcontractorPoAmountRequired ||
    isSubcontractorPoAmountReadyForPurchasingApproval(subcontractorPoAmount);
  const approveBlockedBySubcontractorPoAmount =
    subcontractorPoAmountRequired && !subcontractorPoAmountReady;

  const handleApprove = async () => {
    if (!request || !profile?.id) return;
    if (blockedPendingOperationsManagerApproval) {
      toast.error(
        `${requesterRouting?.groupApproverName?.trim() || "Operations Manager"} must approve first.`
      );
      return;
    }

    let latestTotal = request.total_requested_amount;
    try {
      if (canPurchasingOfficerEditDetails(profile.role, request.status)) {
        const cleaned = await saveFundRequestDetails(
          supabase,
          request.id,
          editableDetails,
          editableDeductions
        );
        latestTotal = cleaned.total;
        setRequest({
          ...request,
          details: cleaned.details,
          total_requested_amount: cleaned.total,
        });
        const form = toEditableFundRequestDetailsForm(cleaned.details);
        setEditableDetails(form.items);
        setEditableDeductions(form.deductions);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save line items."
      );
      return;
    }

    if (showPurchasingBankField) {
      const bankValidationError = validateFundRequestBankDetails(supplierBankDetails);
      if (bankValidationError) {
        toast.error(bankValidationError);
        return;
      }
    }

    let parsedSubcontractorPoAmount: number | null | undefined;
    if (subcontractorPoAmountRequired) {
      const subconPoError = validateSubcontractorPoAmountInput(subcontractorPoAmount);
      if (subconPoError) {
        toast.error(subconPoError);
        return;
      }
      parsedSubcontractorPoAmount = parseSubcontractorPoAmountInput(subcontractorPoAmount);
    }

    const canEditUmProjectDetails =
      canUpperManagementEditProjectDetails(profile.role, request.status) &&
      shouldShowFundRequestProjectReferenceFields(request.reference_mode);
    let umProjectDetailsUpdates: Record<string, unknown> = {};
    if (canEditUmProjectDetails) {
      const projectValidationError = validateFundRequestProjectRows(
        editableProjectRows,
        { required: true, requirePoPerProject: true }
      );
      if (projectValidationError) {
        toast.error(projectValidationError);
        return;
      }
      const built = buildFundRequestUmProjectDetailsUpdates(
        editableProjectRows,
        request.project_details
      );
      if (!built) {
        toast.error("Unable to save project details.");
        return;
      }
      umProjectDetailsUpdates = built;
    }

    const extraFieldUpdates = {
      ...(isFundRequestReturnedToPurchasing(request)
        ? buildFundRequestCorrectionFieldColumnUpdates(correctionEdits)
        : {}),
      ...umProjectDetailsUpdates,
    };

    const snapshotSource = {
      ...request,
      total_requested_amount: latestTotal,
      purpose:
        typeof extraFieldUpdates.purpose === "string"
          ? extraFieldUpdates.purpose
          : request.purpose,
      po_number:
        extraFieldUpdates.po_number === undefined
          ? request.po_number
          : (extraFieldUpdates.po_number as string | null),
      project_title:
        extraFieldUpdates.project_title === undefined
          ? request.project_title
          : (extraFieldUpdates.project_title as string | null),
      project_location:
        extraFieldUpdates.project_location === undefined
          ? request.project_location
          : (extraFieldUpdates.project_location as string | null),
      po_amount:
        extraFieldUpdates.po_amount === undefined
          ? request.po_amount
          : (extraFieldUpdates.po_amount as number | null),
      current_project_percentage:
        extraFieldUpdates.current_project_percentage === undefined
          ? request.current_project_percentage
          : (extraFieldUpdates.current_project_percentage as number | null),
      project_details:
        extraFieldUpdates.project_details === undefined
          ? request.project_details
          : extraFieldUpdates.project_details,
      subcontractor_progress_completion_percentage:
        extraFieldUpdates.subcontractor_progress_completion_percentage ===
        undefined
          ? request.subcontractor_progress_completion_percentage
          : (extraFieldUpdates.subcontractor_progress_completion_percentage as
              | number
              | null),
      remarks:
        extraFieldUpdates.remarks === undefined
          ? request.remarks
          : (extraFieldUpdates.remarks as string | null),
      date_needed:
        extraFieldUpdates.date_needed === undefined
          ? request.date_needed
          : (extraFieldUpdates.date_needed as string | null),
      urgent_reason:
        extraFieldUpdates.urgent_reason === undefined
          ? request.urgent_reason
          : (extraFieldUpdates.urgent_reason as string | null),
      supplier_bank_details: showPurchasingBankField
        ? serializeSupplierBankDetails(supplierBankDetails)
        : request.supplier_bank_details,
      subcontractor_po_amount:
        parsedSubcontractorPoAmount !== undefined
          ? parsedSubcontractorPoAmount
          : request.subcontractor_po_amount,
      vendorName,
    };

    const updates =
      normalizeUserRole(profile.role) === "operations_manager" &&
      !request.project_manager_approved_by &&
      (request.status === "project_manager_approved" ||
        request.status === "purchasing_officer_approved")
        ? {
            project_manager_approved_by: profile.id,
            project_manager_approved_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }
        : buildFundRequestApprovalUpdates(request.status, profile.id, {
            supplierBankDetails: showPurchasingBankField
              ? serializeSupplierBankDetails(supplierBankDetails)
              : null,
            subcontractorPoAmount: parsedSubcontractorPoAmount,
            returnSnapshotSource: snapshotSource,
            returnCorrection: request.return_correction,
            extraFieldUpdates,
          });
    if (!updates) return;

    setActing(true);
    // Only apply if the request is still at the status this approver saw.
    const { data: changed, error: updateError } = await supabase
      .from("fund_requests")
      .update(updates as never)
      .eq("id", request.id)
      .eq("status", request.status)
      .select("id");
    const error =
      updateError ??
      (changed?.length
        ? null
        : new Error(STALE_REQUEST_MESSAGE));
    setActing(false);

    if (error) {
      toast.error(failMessage(error, "Failed to approve"));
      return;
    }

    const nextStatus = (updates.status as FundRequestRow["status"] | undefined) ?? request.status;
    toast.success(
      nextStatus === "management_approved"
        ? isUpperManagementFinalReview
          ? "Review completed."
          : "Fund request fully approved."
        : normalizeUserRole(profile.role) === "operations_manager" &&
            request.status === "purchasing_officer_approved"
          ? "Operations Manager approval recorded."
          : "Approved. Moved to next step."
    );
    setRequest({
      ...request,
      ...updates,
      status: nextStatus,
    } as FundRequestRow);
    await bustCache();
  };

  const handleSetSeparateCheque = async (enabled: boolean): Promise<boolean> => {
    if (!request) return false;
    const { error } = await supabase
      .from("fund_requests")
      .update({
        separate_cheque: enabled,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", request.id);
    if (error) {
      toast.error(
        enabled
          ? "Unable to mark this request for a separate cheque"
          : "Unable to include this request in the combined cheque"
      );
      return false;
    }
    setRequest({ ...request, separate_cheque: enabled });
    setLinkedPaymentCheckPeers((current) =>
      current.map((peer) =>
        peer.id === request.id ? { ...peer, separate_cheque: enabled } : peer
      )
    );
    await bustCache();
    return true;
  };

  const handleDisposal = async (action: FundRequestDisposalAction) => {
    if (!request || !profile?.id) return;

    if (action === "return") {
      const correctionValidation = validateFundRequestReturnCorrection(
        returnCorrectionInput
      );
      if (!correctionValidation.ok) {
        toast.error(correctionValidation.message);
        return;
      }
    } else {
      const validation = validateFundRequestDisposalReason(
        request.status,
        action,
        rejectReason
      );
      if (!validation.ok) {
        toast.error(validation.message);
        return;
      }
    }

    setRejecting(true);
    const undoSnapshot = buildFundRequestRejectionUndoSnapshot(request);
    const returnToOperationsManager = Boolean(
      requesterRouting &&
        shouldReturnFundRequestToOperationsManager(
          request,
          requesterRouting.requiresOperationsManagerApproval
        )
    );
    const returnCorrection =
      action === "return"
        ? buildFundRequestReturnCorrection(returnCorrectionInput, {
            ...request,
            vendorName,
          })
        : null;
    const updates =
      action === "return"
        ? buildFundRequestUpperManagementReturnUpdates(
            profile.id,
            formatFundRequestReturnReason(returnCorrectionInput),
            undoSnapshot,
            request,
            { returnToOperationsManager, returnCorrection }
          )
        : buildFundRequestRejectUpdates(profile.id, rejectReason, request);

    // Only apply if the request is still at the status this approver saw.
    const { data: changed, error: updateError } = await supabase
      .from("fund_requests")
      .update(updates as never)
      .eq("id", request.id)
      .eq("status", request.status)
      .select("id");
    const error =
      updateError ??
      (changed?.length
        ? null
        : new Error(STALE_REQUEST_MESSAGE));
    setRejecting(false);

    if (error) {
      toast.error(
        failMessage(
          error,
          action === "return" ? "Failed to return request to purchasing" : "Failed to reject"
        )
      );
      return;
    }

    toast.success(
      action === "return"
        ? returnToOperationsManager
          ? "Returned to operations manager for approval."
          : "Returned to purchasing officer for review."
        : "Fund request rejected."
    );
    setRequest({
      ...request,
      ...(updates as Partial<FundRequestRow>),
    });
    setDisposalForm(null);
    setRejectReason("");
    setReturnCorrectionInput({ fields: [], otherReason: "" });
    await bustCache();
  };

  const handleUndoManagementApproval = async () => {
    if (!request || !profile?.id) return;

    const updates = buildFundRequestUndoManagementApprovalUpdates(request);
    if (!updates) {
      toast.error("This request cannot be restored.");
      return;
    }

    setUndoing(true);
    // Only apply if the request is still at the status this approver saw.
    const { data: changed, error: updateError } = await supabase
      .from("fund_requests")
      .update(updates as never)
      .eq("id", request.id)
      .eq("status", request.status)
      .select("id");
    const error =
      updateError ??
      (changed?.length
        ? null
        : new Error(STALE_REQUEST_MESSAGE));
    setUndoing(false);

    if (error) {
      toast.error(failMessage(error, "Failed to undo approval."));
      return;
    }

    toast.success("Approval undone. Request returned to pending final approval.");
    setRequest({
      ...request,
      ...(updates as Partial<FundRequestRow>),
    });
    await bustCache();
  };

  const handleUndoRejection = async () => {
    if (!request || !profile?.id) return;

    const updates = buildFundRequestUndoRejectionUpdates(request, profile.id);
    if (!updates) {
      toast.error("This request cannot be restored.");
      return;
    }

    setUndoing(true);
    // Only apply if the request is still at the status this approver saw.
    const { data: changed, error: updateError } = await supabase
      .from("fund_requests")
      .update(updates as never)
      .eq("id", request.id)
      .eq("status", request.status)
      .select("id");
    const error =
      updateError ??
      (changed?.length
        ? null
        : new Error(STALE_REQUEST_MESSAGE));
    setUndoing(false);

    if (error) {
      toast.error(failMessage(error, "Failed to undo rejection."));
      return;
    }

    toast.success("Rejection undone. Request restored to its previous step.");
    setRequest({
      ...request,
      ...(updates as Partial<FundRequestRow>),
    });
    setDisposalForm(null);
    setRejectReason("");
    await bustCache();
  };

  const canEditPurchasingDetails = canPurchasingOfficerEditDetails(
    profile?.role,
    request?.status
  );
  const canEditUmProjectDetails =
    Boolean(request) &&
    canUpperManagementEditProjectDetails(profile?.role, request?.status) &&
    shouldShowFundRequestProjectReferenceFields(request?.reference_mode);

  const handleSaveDetails = async (form: EditableFundRequestDetailsForm) => {
    if (!request) return;

    setSavingDetails(true);
    try {
      const cleaned = await saveFundRequestDetails(
        supabase,
        request.id,
        form.items,
        form.deductions
      );
      setRequest({
        ...request,
        details: cleaned.details,
        total_requested_amount: cleaned.total,
        updated_at: new Date().toISOString(),
      });
      const nextForm = toEditableFundRequestDetailsForm(cleaned.details);
      setEditableDetails(nextForm.items);
      setEditableDeductions(nextForm.deductions);
      toast.success("Line items updated.");
      await bustCache();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save line items."
      );
    } finally {
      setSavingDetails(false);
    }
  };

  if (loading || profileLoading)
    return <div className="animate-pulse h-8 w-48 bg-muted rounded" />;
  if (!request) {
    return (
      <div className="space-y-4">
        <Link
          href={backHref}
          className="text-muted-foreground hover:text-foreground text-sm"
        >
          {backLabel}
        </Link>
        {loadFailed ? (
          <LoadError what="this fund request" onRetry={retryLoad} />
        ) : (
          <p className="text-destructive">Fund request not found.</p>
        )}
      </div>
    );
  }

  const details = (request.details as FundRequestDetailItem[] | null) ?? [];
  const returnCorrection = parseFundRequestReturnCorrection(request.return_correction);
  const showReturnChanges =
    request.status === "purchasing_officer_approved" &&
    Boolean(
      returnCorrection?.corrections &&
        Object.keys(returnCorrection.corrections).length > 0
    );
  const referenceModeLabel = getFundRequestReferenceModeLabel(request.reference_mode);
  const showProjectReferenceFields = shouldShowFundRequestProjectReferenceFields(
    request.reference_mode
  );
  const showSubcontractorFields =
    showProjectReferenceFields &&
    isSubcontractorPaymentPurpose(request.purpose);
  const viewerRole = normalizeUserRole(profile?.role);
  const canEditReturnedFields =
    returnedToPurchasing && viewerRole === "purchasing_officer";
  const showSubcontractorInvoiceTracking = Boolean(
    showSubcontractorFields &&
      (viewerRole === "purchasing_officer" ||
        viewerRole === "upper_management" ||
        viewerRole === "admin")
  );
  const canUndoRejection = canUndoFundRequestRejection(
    profile?.role,
    profile?.id,
    request
  );
  const canUndoApproval = canUndoFundRequestManagementApproval(
    profile?.role,
    profile?.id,
    request
  );
  const undoRejectionLabel = getFundRequestUndoRejectionLabel(request);

  return (
    <div className={cn(dbPageWrapper)}>
      <Link
        href={backHref}
        className="text-muted-foreground hover:text-foreground text-sm"
      >
        {backLabel}
      </Link>
      <Card className={cn("w-full", dbFormCard)}>
        <CardHeader>
          <CardTitle>Fund request</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-muted-foreground">
              Requested by {requesterName} on{" "}
              {formatFundRequestSubmittedAtLabel(request)}
            </p>
            <Badge
              variant={getFundRequestStatusBadgeVariant(request.status)}
              className={cn("w-fit", getFundRequestStatusBadgeClass(request.status))}
            >
              {STATUS_LABELS[request.status] ?? request.status}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <FundRequestCorrectionMark
            field="purpose"
            correction={returnCorrection}
            returned={returnedToPurchasing}
            showChanges={showReturnChanges}
            editable={canEditReturnedFields}
            editValue={correctionEdits.purpose}
            onEditValueChange={(value) =>
              setCorrectionEdits((current) => ({ ...current, purpose: value }))
            }
          >
            <FundRequestField
              label={FUND_REQUEST_FIELD_LABELS.purpose}
              value={request.purpose}
            />
          </FundRequestCorrectionMark>
          <FundRequestCorrectionMark
            field="referenceBasis"
            correction={returnCorrection}
            returned={returnedToPurchasing}
            showChanges={showReturnChanges}
          >
            <FundRequestField
              label={FUND_REQUEST_FIELD_LABELS.referenceBasis}
              value={referenceModeLabel}
            />
          </FundRequestCorrectionMark>

            {projectInfo && showProjectReferenceFields && (
              <div className="rounded-lg border bg-info/10 dark:bg-info/20 p-4">
                <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Linked Project — Budget Context</h4>
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground">Project:</span>
                    <p className="font-medium uppercase">{projectInfo.code} — {projectInfo.name}</p>
                  </div>
                  {projectInfo.site_address && (
                    <div>
                      <span className="text-muted-foreground">Location:</span>
                      <p className="uppercase">{projectInfo.site_address}</p>
                    </div>
                  )}
                  {projectInfo.contract_value != null && (
                    <div>
                      <span className="text-muted-foreground">Contract Value:</span>
                      <p className="font-medium">₱{Number(projectInfo.contract_value).toLocaleString()}</p>
                    </div>
                  )}
                  <div>
                    <span className="text-muted-foreground">This Request:</span>
                    <p className="font-medium">₱{Number(request.total_requested_amount).toLocaleString()}</p>
                  </div>
                </div>
              </div>
            )}

            {showProjectReferenceFields ? (
              <FundRequestCorrectionGroup
                fields={[
                  "poNumber",
                  "projectTitle",
                  "projectLocation",
                  "poAmount",
                  "projectCompletion",
                  "subcontractorName",
                  "subcontractorProgress",
                  "subcontractorPoAmount",
                  "progressBillingMilestone",
                  "billingInvoiceNumber",
                ]}
                correction={returnCorrection}
                returned={returnedToPurchasing}
                showChanges={showReturnChanges}
              >
                <FundRequestProjectDetailsDisplay
                  request={request}
                  vendorName={vendorName}
                  showSubcontractorFields={showSubcontractorFields}
                  showSubcontractorPoAmount={showSubcontractorPoAmountOnReview}
                  editableSubcontractorPoAmount={showPurchasingSubcontractorPoField}
                  subcontractorPoAmountInput={subcontractorPoAmount}
                  onSubcontractorPoAmountInputChange={setSubcontractorPoAmount}
                  showSubcontractorInvoiceTracking={showSubcontractorInvoiceTracking}
                  editableProjectDetails={canEditUmProjectDetails}
                  projectDetailRows={editableProjectRows}
                  onProjectDetailRowsChange={setEditableProjectRows}
                />
              </FundRequestCorrectionGroup>
            ) : null}
            <FundRequestCorrectionMark
              field="totalRequested"
              correction={returnCorrection}
              returned={returnedToPurchasing}
              showChanges={showReturnChanges}
            >
              <FundRequestDetailsSection
                details={details}
                totalRequestedAmount={request.total_requested_amount}
                editable={canEditPurchasingDetails}
                saving={savingDetails}
                editableDetails={editableDetails}
                editableDeductions={editableDeductions}
                onEditableDetailsChange={setEditableDetails}
                onEditableDeductionsChange={setEditableDeductions}
                onSave={handleSaveDetails}
              />
            </FundRequestCorrectionMark>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FundRequestCorrectionMark
                field="remarks"
                correction={returnCorrection}
                returned={returnedToPurchasing}
                showChanges={showReturnChanges}
                editable={canEditReturnedFields}
                editValue={correctionEdits.remarks}
                onEditValueChange={(value) =>
                  setCorrectionEdits((current) => ({ ...current, remarks: value }))
                }
                className="sm:col-span-2"
              >
                <div>
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Remarks</h4>
                  <p className="mt-1">{request.remarks || "—"}</p>
                </div>
              </FundRequestCorrectionMark>
              <FundRequestCorrectionMark
                field="dateNeeded"
                correction={returnCorrection}
                returned={returnedToPurchasing}
                showChanges={showReturnChanges}
                editable={canEditReturnedFields}
                editType="date"
                editValue={correctionEdits.dateNeeded}
                onEditValueChange={(value) =>
                  setCorrectionEdits((current) => ({ ...current, dateNeeded: value }))
                }
              >
                <div>
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Date Needed</h4>
                  <p className="mt-1">{request.date_needed ? format(new Date(request.date_needed), "MMM d, yyyy") : "—"}</p>
                </div>
              </FundRequestCorrectionMark>
              <FundRequestCorrectionMark
                field="urgentReason"
                correction={returnCorrection}
                returned={returnedToPurchasing}
                showChanges={showReturnChanges}
                editable={canEditReturnedFields}
                editValue={correctionEdits.urgentReason}
                onEditValueChange={(value) =>
                  setCorrectionEdits((current) => ({
                    ...current,
                    urgentReason: value,
                  }))
                }
                className="sm:col-span-2"
              >
                <div>
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Reason for Urgency</h4>
                  <p className="mt-1">{request.urgent_reason || "—"}</p>
                </div>
              </FundRequestCorrectionMark>
            </div>
            <FundRequestCorrectionMark
              field="supplierBankDetails"
              correction={returnCorrection}
              returned={returnedToPurchasing}
              showChanges={showReturnChanges}
            >
              {showPurchasingBankField ? (
                <div className="rounded-lg border bg-muted/20 px-3 py-2.5">
                  <FundRequestBankDetailsFields
                    value={supplierBankDetails}
                    onChange={setSupplierBankDetails}
                    idPrefix="supplier-bank"
                  />
                </div>
              ) : hasFundRequestBankDetails(request.supplier_bank_details) ? (
                <div className="rounded-lg border bg-muted/20 px-3 py-2.5">
                  <FundRequestBankDetailsDisplay
                    value={request.supplier_bank_details}
                  />
                </div>
              ) : null}
            </FundRequestCorrectionMark>
            {filesFailed ? (
              <LoadError
                what="the attached files"
                note="This request may have files. Try again before you decide on it."
                onRetry={() => loadFilesRef.current()}
              />
            ) : null}
            {!filesFailed && supportingDocuments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No documents attached.</p>
            ) : null}
            {!filesFailed || supportingDocuments.length > 0 ? (
              <FundRequestSupportingDocuments documents={supportingDocuments} />
            ) : null}
            {showPaymentCheckSection && !filesFailed ? (
              <FundRequestPaymentCheckSection
                requestId={request.id}
                documents={documents}
                canUpload={canUploadPaymentCheck}
                canDelete={canDeleteFundRequestPaymentCheck(profile?.role, request.status)}
                linkedRequestIds={linkedPaymentCheckRequestIds}
                printMode={
                  linkedPaymentCheckRequestIds.length > 1 ? "separate" : "combined"
                }
                isSeparateCheque={isFundRequestSeparateCheque(request)}
                checkAmount={Number(request.total_requested_amount) || 0}
                payeeTotal={linkedPaymentCheckAmount}
                combinedChequeAfter={getFundRequestCombinedChequeAmount(
                  linkedPaymentCheckPeers.map((peer) =>
                    peer.id === request.id
                      ? { ...peer, separate_cheque: true }
                      : peer
                  )
                )}
                checkPayeeName={getFundRequestPayeeAccountName(request) ?? ""}
                onMarkSeparateCheque={() => handleSetSeparateCheque(true)}
                onClearSeparateCheque={() => handleSetSeparateCheque(false)}
                onDocumentsChange={setDocuments}
              />
            ) : null}
            <FundRequestApprovalHistory
              request={request}
              requesterName={requesterName}
              requesterUserId={requesterUserId}
              requesterIsOperationsManager={requesterIsOperationsManager}
              approverNames={approverNames}
            />
            {request ? (
              <FundRequestCutoffAdjustmentActions
                request={request}
                onChanged={(updated) => {
                  setRequest(updated);
                  void bustCache();
                }}
              />
            ) : null}
            {returnedToPurchasing && (request.return_reason || request.rejection_reason) ? (
              <div className="rounded-lg border border-warning/40 bg-warning/10 p-3">
                <FundRequestField
                  label="Returned by upper management"
                  value={request.return_reason || request.rejection_reason || ""}
                />
              </div>
            ) : null}

            {isFundRequestRejected(request) && request.rejection_reason && (
              <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 space-y-3">
                <FundRequestField
                  label="Rejection Reason"
                  value={request.rejection_reason}
                  className="[&_h4]:text-destructive"
                />
                {canUndoRejection ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={undoing}
                    onClick={() => setPendingUndoKind("rejection")}
                  >
                    {undoing ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    {undoRejectionLabel}
                  </Button>
                ) : null}
              </div>
            )}

            {request.status === "management_approved" && canUndoApproval ? (
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={undoing}
                  onClick={() => setPendingUndoKind("approval")}
                >
                  {undoing ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Undo approval
                </Button>
              </div>
            ) : null}

            {!canActEffective && blockedPendingOperationsManagerApproval ? (
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-2">
                {approvalActionCopy.eyebrow ? (
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                    {approvalActionCopy.eyebrow}
                  </p>
                ) : null}
                <h4 className="font-semibold text-sm text-foreground">
                  {approvalActionCopy.title}
                </h4>
                {approvalActionCopy.description ? (
                  <p className="text-sm text-muted-foreground">
                    {approvalActionCopy.description}
                  </p>
                ) : null}
              </div>
            ) : null}

            {canActEffective ? (
              <div
                className={cn(
                  "rounded-lg border p-4 space-y-4",
                  approvalActionCopy.urgent
                    ? "border-primary/50 bg-primary/10"
                    : "border-primary/20 bg-primary/5"
                )}
              >
                <div>
                  {approvalActionCopy.eyebrow ? (
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                      {approvalActionCopy.eyebrow}
                    </p>
                  ) : null}
                  <h4
                    className={cn(
                      "font-semibold",
                      approvalActionCopy.urgent
                        ? "mt-1 text-lg uppercase tracking-wide text-destructive"
                        : "text-sm text-foreground"
                    )}
                  >
                    {approvalActionCopy.title}
                  </h4>
                  {approvalActionCopy.description ? (
                    <p
                      className={cn(
                        "mt-1 text-sm",
                        approvalActionCopy.urgent
                          ? "text-foreground/90"
                          : "text-muted-foreground"
                      )}
                    >
                      {approvalActionCopy.description}
                    </p>
                  ) : null}
                  {approveBlockedBySubcontractorPoAmount ? (
                    <p className="mt-2 text-sm text-foreground">
                      Enter the Subcontractor P.O. Amount above before you can approve
                      this subcontractor payment request.
                    </p>
                  ) : null}
                </div>

                {disposalForm ? (
                  <div className="space-y-2">
                    {disposalForm === "return" ? (
                      <FundRequestReturnCorrectionForm
                        value={returnCorrectionInput}
                        onChange={setReturnCorrectionInput}
                      />
                    ) : (
                      <>
                        <Label htmlFor="reject_reason">
                          {request
                            ? getFundRequestDisposalReasonLabel(
                                request.status,
                                disposalForm
                              )
                            : "Reason"}
                        </Label>
                        <Input
                          id="reject_reason"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder={
                            request
                              ? getFundRequestDisposalReasonPlaceholder(
                                  request.status,
                                  disposalForm
                                )
                              : "Reason"
                          }
                        />
                      </>
                    )}
                    <div className={dbToolbarActions}>
                      <Button
                        variant={disposalForm === "return" ? "default" : "destructive"}
                        disabled={rejecting}
                        className={dbHeaderButton}
                        onClick={() => void handleDisposal(disposalForm)}
                      >
                        {rejecting ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : disposalForm === "return" ? (
                          "Confirm return"
                        ) : (
                          "Confirm reject"
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={rejecting}
                        className={dbHeaderButton}
                        onClick={() => {
                          setDisposalForm(null);
                          setRejectReason("");
                          setReturnCorrectionInput({ fields: [], otherReason: "" });
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : isUpperManagementFinalReview ? (
                  <div className={dbToolbarActions}>
                    <Button
                      disabled={acting}
                      variant="outline"
                      className={dbHeaderButton}
                      onClick={() => setDisposalForm("return")}
                    >
                      Return to Purchasing
                    </Button>
                    <Button
                      disabled={acting || approveBlockedBySubcontractorPoAmount}
                      className={dbHeaderButton}
                      onClick={() => setPendingApproveConfirm(true)}
                    >
                      {acting ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : null}
                      Approve
                    </Button>
                    <Button
                      disabled={acting}
                      variant="destructive"
                      className={dbHeaderButton}
                      onClick={() => setDisposalForm("reject")}
                    >
                      Reject
                    </Button>
                  </div>
                ) : (
                  <div className={dbToolbarActions}>
                    <Button disabled={acting || approveBlockedBySubcontractorPoAmount} className={dbHeaderButton} onClick={() => setPendingApproveConfirm(true)}>
                      {acting ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : null}
                      {returnedToPurchasing
                        ? "Resubmit to Upper Management"
                        : "Approve"}
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={acting}
                      className={dbHeaderButton}
                      onClick={() => setDisposalForm("reject")}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ) : null}
          </CardContent>
      </Card>
      <AlertDialog
        open={pendingApproveConfirm}
        onOpenChange={(open) => !open && setPendingApproveConfirm(false)}
      >
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {returnedToPurchasing
                ? "Resubmit to Upper Management?"
                : "Approve request?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {returnedToPurchasing
                ? "This will send the corrected request back to Upper Management for final approval."
                : "This will approve the fund request and move it to the next step."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setPendingApproveConfirm(false);
                void handleApprove();
              }}
            >
              {returnedToPurchasing ? "Resubmit" : "Approve"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={Boolean(pendingUndoKind)}
        onOpenChange={(open) => !open && setPendingUndoKind(null)}
      >
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingUndoKind === "approval" ? "Undo approval?" : "Undo rejection?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingUndoKind === "approval"
                ? "This will move the request back to pending final approval."
                : "Are you sure you want to undo this rejection? The request will return to the previous approval step."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const kind = pendingUndoKind;
                setPendingUndoKind(null);
                if (kind === "approval") {
                  void handleUndoManagementApproval();
                  return;
                }
                if (kind === "rejection") {
                  void handleUndoRejection();
                }
              }}
            >
              Undo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
