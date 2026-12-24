"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx-js-style";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useUserRole } from "@/lib/hooks/useUserRole";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { CardSection } from "@/components/ui/card-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { BodySmall } from "@/components/ui/typography";
import { HStack } from "@/components/ui/stack";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dbPageWrapper } from "@/lib/dashboard-ui";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/format";
import { canApprovePayroll } from "@/lib/payroll/addbell-cutoff-hub";
import {
  DEBIT_MEMO_STATUS_LABELS,
  canApproveDebitMemo,
  canConfirmDebitMemo,
  canMakeDebitMemoFile,
  canPrepareDebitMemo,
  canReturnDebitMemo,
  canVoidDebitMemo,
  debitMemoBdoFile,
  debitMemoWorkbook,
  type DebitMemo,
} from "@/lib/debit-memos";
import { askConfirm, askText } from "@/components/ui/confirm-dialog";

const manilaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

const STATUS_BADGE: Record<DebitMemo["status"], "pending" | "success" | "outline" | "warning"> = {
  queued: "pending",
  prepared: "warning",
  approved: "warning",
  awaiting_ref: "warning",
  confirmed: "success",
  void: "outline",
};

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function DebitMemosPage() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const { role, canAccessSalaryInfo, loading: roleLoading } = useUserRole();
  const { user } = useCurrentUser();
  const actor = useMemo(
    () => ({
      userId: user?.id ?? "",
      canAccessSalary: canAccessSalaryInfo,
      canApprove: canApprovePayroll(role, canAccessSalaryInfo),
      canApproveOwn: role === "admin" || role === "upper_management",
    }),
    [user?.id, role, canAccessSalaryInfo]
  );

  const [memos, setMemos] = useState<DebitMemo[] | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("memo"));
  const [busy, setBusy] = useState(false);
  const [uploadDate, setUploadDate] = useState(manilaToday);
  const [batchNo, setBatchNo] = useState("1");
  const [reference, setReference] = useState("");

  const selected = memos?.find((m) => m.id === selectedId) ?? null;

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("debit_memos" as any)
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      setLoadError(`Couldn't load debit memos: ${error.message}`);
      return;
    }
    setLoadError(null);
    const rows = (data ?? []) as unknown as DebitMemo[];
    setMemos(rows);
    const ids = Array.from(
      new Set(rows.flatMap((m) => [m.prepared_by, m.approved_by, m.confirmed_by]).filter(Boolean) as string[])
    );
    if (ids.length) {
      const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", ids);
      setNames(new Map((people ?? []).map((p: any) => [p.id, p.full_name])));
    }
  }, [supabase]);

  useEffect(() => {
    if (canAccessSalaryInfo) void load();
  }, [canAccessSalaryInfo, load]);

  async function update(memo: DebitMemo, patch: Record<string, unknown>, done: string) {
    setBusy(true);
    const { data: changed, error } = await supabase
      .from("debit_memos" as any)
      .update(patch as any)
      .eq("id", memo.id)
      .eq("status", memo.status)
      .select("id");
    setBusy(false);
    if (!error && !changed?.length) {
      toast.error("Nothing was changed: someone else already moved this debit memo. Here is its latest status.");
      await load();
      return false;
    }
    if (error) {
      toast.error(error.message);
      return false;
    }
    toast.success(done);
    await load();
    return true;
  }

  async function makeFile(memo: DebitMemo) {
    const built = debitMemoBdoFile(memo, { uploadDate, batchNo: Number(batchNo), today: manilaToday() });
    if (!built.ok) {
      toast.error(built.error);
      return;
    }
    if (memo.status === "awaiting_ref") {
      const ok = await askConfirm({
        title: "Make this BDO file again?",
        description: `${memo.file_name ?? "The BDO file"} was already made. If it was uploaded to BDO, uploading another one pays everyone twice.`,
        confirmLabel: "Make it again",
        destructive: true,
      });
      if (!ok) return;
    }
    const saved = await update(
      memo,
      { status: "awaiting_ref", file_name: built.filename, upload_date: uploadDate, batch_no: Number(batchNo) },
      `Made ${built.filename}: ${built.recordCount} people, ${formatCurrency(built.totalAmount)}. Upload it to BDO, then paste BDO's reference.`
    );
    if (saved) download(new Blob([built.text], { type: "text/plain;charset=utf-8" }), built.filename);
  }

  function downloadWorkbook(memo: DebitMemo) {
    const wb = debitMemoWorkbook(memo, {
      preparedBy: memo.prepared_by ? names.get(memo.prepared_by) : null,
      approvedBy: memo.approved_by ? names.get(memo.approved_by) : null,
    });
    const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    download(new Blob([out]), `Debit memo - ${memo.title}.xlsx`);
  }

  if (!roleLoading && !canAccessSalaryInfo) {
    return (
      <DashboardLayout>
        <div className={cn("mx-auto w-full max-w-6xl", dbPageWrapper)}>
          <DashboardPageHeader title="Debit memos" description="Payroll and payout runs to pay through BDO." />
          <BodySmall className="text-muted-foreground">You don&apos;t have access to salary information.</BodySmall>
        </div>
      </DashboardLayout>
    );
  }

  const who = (id: string | null) => (id ? names.get(id) ?? "someone" : "");

  return (
    <DashboardLayout>
      <div className={cn("mx-auto w-full max-w-6xl", dbPageWrapper)}>
        <DashboardPageHeader
          title="Debit memos"
          description="Every posted payroll and payout run lands here. HR prepares, the approver approves, then make the BDO file and paste BDO's reference."
          actions={
            <Link href="/payroll" className="text-sm font-medium text-primary hover:underline">
              Back to payroll
            </Link>
          }
        />

        <CardSection title="Queue" description="Newest first.">
          {loadError && <BodySmall className="text-destructive">{loadError}</BodySmall>}
          {memos === null && !loadError && <BodySmall className="text-muted-foreground">Loading…</BodySmall>}
          {memos?.length === 0 && (
            <BodySmall className="text-muted-foreground">Nothing yet. Posted payroll and payout runs show up here.</BodySmall>
          )}
          {memos && memos.length > 0 && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Run</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">BDO people</TableHead>
                    <TableHead className="text-right">BDO total</TableHead>
                    <TableHead className="text-right">Paid another way</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {memos.map((m) => (
                    <TableRow key={m.id} className={m.id === selectedId ? "bg-muted/50" : undefined}>
                      <TableCell>
                        {m.title}
                        <span className="block text-xs text-muted-foreground">
                          {m.source === "payroll" ? "Payroll" : "Payout run"} · {m.created_at.slice(0, 10)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_BADGE[m.status]}>{DEBIT_MEMO_STATUS_LABELS[m.status]}</Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{m.record_count}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(Number(m.total_amount))}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {m.other_count > 0 ? `${m.other_count} · ${formatCurrency(Number(m.other_amount))}` : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => {
                            setSelectedId(m.id);
                            setReference("");
                          }}>
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardSection>

        {selected && (
          <CardSection
            title={selected.title}
            description={`${selected.record_count} people paid through BDO, ${formatCurrency(Number(selected.total_amount))}.`}
          >
            <ul className="space-y-1 text-sm text-muted-foreground">
              {selected.prepared_at && <li>Prepared by {who(selected.prepared_by)} on {selected.prepared_at.slice(0, 10)}</li>}
              {selected.return_reason && selected.status === "queued" && (
                <li className="text-foreground">Returned: {selected.return_reason}</li>
              )}
              {selected.approved_at && <li>Approved by {who(selected.approved_by)} on {selected.approved_at.slice(0, 10)}</li>}
              {selected.file_name && (
                <li>
                  BDO file {selected.file_name} (upload {selected.upload_date}, batch {selected.batch_no})
                </li>
              )}
              {selected.bdo_reference && (
                <li>
                  BDO reference {selected.bdo_reference}, confirmed by {who(selected.confirmed_by)}
                </li>
              )}
              {selected.status === "void" && <li>Void: {selected.void_reason}</li>}
              {selected.other_count > 0 && (
                <li>
                  {selected.other_count} {selected.other_count === 1 ? "person has" : "people have"} no BDO account (
                  {formatCurrency(Number(selected.other_amount))}). Pay them another way.
                </li>
              )}
            </ul>

            <HStack gap="2" className="flex-wrap items-end">
              {canPrepareDebitMemo(selected, actor) && (
                <Button disabled={busy} onClick={() => update(selected, { status: "prepared" }, "Prepared. Sent to the approver.")}>
                  Mark prepared
                </Button>
              )}
              {canApproveDebitMemo(selected, actor) && (
                <Button disabled={busy} 
                  onClick={async () => {
                    const ok = await askConfirm({
                      title: "Approve this debit memo?",
                      description: `${selected.title}: ${selected.record_count} people, ${formatCurrency(Number(selected.total_amount))}. HR can make the BDO file after this.`,
                      confirmLabel: "Approve",
                    });
                    if (ok) void update(selected, { status: "approved" }, "Debit memo approved.");
                  }}
                >
                  Approve
                </Button>
              )}
              {canReturnDebitMemo(selected, actor) && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    const reason = await askText({ title: "Return this debit memo?", label: "Reason (HR will see this)", confirmLabel: "Return" });
                    if (reason) void update(selected, { status: "queued", return_reason: reason }, "Returned to HR.");
                  }}
                >
                  Return
                </Button>
              )}
              {canVoidDebitMemo(selected, actor) && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    const reason = await askText({ title: "Void this debit memo?", description: "This can't be undone.", label: "Reason", confirmLabel: "Void", destructive: true });
                    if (reason) void update(selected, { status: "void", void_reason: reason }, "Debit memo voided.");
                  }}
                >
                  Void
                </Button>
              )}
              {canMakeDebitMemoFile(selected, actor) && (
                <>
                  <label className="text-sm">
                    <span className="mb-1 block text-muted-foreground">Upload date</span>
                    <Input type="date" value={uploadDate} onChange={(e) => setUploadDate(e.target.value)} className="w-40" />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block text-muted-foreground">Batch</span>
                    <Input type="number" min={1} max={99} value={batchNo} onChange={(e) => setBatchNo(e.target.value)} className="w-20" />
                  </label>
                  <Button disabled={busy} onClick={() => makeFile(selected)}>
                    {selected.status === "awaiting_ref" ? "Make BDO file again" : "Make BDO file"}
                  </Button>
                </>
              )}
              {canConfirmDebitMemo(selected, actor) && (
                <>
                  <label className="text-sm">
                    <span className="mb-1 block text-muted-foreground">BDO reference</span>
                    <Input value={reference} onChange={(e) => setReference(e.target.value)} className="w-56" />
                  </label>
                  <Button
                    disabled={busy || !reference.trim()}
                    onClick={async () => {
                      const ok = await askConfirm({
                        title: "Mark this debit memo as paid?",
                        description: `${selected.title}: ${formatCurrency(Number(selected.total_amount))} to ${selected.record_count} people, BDO reference ${reference.trim()}. This can't be undone.`,
                        confirmLabel: "Mark as paid",
                      });
                      if (!ok) return;
                      if (await update(selected, { status: "confirmed", bdo_reference: reference.trim() }, "Confirmed: paid.")) {
                        setReference("");
                      }
                    }}
                  >
                    Confirm paid
                  </Button>
                </>
              )}
              <Button variant="outline" onClick={() => downloadWorkbook(selected)}>
                Download debit memo
              </Button>
            </HStack>
            {selected.status === "prepared" && selected.prepared_by === actor.userId && actor.canApprove && !actor.canApproveOwn && (
              <BodySmall className="text-muted-foreground">You prepared this one, so someone else has to approve it.</BodySmall>
            )}

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>BDO account</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selected.lines.map((l, i) => (
                    <TableRow key={`${l.employee_id ?? l.name}-${i}`}>
                      <TableCell className="text-base font-semibold">
                        {l.name}
                        {l.code && <span className="block text-xs font-normal text-muted-foreground">{l.code}</span>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-base font-semibold tracking-wide">{l.account}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(Number(l.amount))}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardSection>
        )}
      </div>
    </DashboardLayout>
  );
}
