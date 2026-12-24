"use client";

import { askConfirm } from "@/components/ui/confirm-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { flushSync } from "react-dom";
import { format } from "date-fns";
import { Loader2, Pencil, Printer } from "lucide-react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/DashboardLayout";
import { PurchaseOrderPrint } from "@/components/PurchaseOrderPrint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { bustCache } from "@/lib/cache-client";
import { dbPageWrapper } from "@/lib/dashboard-ui";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { printPurchaseOrder } from "@/lib/print-purchase-order";
import { purchaseOrderChanges } from "@/lib/purchase-order-changes";
import { FOR_COMPLETION_OF_DETAILS, internalPoLinkLabel } from "@/lib/purchase-order-job-fill";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/format";
import type { PurchaseOrder } from "@/types/purchase-order";

type POVersion = {
  version_no: number;
  document: PurchaseOrder;
  created_by_name: string;
  created_at: string;
};

type PODetail = {
  id: string;
  po_number: string;
  status: string;
  created_at: string;
  current_version: number;
  total_amount: number | null;
  masterlist_link_status: "linked" | "needs_review" | null;
  masterlist_link_note: string | null;
  purchase_order_versions: POVersion[];
};

const STATUS_COLORS: Record<string, "default" | "secondary" | "destructive"> = {
  draft: "secondary", approved: "default", posted: "default", cancelled: "destructive",
};

export default function PurchaseOrderDetailPage() {
  const id = useParams()?.id as string;
  const supabase = createClient();
  const { canRead, canUpdate, loading: permissionsLoading } = usePermissions();
  const canReadPurchaseOrders = canRead("purchase_orders");
  const canManage = canUpdate("purchase_orders");
  const printRef = useRef<HTMLDivElement>(null);
  const [po, setPo] = useState<PODetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [acting, setActing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [shownVersion, setShownVersion] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("purchase_orders")
      .select("id, po_number, status, created_at, current_version, total_amount, masterlist_link_status, masterlist_link_note, purchase_order_versions ( version_no, document, created_by_name, created_at )")
      .eq("id", id)
      .maybeSingle();
    setLoadFailed(!!error);
    setPo((data as unknown as PODetail) ?? null);
    setLoading(false);
  }, [id, supabase]);

  useEffect(() => {
    if (id && canReadPurchaseOrders) void load();
  }, [id, canReadPurchaseOrders, load]);

  const handleStatusChange = async (newStatus: "approved" | "posted" | "cancelled") => {
    if (!po) return;
    const current = po.purchase_order_versions.find((v) => v.version_no === po.current_version);
    const what = `${current?.document.vendor.name || "No vendor"}, ${formatCurrency(Number(po.total_amount ?? 0))}.`;
    const ok = await askConfirm({
      approved: { title: `Approve ${po.po_number}?`, description: `${what} The printed copy will say P.O. Approved.`, confirmLabel: "Approve" },
      posted: { title: `Post ${po.po_number} to costs?`, description: `${what} This amount will count in the project's costs, and it can no longer be cancelled here.`, confirmLabel: "Post to costs" },
      cancelled: { title: `Cancel ${po.po_number}?`, description: `${what} It can't be edited, printed or approved after this.`, confirmLabel: "Cancel PO", cancelLabel: "Keep it", destructive: true },
    }[newStatus]);
    if (!ok) return;
    setActing(true);
    // Ask for the row back: an update that row-level security blocks returns no error, only no row.
    const { data, error } = await supabase
      .from("purchase_orders")
      .update({ status: newStatus, updated_at: new Date().toISOString() } as never)
      .eq("id", po.id)
      // Only the version and status on this screen: someone may have edited it meanwhile.
      .eq("current_version", po.current_version)
      .eq("status", po.status)
      .select("id");
    if (!error && !data?.length) {
      toast.error("Nothing was changed. This purchase order may have been edited since you opened it, so the latest is shown now. Check it and try again.");
      await load();
    } else if (error) {
      toast.error("Couldn't update the status. Please try again.");
    } else {
      toast.success(`PO status updated to ${newStatus}.`);
      setPo((prev) => (prev ? { ...prev, status: newStatus } : prev));
      void bustCache();
    }
    setActing(false);
  };

  const message = (body: React.ReactNode) => (
    <DashboardLayout>
      <div className="space-y-4">
        <Link href="/purchase-order" className="text-muted-foreground hover:text-foreground text-sm">← Back to purchase orders</Link>
        {body}
      </div>
    </DashboardLayout>
  );

  if (permissionsLoading || (canReadPurchaseOrders && loading)) {
    return <DashboardLayout><div className="animate-pulse h-8 w-48 bg-muted rounded" /></DashboardLayout>;
  }
  if (!canReadPurchaseOrders) return message(<p className="text-muted-foreground">You do not have access to view purchase orders.</p>);
  if (loadFailed) {
    return message(
      <div role="alert" className="space-y-3">
        <p className="text-destructive">Couldn&apos;t load this purchase order.</p>
        <Button variant="outline" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  const versions = [...(po?.purchase_order_versions ?? [])].sort((a, b) => b.version_no - a.version_no);
  const shown = versions.find((v) => v.version_no === (shownVersion ?? po?.current_version));
  if (!po || !shown) return message(<p className="text-destructive">Purchase order not found.</p>);

  const isCurrent = shown.version_no === po.current_version;

  const handlePrint = async () => {
    if (!printRef.current) return;
    flushSync(() => setPrinting(true)); // re-renders the "Print:" time before the page is copied
    try {
      await printPurchaseOrder(printRef.current, { poNumber: po.po_number, vendorName: shown.document.vendor.name });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't open the print dialog. Please try again.");
    } finally {
      setPrinting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className={cn("w-full min-w-0", dbPageWrapper)}>
        <Link href="/purchase-order" className="text-muted-foreground hover:text-foreground text-sm">← Back to purchase orders</Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight font-mono">{po.po_number}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Created {format(new Date(po.created_at), "MMMM d, yyyy")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={STATUS_COLORS[po.status] ?? "secondary"} className="text-sm capitalize">{po.status}</Badge>
            {internalPoLinkLabel(po) === FOR_COMPLETION_OF_DETAILS ? (
              <Badge variant="outline" className="text-sm">{FOR_COMPLETION_OF_DETAILS}</Badge>
            ) : null}
            {isCurrent && po.status !== "cancelled" ? (
              <Button size="sm" variant="outline" onClick={() => void handlePrint()} disabled={printing}>
                {printing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
                Print or save PDF
              </Button>
            ) : null}
            {canManage && po.status !== "cancelled" ? (
              <>
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/purchase-order?edit=${po.id}`}><Pencil className="mr-2 h-4 w-4" />Edit</Link>
                </Button>
                {po.status === "draft" ? (
                  <Button size="sm" onClick={() => void handleStatusChange("approved")} disabled={acting}>Approve</Button>
                ) : null}
                {po.status === "approved" ? (
                  <Button size="sm" onClick={() => void handleStatusChange("posted")} disabled={acting}>Post to costs</Button>
                ) : null}
                {po.status !== "posted" ? (
                  <Button size="sm" variant="destructive" onClick={() => void handleStatusChange("cancelled")} disabled={acting}>Cancel PO</Button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
          <div className="min-w-0 space-y-3">
            {!isCurrent ? (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <p>Version {shown.version_no} was replaced by version {po.current_version}. It is view only.</p>
                <Button size="sm" variant="outline" onClick={() => setShownVersion(null)}>Show version {po.current_version}</Button>
              </div>
            ) : null}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg border bg-card p-4 text-sm md:hidden">
              <dt className="text-muted-foreground">Vendor</dt>
              <dd className="break-words font-medium">{shown.document.vendor.name || "–"}</dd>
              <dt className="text-muted-foreground">Project</dt>
              <dd className="break-words font-medium">{shown.document.projectTitle || "–"}</dd>
              {isCurrent ? (
                <>
                  <dt className="text-muted-foreground">Total</dt>
                  <dd className="text-base font-semibold tabular-nums">{formatCurrency(Number(po.total_amount ?? 0))}</dd>
                </>
              ) : null}
            </dl>
            <p className="text-xs text-muted-foreground md:hidden">Swipe the page below sideways to see all of it.</p>
            <Card className={cn("min-w-0", !isCurrent && "print:hidden")}>
              <CardContent className="overflow-x-auto pt-6">
                <div className="relative mx-auto w-[186mm] overflow-hidden rounded-md border shadow-sm">
                  <div ref={printRef}>
                    <PurchaseOrderPrint cancelled={po.status === "cancelled"} approved={po.status === "approved" || po.status === "posted"} data={{
                      ...shown.document,
                      version: shown.version_no,
                      printTimestamp: isCurrent ? new Date().toISOString() : shown.document.printTimestamp,
                    }} />
                  </div>
                  {!isCurrent ? (
                    <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="-rotate-[30deg] text-7xl font-bold uppercase tracking-widest text-red-600/20">Superseded</span>
                    </div>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base">Versions</CardTitle></CardHeader>
            <CardContent>
              <ol className="space-y-5">
                {versions.map((v, i) => {
                  const previous = versions[i + 1];
                  const active = v.version_no === shown.version_no;
                  return (
                    <li key={v.version_no} className="space-y-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">Version {v.version_no}</span>
                          <Badge variant={v.version_no === po.current_version ? "default" : "outline"} className="text-xs">
                            {v.version_no === po.current_version ? "Current" : "View only"}
                          </Badge>
                        </div>
                        {active ? (
                          <span className="text-xs text-muted-foreground">Showing</span>
                        ) : (
                          <Button size="sm" variant="ghost" aria-label={`View version ${v.version_no}`} onClick={() => setShownVersion(v.version_no)}>View</Button>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(v.created_at), "MMM d, yyyy 'at' h:mm a")}
                        {v.created_by_name ? ` by ${v.created_by_name}` : ""}
                      </p>
                      {previous ? (
                        <ul className="space-y-2" aria-label={`Changes in version ${v.version_no}`}>
                          {purchaseOrderChanges(previous.document, v.document).map((change, n) => (
                            <li key={n} className="rounded-md bg-muted/40 px-3 py-2">
                              <p className="font-medium">{change.label}</p>
                              <p className="break-words text-muted-foreground">Was: {change.before}</p>
                              <p className="break-words">Now: {change.after}</p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-muted-foreground">Original purchase order</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
