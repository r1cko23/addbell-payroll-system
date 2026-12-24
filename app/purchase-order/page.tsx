"use client";

import { Suspense, useState, useRef, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { createClient } from "@/lib/supabase/client";
import { useSuppliersForPO } from "@/lib/hooks/useVendors";
import { useActiveClients } from "@/lib/hooks/useClients";
import {
  formatPoYearMonth,
  nextInternalPoNumber,
} from "@/lib/internal-po-number";
import {
  formatPoDateText,
  issuedAtFromPoDateText,
} from "@/lib/purchase-order-date";
import { purchaseOrderChanges } from "@/lib/purchase-order-changes";
import {
  MANUAL_PAYMENT_TERMS_VALUE,
  PURCHASE_ORDER_PAYMENT_TERM_OPTIONS,
  paymentTermsFromSelectValue,
  paymentTermsToSelectValue,
} from "@/lib/purchase-order-payment-terms";
import { PoMasterlistJobPicker } from "@/components/purchase-order/PoMasterlistJobPicker";
import { PoDateInput } from "@/components/purchase-order/PoDateInput";
import { VendorFormDialog } from "@/components/vendor-directory/VendorFormDialog";
import type { VendorRecord } from "@/components/vendor-directory/vendor-directory-config";
import {
  FOR_COMPLETION_OF_DETAILS,
  buildInternalPoMasterlistLink,
  catalogProjectIdForInternalPo,
  fillInternalPurchaseOrderFromMasterlistJob,
  internalPoLinkLabel,
  internalPoSaveError,
  purchaseOrderVendorLabel,
} from "@/lib/purchase-order-job-fill";
import type { PoMasterlistJob } from "@/types/po-masterlist";
import { useSessionLoader } from "@/lib/hooks/useSessionLoader";
import { useProfile } from "@/lib/hooks/useProfile";
import { bustCache } from "@/lib/cache-client";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DbDesktopBlock, DbMobileBlock } from "@/components/dashboard/DashboardViewport";
import { DashboardMobileField } from "@/components/dashboard/DashboardMobileField";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { dbHeaderActions, dbHeaderButton, dbPageWrapper } from "@/lib/dashboard-ui";
import { cn } from "@/lib/utils";
import { useUnsavedGuard } from "@/lib/hooks/useUnsavedGuard";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { PurchaseOrderPrint } from "@/components/PurchaseOrderPrint";
import {
  DEFAULT_COMPANY,
  DEFAULT_PAYMENT_TERMS,
  type PurchaseOrder,
  type PurchaseOrderVendor,
  type PurchaseOrderLineItem,
} from "@/types/purchase-order";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSubtitle } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label, RequiredMark } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, Hash, Save, Search, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { normalizePOData, normalizeText } from "@/utils/po-format";
import { PO_VAT_MODES, poVatTotals, type PoVatMode } from "@/lib/po-vat";
import { primaryVendorEmail, primaryVendorPhone } from "@/lib/vendor-contacts";

/** Select items can't have an empty value. */
const NO_STAFF = "__none__";
const emptyVendor: PurchaseOrderVendor = { name: "", contactPerson: "", tin: "", address: "", phone: "", email: "" };
const emptyItem = (n: number): PurchaseOrderLineItem => ({ itemNo: n, description: "", qty: "", unitPrice: 0, totalAmount: 0 });

interface PORow {
  id: string; po_number: string; po_date: string; status: string; subtotal: number; total_amount: number;
  vendor_id: string | null; project_id: string | null; project_title: string | null;
  vendors: { name: string } | null;
  vendor_snapshot: { name?: string | null } | null;
  projects: { name: string; code: string } | null;
  masterlist_link_status: "linked" | "needs_review" | null;
  masterlist_link_note: string | null;
  created_at: string;
}

/** The saved PO being changed; saving it adds the next version. */
type EditingPO = { id: string; version: number; status: string; document: PurchaseOrder };

const STATUS_COLORS: Record<string, "default" | "secondary" | "destructive"> = {
  draft: "secondary", approved: "default", posted: "default", cancelled: "destructive",
};

export default function PurchaseOrderPage() {
  return (
    <Suspense fallback={null}>
      <PurchaseOrderPageContent />
    </Suspense>
  );
}

function PurchaseOrderPageContent() {
  const supabase = createClient();
  const router = useRouter();
  const editId = useSearchParams().get("edit");
  const { profile, loading: profileLoading } = useProfile();
  const { canCreate, canRead, canUpdate, loading: permissionsLoading } = usePermissions();
  const [view, setView] = useState<"list" | "create">("list");
  const canReadPurchaseOrders = canRead("purchase_orders");
  const canCreatePurchaseOrders = canCreate("purchase_orders");
  const canCreateVendors = canCreate("vendors");

  // ----- LIST STATE -----
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const userId = profile?.id ?? null;
  const poListCacheKey =
    userId && canReadPurchaseOrders && !permissionsLoading
      ? `purchase-orders:${userId}`
      : null;

  const loadPOList = useCallback(async () => {
    const { data, error } = await supabase
      .from("purchase_orders")
      .select("id, po_number, po_date, status, subtotal, total_amount, vendor_id, project_id, project_title, masterlist_link_status, masterlist_link_note, created_at, vendor_snapshot, vendors ( name ), projects ( name, code )")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data as unknown as PORow[]) ?? [];
  }, [supabase]);

  const {
    data: poListData,
    loading: poListLoading,
    error: poListError,
  } = useSessionLoader(poListCacheKey, loadPOList, {
    enabled: !!poListCacheKey,
  });
  const poList = poListData ?? [];
  const listLoading = profileLoading || permissionsLoading || poListLoading;

  useEffect(() => {
    if (!canCreatePurchaseOrders && view === "create") {
      setView("list");
    }
  }, [canCreatePurchaseOrders, view]);

  const filteredPOs = poList.filter((po) => {
    if (statusFilter !== "all" && po.status !== statusFilter) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const match = (po.po_number || "").toLowerCase().includes(term)
        || (purchaseOrderVendorLabel(po).toLowerCase().includes(term))
        || (po.projects?.name || po.project_title || "").toLowerCase().includes(term);
      if (!match) return false;
    }
    return true;
  });

  // ----- CREATE FORM STATE -----
  const [editing, setEditing] = useState<EditingPO | null>(null);
  const vendorCardRef = useRef<HTMLDivElement>(null);
  const paymentTermsInputRef = useRef<HTMLTextAreaElement>(null);
  const poReferenceEnabled = view === "create" && canCreatePurchaseOrders;
  const { data: vendors = [], refetch: refetchVendors } = useSuppliersForPO({
    enabled: poReferenceEnabled,
  });
  const [addVendorOpen, setAddVendorOpen] = useState(false);
  const { data: clients = [] } = useActiveClients({ enabled: poReferenceEnabled });
  const [selectedVendorId, setSelectedVendorId] = useState<string>("");
  const [selectedJob, setSelectedJob] = useState<PoMasterlistJob | null>(null);
  const [notLinkedYet, setNotLinkedYet] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedClientPoCode, setSelectedClientPoCode] = useState("");
  const [poNumber, setPoNumber] = useState("");
  const [isGeneratingPoNumber, setIsGeneratingPoNumber] = useState(false);
  const [date, setDate] = useState(() => formatPoDateText(new Date()));
  const [vendor, setVendor] = useState<PurchaseOrderVendor>(emptyVendor);
  const [requisitioner, setRequisitioner] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [deliverTo, setDeliverTo] = useState("");
  const [items, setItems] = useState<PurchaseOrderLineItem[]>([emptyItem(1)]);
  const [vatMode, setVatMode] = useState<PoVatMode>("vat_inclusive");
  const [paymentTerms, setPaymentTerms] = useState(DEFAULT_PAYMENT_TERMS);
  const [paymentTermsManual, setPaymentTermsManual] = useState(false);
  const [preparedBy, setPreparedBy] = useState("Josefina E. Conte");
  const [approvedBy, setApprovedBy] = useState("Diosdado B. Leonardo");
  const [approvedByTitle, setApprovedByTitle] = useState("President");
  const [isSavingPO, setIsSavingPO] = useState(false);

  const updateItem = useCallback((index: number, updates: Partial<PurchaseOrderLineItem>) => {
    setItems((prev) => {
      const next = [...prev];
      const item = { ...next[index], ...updates };
      if (updates.qty !== undefined || updates.unitPrice !== undefined) {
        item.totalAmount = (parseFloat(String(item.qty)) || 0) * (item.unitPrice || 0);
      }
      next[index] = item;
      return next;
    });
  }, []);

  const addItem = useCallback(() => { setItems((prev) => [...prev, emptyItem(prev.length + 1)]); }, []);
  const removeItem = useCallback((index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index).map((it, i) => ({ ...it, itemNo: i + 1 })));
  }, [items.length]);

  const applyVendorRecord = useCallback((
    record: {
      id: string;
      name: string;
      contact_person?: string | null;
      tin?: string | null;
      address?: string | null;
      phones?: string[] | null;
      phone?: string | null;
      emails?: string[] | null;
      email?: string | null;
    }
  ) => {
    setSelectedVendorId(record.id);
    setVendor({
      name: record.name,
      contactPerson: record.contact_person ?? "",
      tin: record.tin ?? "",
      address: record.address ?? "",
      phone: primaryVendorPhone(record.phones, record.phone),
      email: primaryVendorEmail(record.emails, record.email),
    });
  }, []);

  const handleSelectVendor = useCallback((id: string) => {
    const v = vendors.find((x) => x.id === id);
    if (v) applyVendorRecord(v);
  }, [applyVendorRecord, vendors]);

  const handleAddVendor = useCallback(() => {
    if (!canCreateVendors) {
      toast.error("You do not have permission to add vendors.");
      return;
    }
    setAddVendorOpen(true);
  }, [canCreateVendors]);

  const handleVendorCreated = useCallback(async (record: VendorRecord) => {
    applyVendorRecord(record);
    await refetchVendors();
    vendorCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [applyVendorRecord, refetchVendors]);

  const handleSelectClient = useCallback((id: string) => {
    setSelectedClientId(id);
    const client = clients.find((row) => row.id === id);
    setSelectedClientPoCode(client?.client_code?.trim() ?? "");
  }, [clients]);

  const handleSelectJob = useCallback((job: PoMasterlistJob | null) => {
    setNotLinkedYet(!job);
    if (!editing) setPoNumber(""); // the number carries the client's code, which may differ now
    if (!job) {
      setSelectedJob(null);
      setSelectedClientId("");
      setSelectedClientPoCode("");
      return;
    }
    const fill = fillInternalPurchaseOrderFromMasterlistJob(job);
    setSelectedJob(job);
    if (!editing) setDate(formatPoDateText(new Date())); // locked from here, so don't keep a typed date
    setSelectedClientId(
      job.client_id && clients.some((row) => row.id === job.client_id)
        ? job.client_id
        : ""
    );
    setSelectedClientPoCode("");
    setProjectTitle(fill.projectTitle);
    setDeliverTo(fill.deliverTo);
    if (fill.paymentTerms) {
      setPaymentTerms(fill.paymentTerms);
      setPaymentTermsManual(
        paymentTermsToSelectValue(fill.paymentTerms) === MANUAL_PAYMENT_TERMS_VALUE
      );
    }
    if (job.client_id) {
      const known = clients.find((row) => row.id === job.client_id);
      if (known?.client_code?.trim()) {
        setSelectedClientPoCode(known.client_code.trim());
        return;
      }
      void supabase
        .from("clients")
        .select("client_code")
        .eq("id", job.client_id)
        .maybeSingle()
        .then(({ data }) => {
          setSelectedClientPoCode(data?.client_code?.trim() ?? "");
        });
    }
  }, [clients, editing, supabase]);

  const handleGeneratePONumber = useCallback(async () => {
    const clientPoCode = selectedClientPoCode.trim();
    if (!clientPoCode) {
      toast.error("Select a client with a PO code first.");
      return;
    }
    setIsGeneratingPoNumber(true);
    try {
      const issuedAt = issuedAtFromPoDateText(date);
      const yearMonth = formatPoYearMonth(issuedAt);
      const { data, error } = await supabase
        .from("purchase_orders")
        .select("po_number")
        .ilike("po_number", `ADDPO-${yearMonth}-%`);
      if (error) throw error;
      const generated = nextInternalPoNumber({
        issuedAt,
        clientPoCode,
        existingPoNumbers: (data ?? []).map((row) => row.po_number),
      });
      setPoNumber(generated);
      toast.success(`Generated: ${generated}`);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to generate PO number.";
      toast.error(message);
    } finally {
      setIsGeneratingPoNumber(false);
    }
  }, [date, selectedClientPoCode, supabase]);

  const poData: PurchaseOrder = {
    poNumber, date, vendor, requisitioner, company: DEFAULT_COMPANY, projectTitle, deliverTo,
    items: items.map((it, i) => ({ ...it, itemNo: i + 1, totalAmount: (parseFloat(String(it.qty)) || 0) * (it.unitPrice || 0) })),
    vatMode, paymentTerms: paymentTermsManual ? paymentTerms.map((term) => term.toUpperCase()) : paymentTerms, preparedBy, approvedBy, approvedByTitle,
    printTimestamp: new Date().toISOString(),
    clientPoNumber: selectedJob?.po_number.trim() || undefined,
  };

  // What was on the form when it opened, to tell whether anything would be lost.
  const formKey = JSON.stringify([selectedVendorId, selectedJob?.id, notLinkedYet, date, vendor, requisitioner, projectTitle, deliverTo, items, vatMode, paymentTerms]);
  const [openedKey, setOpenedKey] = useState(formKey);
  useEffect(() => {
    if (view === "create") setOpenedKey(formKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a form opens, not on each edit
  }, [view, editing?.id]);
  const confirmLeave = useUnsavedGuard(view === "create" && !isSavingPO && formKey !== openedKey, "purchase order");

  const handleSaveAndPost = useCallback(async () => {
    const saveError = internalPoSaveError({
      vendorId: selectedVendorId,
      vendorName: vendor.name,
      poNumber,
      projectTitle,
      selectedJob,
      notLinkedYet,
      items,
      paymentTerms,
    });
    if (saveError) {
      toast.error(saveError);
      return;
    }
    const document = normalizePOData(poData);
    if (editing && purchaseOrderChanges(editing.document, document).length === 0) {
      toast.info("Nothing changed, so no new version was saved.");
      return;
    }

    if (
      editing &&
      editing.status !== "draft" &&
      !(await askConfirm({
        title: `Save version ${editing.version + 1}?`,
        description: `This purchase order is ${editing.status}. Saving a change puts it back to draft, so it has to be approved again.`,
        confirmLabel: "Save and return to draft",
      }))
    )
      return;

    setIsSavingPO(true);
    try {
      let catalogProjectId: string | null = null;
      if (selectedJob) {
        let catalogIdByPoCode: string | null = null;
        if (!selectedJob.project_id && selectedJob.po_number.trim()) {
          const { data: catalogMatch } = await supabase
            .from("projects")
            .select("id")
            .eq("code", selectedJob.po_number.trim())
            .maybeSingle();
          catalogIdByPoCode = catalogMatch?.id ?? null;
        }
        catalogProjectId = catalogProjectIdForInternalPo(
          selectedJob,
          catalogIdByPoCode
        );
        if (!catalogProjectId) {
          toast.error(
            "This job isn't linked to a project record yet. Open Projects in another tab and save the job once, then save here again. What you typed stays on this page."
          );
          return;
        }
      }
      const masterlistLink = buildInternalPoMasterlistLink(selectedJob);

      const totals = poVatTotals(document.items.reduce((sum, it) => sum + it.totalAmount, 0), document.vatMode);
      const { data: savedId, error: saveFailed } = await supabase.rpc("save_purchase_order" as never, {
        p_id: editing?.id ?? null,
        p_expected_version: editing?.version ?? null,
        p_header: {
          vendor_id: selectedVendorId,
          project_id: catalogProjectId,
          ...masterlistLink,
          subtotal: totals.subtotal,
          vat_amount: totals.vatAmount,
          total_amount: totals.totalAmount,
        },
        p_document: document,
      } as never);
      if (saveFailed) throw saveFailed;

      toast.success(
        editing
          ? `Saved as version ${editing.version + 1}. Use this version from now on.`
          : selectedJob
            ? "Purchase order saved."
            : `Purchase order saved as ${FOR_COMPLETION_OF_DETAILS}.`
      );
      await bustCache();
      router.push(`/purchase-order/${savedId as unknown as string}`);
    } catch (err: unknown) {
      const { code, message } = (err ?? {}) as { code?: string; message?: string };
      const msg =
        code === "23505"
          ? "This vendor already has a PO with that number. Generate a new one."
          : message || "Failed to save PO.";
      toast.error(msg);
    } finally {
      setIsSavingPO(false);
    }
  }, [editing, poData, poNumber, items, paymentTerms, notLinkedYet, selectedJob, selectedVendorId, vendor.name, projectTitle, supabase, router]);

  // Office staff names for the Requisitioner list. The database function returns names only.
  const [staffNames, setStaffNames] = useState<string[]>([]);
  const [staffError, setStaffError] = useState(false);
  useEffect(() => {
    if (view !== "create") return;
    let stale = false;
    void supabase
      .rpc("purchase_order_requisitioners" as never)
      .then(({ data, error }: { data: unknown; error: unknown }) => {
        if (stale) return;
        setStaffError(!!error);
        if (!error) setStaffNames(((data as string[] | null) ?? []).map(normalizeText)); // as saved
      });
    return () => {
      stale = true;
    };
  }, [view, supabase]);
  // A saved name stays selectable after that person leaves.
  const requisitionerOptions =
    requisitioner && !staffNames.includes(requisitioner) ? [requisitioner, ...staffNames] : staffNames;

  const openCreateView = useCallback(() => {
    setEditing(null);
    setSelectedVendorId("");
    setSelectedJob(null);
    setNotLinkedYet(false);
    setSelectedClientId("");
    setSelectedClientPoCode("");
    setPoNumber("");
    setIsGeneratingPoNumber(false);
    setDate(formatPoDateText(new Date()));
    setVendor(emptyVendor);
    setRequisitioner("");
    setProjectTitle("");
    setDeliverTo("");
    setItems([emptyItem(1)]);
    setVatMode("vat_inclusive");
    setPaymentTerms(DEFAULT_PAYMENT_TERMS);
    setPaymentTermsManual(false);
    setPreparedBy("Josefina E. Conte");
    setApprovedBy("Diosdado B. Leonardo");
    setApprovedByTitle("President");
    setAddVendorOpen(false);
    setView("create");
  }, []);

  // "Edit" on a saved PO opens this form with ?edit=<id>, filled from its newest version.
  const canEditPurchaseOrders = canUpdate("purchase_orders");
  useEffect(() => {
    if (!editId) {
      setEditing(null);
      setView("list");
      return;
    }
    if (permissionsLoading) return;
    if (!canEditPurchaseOrders) {
      toast.error("You only have view access to purchase orders.");
      router.replace(`/purchase-order/${editId}`);
      return;
    }
    let stale = false;
    void (async () => {
      const { data, error } = await supabase
        .from("purchase_orders")
        .select("status, vendor_id, project_id, po_masterlist_job_id, current_version, purchase_order_versions ( version_no, document )")
        .eq("id", editId)
        .single();
      if (stale) return;
      const row = data as unknown as {
        status: string;
        vendor_id: string | null;
        project_id: string | null;
        po_masterlist_job_id: string | null;
        current_version: number;
        purchase_order_versions: { version_no: number; document: PurchaseOrder }[];
      } | null;
      const saved = row?.purchase_order_versions.find((v) => v.version_no === row.current_version)?.document;
      if (error || !row || !saved) {
        toast.error("Couldn't open this purchase order for editing. Please try again.");
        router.replace(`/purchase-order/${editId}`);
        return;
      }
      setEditing({ id: editId, version: row.current_version, status: row.status, document: saved });
      setSelectedVendorId(row.vendor_id ?? "");
      setSelectedJob(
        row.po_masterlist_job_id
          ? ({
              id: row.po_masterlist_job_id,
              project_id: row.project_id,
              po_number: saved.clientPoNumber ?? "",
              project_title: saved.projectTitle,
              location: saved.deliverTo,
            } as PoMasterlistJob)
          : null
      );
      setNotLinkedYet(!row.po_masterlist_job_id);
      setPoNumber(saved.poNumber);
      setDate(saved.date);
      setVendor(saved.vendor);
      setRequisitioner(saved.requisitioner);
      setProjectTitle(saved.projectTitle);
      setDeliverTo(saved.deliverTo);
      setItems(saved.items);
      setVatMode(saved.vatMode);
      setPaymentTerms(saved.paymentTerms);
      setPaymentTermsManual(paymentTermsToSelectValue(saved.paymentTerms) === MANUAL_PAYMENT_TERMS_VALUE);
      setPreparedBy(saved.preparedBy);
      setApprovedBy(saved.approvedBy);
      setApprovedByTitle(saved.approvedByTitle);
      setView("create");
    })();
    return () => {
      stale = true;
    };
  }, [editId, permissionsLoading, canEditPurchaseOrders, supabase, router]);

  // ========== LIST VIEW ==========
  const listView = (
    <div className={cn("min-w-0 w-full", dbPageWrapper)}>
      <DashboardPageHeader
        title="Purchase orders"
        description={
          canCreatePurchaseOrders
            ? "Create, view, and manage purchase orders."
            : "View purchase orders."
        }
        actions={
          canCreatePurchaseOrders ? (
            <div className={dbHeaderActions}>
              <Button onClick={openCreateView} className={dbHeaderButton}>
                <Plus className="h-4 w-4 mr-2" />
                New PO
              </Button>
            </div>
          ) : undefined
        }
      />
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search PO#, vendor, project..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="posted">Posted</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {listLoading ? (
            <div className="p-8 text-center text-muted-foreground">Loading...</div>
          ) : poListError ? (
            <div role="alert" className="p-8 text-center text-destructive">
              Couldn&apos;t load purchase orders. Refresh the page to try again.
            </div>
          ) : filteredPOs.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              {searchTerm || statusFilter !== "all" ? "No POs match your filters." : "No purchase orders yet."}
            </div>
          ) : (
            <>
              <DbMobileBlock className="p-4 pt-0">
                <div className="space-y-2">
                  {filteredPOs.map((po) => (
                    <div
                      key={po.id}
                      className="rounded-lg border border-border/80 bg-card p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-xs text-muted-foreground">{po.po_number}</p>
                          <p className="text-sm font-medium text-foreground">
                            {format(new Date(po.created_at), "MMM d, yyyy")}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          <Badge variant={STATUS_COLORS[po.status] ?? "secondary"} className="shrink-0 text-xs capitalize">
                            {po.status}
                          </Badge>
                          {internalPoLinkLabel({
                            masterlist_link_status: po.masterlist_link_status,
                            masterlist_link_note: po.masterlist_link_note,
                          }) === FOR_COMPLETION_OF_DETAILS ? (
                            <Badge variant="outline" className="shrink-0 text-xs">
                              {FOR_COMPLETION_OF_DETAILS}
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-2 space-y-1">
                        <DashboardMobileField label="Vendor" value={purchaseOrderVendorLabel(po)} />
                        <DashboardMobileField
                          label="Project"
                          value={po.projects?.name || po.project_title || "—"}
                        />
                        <DashboardMobileField
                          label="Amount"
                          value={`₱${Number(po.total_amount).toLocaleString()}`}
                        />
                      </div>
                      <Link href={`/purchase-order/${po.id}`} className="mt-3 block">
                        <Button variant="outline" className={cn(dbHeaderButton, "w-full")}>
                          View
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              </DbMobileBlock>
              <DbDesktopBlock>
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="px-4 py-3 font-medium">PO Number</th>
                    <th className="px-4 py-3 font-medium">Date Created</th>
                    <th className="px-4 py-3 font-medium">Vendor</th>
                    <th className="px-4 py-3 font-medium">Project</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {filteredPOs.map((po) => (
                    <tr key={po.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-3 font-mono text-sm">{po.po_number}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{format(new Date(po.created_at), "MMM d, yyyy")}</td>
                      <td className="px-4 py-3 max-w-[180px] truncate">{purchaseOrderVendorLabel(po)}</td>
                      <td className="px-4 py-3 max-w-[180px] truncate">{po.projects?.name || po.project_title || "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium">₱{Number(po.total_amount).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge variant={STATUS_COLORS[po.status] ?? "secondary"} className="text-xs capitalize">{po.status}</Badge>
                          {internalPoLinkLabel({
                            masterlist_link_status: po.masterlist_link_status,
                            masterlist_link_note: po.masterlist_link_note,
                          }) === FOR_COMPLETION_OF_DETAILS ? (
                            <Badge variant="outline" className="text-xs">
                              {FOR_COMPLETION_OF_DETAILS}
                            </Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/purchase-order/${po.id}`} className="text-primary font-medium hover:underline text-sm">View</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
              </DbDesktopBlock>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );

  // ========== CREATE VIEW (existing form) ==========
  const createView = (
    <div className={cn("min-w-0 w-full", dbPageWrapper)}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" aria-label="Back" onClick={async () => {
            if (!(await confirmLeave())) return;
            if (editing) router.push(`/purchase-order/${editing.id}`);
            else setView("list");
          }}><ArrowLeft className="h-5 w-5" /></Button>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{editing ? `Edit ${editing.document.poNumber}` : "New purchase order"}</h1>
            <PageSubtitle className="mt-0.5">
              {editing
                ? `Saving creates version ${editing.version + 1}. Version ${editing.version} stays in the history, view only.`
                : "Save the PO first, then print or download it from its page."}
            </PageSubtitle>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button variant="default" size="lg" onClick={handleSaveAndPost} disabled={isSavingPO}>
            {isSavingPO ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> Saving...</> : <><Save className="mr-2 h-4 w-4" />{editing ? `Save version ${editing.version + 1}` : "Save PO"}</>}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_auto] 2xl:items-start">
      <div className="min-w-0 space-y-6">
        <Card>
          <CardHeader><CardTitle keepCase>Project Details</CardTitle></CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label keepCase required>Link Project</Label>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
                <PoMasterlistJobPicker
                  selectedJob={selectedJob}
                  onSelect={handleSelectJob}
                  notLinkedYet={notLinkedYet}
                  enabled={poReferenceEnabled}
                />
                <Select value={selectedClientId} onValueChange={handleSelectClient} disabled={!!editing || (!notLinkedYet && (!selectedJob || !!selectedJob.client_id))}>
                  <SelectTrigger className="w-full sm:w-[240px]"><SelectValue placeholder="Select client..." /></SelectTrigger>
                  <SelectContent>
                    {clients.map((client) => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.client_code
                          ? `${client.client_code} · ${client.name}`
                          : client.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex w-full flex-col items-start gap-1.5 sm:w-[220px]">
                  <Select value={selectedVendorId} onValueChange={handleSelectVendor}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Select vendor..." /></SelectTrigger>
                    <SelectContent>
                      {([["supplier", "Suppliers"], ["subcontractor", "Subcontractors"]] as const).map(([type, label]) => {
                        const group = vendors.filter((v) => v.type === type);
                        return group.length ? (
                          <SelectGroup key={type}>
                            <SelectLabel>{label}</SelectLabel>
                            {group.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
                          </SelectGroup>
                        ) : null;
                      })}
                    </SelectContent>
                  </Select>
                  {canCreateVendors ? (
                    <button
                      type="button"
                      className="text-xs font-medium text-sky-800 underline-offset-2 hover:underline"
                      onClick={handleAddVendor}
                    >
                      Enter vendor manually
                    </button>
                  ) : null}
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {selectedJob
                  ? "Project details come from the linked project and can't be typed over."
                  : `Link a project to fill in its details, or choose Don't link yet to type them. If there is no client P.O. yet, saving tags this PO "${FOR_COMPLETION_OF_DETAILS}" so it can be linked when the project exists.`}
              </p>
            </div>
            <div className="space-y-2 sm:col-span-2 flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1 space-y-2">
                <Label keepCase required htmlFor="poNumber">PO Number</Label>
                <Input id="poNumber" value={poNumber} onChange={(e) => setPoNumber(e.target.value)} placeholder="e.g. ADDPO-2609-0101" className="h-10 font-mono" disabled={!!editing || !notLinkedYet} />
              </div>
              <Button type="button" variant="outline" onClick={handleGeneratePONumber} disabled={isGeneratingPoNumber || !!editing} className="shrink-0">
                <Hash className="mr-2 h-4 w-4" />{isGeneratingPoNumber ? "Generating..." : "Generate"}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground sm:col-span-2 -mt-2">
              {editing
                ? "The PO number stays the same across versions."
                : "Generate uses ADDPO-YYMM, the client PO code, then a sequence that continues for that month (01, 02, …)."}
            </p>
            <div className="space-y-2"><Label keepCase htmlFor="date">Date</Label><PoDateInput id="date" value={date} onChange={setDate} className="h-10" disabled={!notLinkedYet} /></div>
            <div className="space-y-2"><Label keepCase required htmlFor="projectTitle">Project Title</Label><Input id="projectTitle" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} className="h-10" disabled={!notLinkedYet} /></div>
            <div className="space-y-2 sm:col-span-2"><Label keepCase htmlFor="deliverTo">Deliver To</Label><Input id="deliverTo" value={deliverTo} onChange={(e) => setDeliverTo(e.target.value)} className="h-10" disabled={!notLinkedYet && (!selectedJob || !!selectedJob.location?.trim())} /></div>
          </CardContent>
        </Card>

        <Card ref={vendorCardRef}>
          <CardHeader><CardTitle keepCase>Vendor Information</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {selectedVendorId ? (
              <>
                <div>
                  <span className="text-muted-foreground text-xs">Vendor Name</span>
                  <p className="font-medium">{vendor.name || "—"}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground text-xs">Contact Person</span>
                    <p>{vendor.contactPerson || "—"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs">TIN</span>
                    <p>{vendor.tin || "—"}</p>
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">Address</span>
                  <p className="whitespace-pre-wrap">{vendor.address || "—"}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground text-xs">Phone</span>
                    <p>{vendor.phone || "—"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs">Email</span>
                    <p>{vendor.email || "—"}</p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">
                Select a vendor or use Enter vendor manually to add one. These details are copied from the vendor record.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div><CardTitle keepCase>Line Items<RequiredMark className="ml-0.5" /></CardTitle></div>
            <Button variant="outline" size="sm" onClick={addItem}><Plus className="mr-2 h-4 w-4" />Add item</Button>
          </CardHeader>
          <CardContent className="space-y-5">
            {items.map((item, index) => (
              <div key={index} className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-12">
                <div className="flex items-center gap-2 sm:col-span-1 sm:flex-col sm:items-start">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-sm font-semibold text-primary">{index + 1}</span>
                  <Button variant="ghost" size="icon" onClick={() => removeItem(index)} disabled={items.length <= 1} className="h-8 w-8 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                </div>
                <div className="space-y-2 sm:col-span-5"><Label keepCase required>Description</Label><Textarea value={item.description} onChange={(e) => updateItem(index, { description: e.target.value })} rows={4} /></div>
                <div className="space-y-2 sm:col-span-2"><Label keepCase required>Qty</Label><Input value={item.qty} onChange={(e) => updateItem(index, { qty: e.target.value })} className="h-10" /></div>
                <div className="space-y-2 sm:col-span-2"><Label keepCase required>Unit Price</Label><Input type="number" min={0} step={0.01} value={item.unitPrice || ""} onChange={(e) => updateItem(index, { unitPrice: parseFloat(e.target.value) || 0 })} className="h-10" /></div>
                <div className="space-y-2 sm:col-span-2 flex flex-col justify-end"><Label keepCase>Total</Label><p className="text-base font-semibold">₱{((parseFloat(String(item.qty)) || 0) * (item.unitPrice || 0)).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p></div>
              </div>
            ))}
            <div className="flex flex-col gap-4 border-t pt-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <Label keepCase>VAT</Label>
                <div role="radiogroup" aria-label="VAT" className="flex gap-2">
                  {PO_VAT_MODES.map((m) => (
                    <Button
                      key={m.value}
                      type="button"
                      role="radio"
                      aria-checked={vatMode === m.value}
                      variant={vatMode === m.value ? "default" : "outline"}
                      size="sm"
                      onClick={() => setVatMode(m.value)}
                    >
                      {m.label}
                    </Button>
                  ))}
                </div>
              </div>
              {(() => {
                const t = poVatTotals(poData.items.reduce((sum, it) => sum + it.totalAmount, 0), vatMode);
                const peso = (n: number) => `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                return (
                  <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-right text-sm tabular-nums">
                    <dt className="text-muted-foreground">Sub-Total</dt><dd>{peso(t.subtotal)}</dd>
                    <dt className="text-muted-foreground">VAT Amount</dt><dd>{peso(t.vatAmount)}</dd>
                    <dt className="font-semibold">Total Amount</dt><dd className="text-xl font-bold">{peso(t.totalAmount)}</dd>
                  </dl>
                );
              })()}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle keepCase>Signatories</CardTitle></CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label keepCase htmlFor="requisitioner">Requisitioner</Label>
              <Select value={requisitioner} onValueChange={(v) => setRequisitioner(v === NO_STAFF ? "" : v)}>
                <SelectTrigger id="requisitioner" className="h-10 w-full">
                  <SelectValue placeholder="Select staff..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_STAFF}>No staff selected</SelectItem>
                  {requisitionerOptions.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {staffError && (
                <p role="alert" className="text-sm text-destructive">
                  Couldn&apos;t load the staff list. Refresh the page to try again.
                </p>
              )}
            </div>
            <div className="space-y-2"><Label keepCase htmlFor="preparedBy">Purchasing Officer</Label><Input id="preparedBy" value={preparedBy} disabled className="h-10" /></div>
            <div className="space-y-2"><Label keepCase htmlFor="approvedBy">Authorized Signatory</Label><Input id="approvedBy" value={approvedBy} disabled className="h-10" /><Input value={approvedByTitle} aria-label="Signatory title" disabled className="h-9 text-sm" /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle keepCase>Payment Terms<RequiredMark className="ml-0.5" /></CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col items-start gap-1.5">
              <Select
                key={paymentTermsManual ? "manual" : "preset"}
                value={
                  paymentTermsManual
                    ? undefined
                    : paymentTermsToSelectValue(paymentTerms) || undefined
                }
                onValueChange={(value) => {
                  setPaymentTermsManual(false);
                  setPaymentTerms(paymentTermsFromSelectValue(value, []));
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select payment terms..." />
                </SelectTrigger>
                <SelectContent>
                  {PURCHASE_ORDER_PAYMENT_TERM_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option} className="whitespace-normal">
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button
                type="button"
                className="text-xs font-medium text-sky-800 underline-offset-2 hover:underline"
                onClick={() => {
                  setPaymentTermsManual(true);
                  if (paymentTermsToSelectValue(paymentTerms) !== MANUAL_PAYMENT_TERMS_VALUE) {
                    setPaymentTerms([]);
                  }
                  window.setTimeout(() => paymentTermsInputRef.current?.focus(), 50);
                }}
              >
                Enter payment terms manually
              </button>
            </div>
            {paymentTermsManual ? (
              <Textarea
                ref={paymentTermsInputRef}
                value={paymentTerms.join("\n")}
                onChange={(e) => setPaymentTerms(e.target.value.split("\n"))}
                rows={4}
                placeholder="Type payment terms…"
                className="font-mono text-sm uppercase placeholder:normal-case"
              />
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="min-w-0 2xl:sticky 2xl:top-4">
        <CardHeader>
          <CardTitle keepCase>Preview</CardTitle>
          <PageSubtitle>What prints, updated as you type.</PageSubtitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <div className="w-[186mm] rounded-md border shadow-sm">
            <PurchaseOrderPrint data={{ ...normalizePOData(poData), version: editing ? editing.version + 1 : 1 }} />
          </div>
        </CardContent>
      </Card>
      </div>

      <VendorFormDialog
        vendorType="supplier"
        open={addVendorOpen}
        onOpenChange={setAddVendorOpen}
        onSaved={handleVendorCreated}
      />
    </div>
  );

  if (permissionsLoading || (editId && !editing)) {
    return (
      <DashboardLayout>
        <div className="p-8 text-center text-muted-foreground">Loading purchase orders...</div>
      </DashboardLayout>
    );
  }

  if (!canReadPurchaseOrders) {
    return (
      <DashboardLayout>
        <div className="p-8 text-center text-muted-foreground">
          You do not have access to view purchase orders.
        </div>
      </DashboardLayout>
    );
  }

  return <DashboardLayout>{view === "list" ? listView : createView}</DashboardLayout>;
}
