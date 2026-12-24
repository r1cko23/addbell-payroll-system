"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useUserRole } from "@/lib/hooks/useUserRole";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { CardSection } from "@/components/ui/card-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { BodySmall } from "@/components/ui/typography";
import { HStack } from "@/components/ui/stack";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dbPageWrapper } from "@/lib/dashboard-ui";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/format";
import { SIL_LEAVE_COLUMNS, silYearStart, type SilLeaveRow } from "@/lib/sil-balance";
import { getManilaTodayYmd } from "@/lib/bundy-business-day";
import { parseThirteenthMonthWorkbook, type AppEmployee } from "@/lib/year-end-payout";
import {
  PAYOUT_RUN_KIND_LABELS,
  bonusLines,
  payoutRunTitle,
  canDownloadPayoutRunBdoFile,
  canPostPayoutRun,
  canVoidPayoutRun,
  silConversionLines,
  thirteenthMonthLines,
  type PayoutRun,
  type PayoutRunKind,
  type PayoutRunLine,
} from "@/lib/payout-runs";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { LoadError } from "@/components/ui/load-error";
import { useUnsavedGuard } from "@/lib/hooks/useUnsavedGuard";
import { DEBIT_MEMO_STATUS_LABELS, type DebitMemo } from "@/lib/debit-memos";

const RUN_COLUMNS =
  "id, kind, year, name, status, source_file, record_count, total_amount, created_at, posted_at, voided_at, debit_memos(status, bdo_reference, confirmed_at)";

type RunMemo = Pick<DebitMemo, "status" | "bdo_reference" | "confirmed_at">;
type RunWithMemo = PayoutRun & { memo: RunMemo | null };
const EMPLOYEE_COLUMNS = "id, employee_id, full_name, salary_basis, base_rate, is_active, bank_account_number, bank_account_name";

const STATUS_BADGE: Record<PayoutRun["status"], "pending" | "success" | "outline"> = {
  draft: "pending",
  posted: "success",
  void: "outline",
};

type EmployeeWithBank = AppEmployee & { bank_account_number: string | null; bank_account_name: string | null };

export default function PayoutRunsPage() {
  const supabase = useMemo(() => createClient(), []);
  // Bonus runs are admin and upper management only (RLS hides them from everyone else).
  const { canAccessSalaryInfo, isManagement, loading: roleLoading } = useUserRole();

  const [runs, setRuns] = useState<RunWithMemo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lines, setLines] = useState<PayoutRunLine[] | null>(null);
  const [linesFailed, setLinesFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const [kind, setKind] = useState<PayoutRunKind>("thirteenth_month");
  const [year, setYear] = useState(getManilaTodayYmd().slice(0, 4));
  const [sheetFile, setSheetFile] = useState<File | null>(null);
  const [bonusName, setBonusName] = useState("");

  // Bonus draft editor: active employees with an amount box each.
  const [activeEmployees, setActiveEmployees] = useState<EmployeeWithBank[] | null>(null);
  const [bonusAmounts, setBonusAmounts] = useState<Record<string, string>>({});
  const [bonusFilter, setBonusFilter] = useState("");


  const selected = runs?.find((r) => r.id === selectedId) ?? null;

  const loadRuns = useCallback(async () => {
    const { data, error } = await supabase
      .from("payout_runs" as any)
      .select(RUN_COLUMNS)
      .order("year", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) {
      setLoadError(`Couldn't load runs: ${error.message}`);
      return;
    }
    setLoadError(null);
    setRuns(
      ((data ?? []) as any[]).map(({ debit_memos, ...r }) => ({
        ...r,
        total_amount: Number(r.total_amount),
        // One memo per run, so PostgREST embeds an object; accept a list too.
        memo: ([] as RunMemo[]).concat(debit_memos ?? []).find((m) => m.status !== "void") ?? null,
      }))
    );
  }, [supabase]);

  const latestLines = useRef(0);
  const loadLines = useCallback(
    async (runId: string) => {
      const load = ++latestLines.current;
      setLines(null);
      setLinesFailed(false);
      const { data, error } = await supabase
        .from("payout_run_lines" as any)
        .select("employee_id, name, code, sheet, basis, daily_rate, amount, notes")
        .eq("run_id", runId)
        .order("amount", { ascending: false });
      // Another run was opened meanwhile: its lines must not be replaced by this one's.
      if (load !== latestLines.current) return;
      if (error) {
        console.error("Couldn't load the run's lines:", error);
        setLinesFailed(true);
        return;
      }
      setLines(
        ((data ?? []) as any[]).map((l) => ({
          ...l,
          basis: Number(l.basis),
          amount: Number(l.amount),
          daily_rate: l.daily_rate == null ? null : Number(l.daily_rate),
        }))
      );
    },
    [supabase]
  );

  useEffect(() => {
    if (canAccessSalaryInfo) void loadRuns();
  }, [canAccessSalaryInfo, loadRuns]);

  useEffect(() => {
    if (selectedId) void loadLines(selectedId);
  }, [selectedId, loadLines]);

  const editingBonus = selected?.kind === "bonus" && selected.status === "draft";
  useEffect(() => {
    if (!editingBonus || !lines) return;
    setBonusAmounts(
      Object.fromEntries(lines.filter((l) => l.employee_id).map((l) => [l.employee_id as string, String(l.amount)]))
    );
    if (activeEmployees === null) {
      void supabase
        .from("employees")
        .select(EMPLOYEE_COLUMNS)
        .eq("is_active", true)
        .order("full_name")
        .then(({ data, error }) => {
          if (error) toast.error(`Couldn't load employees: ${error.message}`);
          else setActiveEmployees((data ?? []) as EmployeeWithBank[]);
        });
    }
  }, [editingBonus, lines, activeEmployees, supabase]);

  // Posting uses the saved lines, so typed amounts must be saved first.
  const bonusUnsaved = useMemo(() => {
    if (!editingBonus || !lines) return false;
    const saved = new Map(lines.filter((l) => l.employee_id).map((l) => [l.employee_id as string, l.amount]));
    return (
      Object.entries(bonusAmounts).some(([id, typed]) => (Number(typed) || 0) !== (saved.get(id) ?? 0)) ||
      Array.from(saved).some(([id, amount]) => amount !== (Number(bonusAmounts[id]) || 0))
    );
  }, [editingBonus, lines, bonusAmounts]);
  const confirmLeave = useUnsavedGuard(bonusUnsaved && busy !== "save", "bonus amounts");

  async function openRun(id: string) {
    if (id !== selectedId && (await confirmLeave())) setSelectedId(id);
  }

  async function fetchEmployees(): Promise<EmployeeWithBank[]> {
    const { data, error } = await supabase.from("employees").select(EMPLOYEE_COLUMNS);
    if (error) throw new Error(`Couldn't load employees: ${error.message}`);
    return (data ?? []) as EmployeeWithBank[];
  }

  async function buildDraft() {
    if (!(await confirmLeave())) return;
    const y = Number(year);
    if (!Number.isInteger(y) || y < 2020 || y > 2100) {
      toast.error("Enter a year like 2026");
      return;
    }
    if (kind === "bonus" && !bonusName.trim()) {
      toast.error("Give the bonus a name, like Christmas bonus 2026");
      return;
    }
    const existing =
      kind === "bonus" ? undefined : runs?.find((r) => r.kind === kind && r.year === y && r.status !== "void");
    if (existing?.status === "posted") {
      toast.error(`The ${y} ${PAYOUT_RUN_KIND_LABELS[kind]} run is already posted`);
      return;
    }
    if (existing && !(await askConfirm({ title: `Rebuild the ${y} ${PAYOUT_RUN_KIND_LABELS[kind]} draft?`, description: "Its current lines are replaced.", confirmLabel: "Rebuild" }))) {
      return;
    }
    setBusy("build");
    try {
      const employees = await fetchEmployees();
      let newLines: PayoutRunLine[];
      let source: string | null = null;
      if (kind === "thirteenth_month") {
        if (!sheetFile) throw new Error("Upload HR's 13th month sheet first");
        const sheetRows = parseThirteenthMonthWorkbook(XLSX.read(await sheetFile.arrayBuffer()));
        if (sheetRows.length === 0) {
          throw new Error('No employee rows found. The sheet needs a header row with "RATE" in column D.');
        }
        newLines = thirteenthMonthLines(sheetRows, employees);
        source = sheetFile.name;
      } else if (kind === "bonus") {
        newLines = []; // amounts are typed in the draft after it's created
      } else {
        const { data: leaves, error } = await supabase
          .from("leave_requests")
          .select(SIL_LEAVE_COLUMNS)
          .gte("end_date", silYearStart(y))
          .lt("start_date", silYearStart(y + 1));
        if (error) throw new Error(`Couldn't load leave: ${error.message}`);
        newLines = silConversionLines(employees, (leaves ?? []) as SilLeaveRow[], y);
      }
      const { data: runId, error } = await supabase.rpc("save_payout_run_draft" as any, {
        p_kind: kind,
        p_year: y,
        p_source_file: source,
        p_lines: newLines,
        p_name: kind === "bonus" ? bonusName.trim() : null,
      });
      if (error) throw new Error(error.message);
      toast.success(
        kind === "bonus"
          ? `${bonusName.trim()} draft created. Type the amounts below.`
          : `${y} ${PAYOUT_RUN_KIND_LABELS[kind]} draft saved: ${newLines.length} lines`
      );
      if (kind === "bonus") setBonusName("");
      await loadRuns();
      setSelectedId(String(runId));
      if (selectedId === String(runId)) await loadLines(String(runId));
    } catch (e: any) {
      toast.error(e?.message || "Couldn't build the run");
    } finally {
      setBusy(null);
    }
  }

  async function saveBonusAmounts(run: PayoutRun) {
    if (!activeEmployees) return;
    const { lines: newLines, errors } = bonusLines(activeEmployees, bonusAmounts);
    if (errors.length) {
      toast.error(errors.join("; "));
      return;
    }
    setBusy("save");
    const { error } = await supabase.rpc("save_payout_run_draft" as any, {
      p_kind: "bonus",
      p_year: run.year,
      p_source_file: null,
      p_lines: newLines,
      p_run_id: run.id,
      p_name: run.name,
    });
    if (error) {
      setBusy(null);
      toast.error(error.message);
      return;
    }
    toast.success(`Saved: ${newLines.length} people`);
    await loadRuns();
    await loadLines(run.id);
    setBusy(null);
  }

  async function setStatus(run: PayoutRun, status: "posted" | "void") {
    const label = payoutRunTitle(run);
    const ok = await askConfirm(
      status === "posted"
        ? { title: `Post the ${label} run?`, description: `${run.record_count} people, ${formatCurrency(run.total_amount)}. Posted runs are locked and can't be changed.`, confirmLabel: "Post" }
        : { title: `Void the ${label} draft?`, description: "You can build a new one after.", confirmLabel: "Void", destructive: true }
    );
    if (!ok) return;
    setBusy(status);
    const { error } = await supabase
      .from("payout_runs" as any)
      .update({ status } as any)
      .eq("id", run.id)
      .eq("status", "draft");
    setBusy(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(status === "posted" ? `${label} run posted` : `${label} draft voided`);
    await loadRuns();
  }

  const bdoSplit = useMemo(() => {
    if (!lines) return null;
    const noAccount = lines.filter((l) => l.amount > 0 && !l.employee_id);
    return { notInApp: noAccount.length };
  }, [lines]);

  if (!roleLoading && !canAccessSalaryInfo) {
    return (
      <DashboardLayout>
        <div className={cn("mx-auto w-full max-w-6xl", dbPageWrapper)}>
          <DashboardPageHeader title="Payout runs" description="13th month, SIL conversion and bonuses." />
          <BodySmall className="text-muted-foreground">You don&apos;t have access to salary information.</BodySmall>
        </div>
      </DashboardLayout>
    );
  }

  const basisLabel = selected?.kind === "sil_conversion" ? "Unused SIL days" : "Basic (from sheet)";

  return (
    <DashboardLayout>
      <div className={cn("mx-auto w-full max-w-6xl", dbPageWrapper)}>
        <DashboardPageHeader
          title="Payout runs"
          description="13th month, SIL conversion and bonuses, paid apart from the weekly payroll. Build a draft, check it, then post it to the debit memo queue."
          actions={
            <Link href="/payroll" className="text-sm font-medium text-primary hover:underline">
              Back to payroll
            </Link>
          }
        />

        <CardSection
          title="New run"
          description="One 13th month and one SIL run per year; building again replaces the draft's lines. Bonus runs can be many, each with its own name. A posted run can't be changed."
        >
          <HStack gap="2" className="flex-wrap items-end">
            <label className="text-sm">
              <span className="mb-1 block text-muted-foreground">Kind</span>
              <Select value={kind} onValueChange={(v) => setKind(v as PayoutRunKind)}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="thirteenth_month">13th month</SelectItem>
                  <SelectItem value="sil_conversion">SIL conversion</SelectItem>
                  {isManagement && <SelectItem value="bonus">Bonus</SelectItem>}
                </SelectContent>
              </Select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-muted-foreground">Year</span>
              <Input type="number" value={year} onChange={(e) => setYear(e.target.value)} className="w-24" />
            </label>
            {kind === "bonus" && (
              <label className="text-sm">
                <span className="mb-1 block text-muted-foreground">Bonus name</span>
                <Input
                  value={bonusName}
                  onChange={(e) => setBonusName(e.target.value)}
                  placeholder="Christmas bonus 2026"
                  className="w-64"
                />
              </label>
            )}
            {kind === "thirteenth_month" && (
              <label className="text-sm">
                <span className="mb-1 block text-muted-foreground">HR&apos;s 13th month sheet</span>
                <Input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => setSheetFile(e.target.files?.[0] ?? null)}
                  className="w-64"
                />
              </label>
            )}
            <Button onClick={buildDraft} disabled={busy !== null}>
              {busy === "build" ? "Building…" : kind === "bonus" ? "Create draft" : "Build draft"}
            </Button>
          </HStack>
          <BodySmall className="text-muted-foreground">
            {kind === "thirteenth_month"
              ? "13th month = each person's basic in HR's sheet ÷ 12."
              : kind === "bonus"
                ? "Create the draft, then type each person's bonus amount in it."
                : "SIL conversion = unused SIL days this year × daily rate from the employee profile, for active employees."}
          </BodySmall>
        </CardSection>

        <CardSection title="Runs" description="Most recent year first.">
          {loadError && <LoadError what="the runs" onRetry={loadRuns} />}
          {runs === null && !loadError && <BodySmall className="text-muted-foreground">Loading…</BodySmall>}
          {runs?.length === 0 && <BodySmall className="text-muted-foreground">No runs yet.</BodySmall>}
          {runs && runs.length > 0 && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Run</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">People</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((r) => (
                    <TableRow key={r.id} className={r.id === selectedId ? "bg-muted/50" : undefined}>
                      <TableCell>
                        {payoutRunTitle(r)}
                        {r.kind === "bonus" && <span className="block text-xs text-muted-foreground">Bonus · {r.year}</span>}
                        {r.source_file && <span className="block text-xs text-muted-foreground">{r.source_file}</span>}
                      </TableCell>
                      <TableCell>
                        {r.memo?.status === "confirmed" ? (
                          <>
                            <Badge variant="success">Paid</Badge>
                            <span className="mt-1 block font-mono text-xs">Ref: {r.memo.bdo_reference}</span>
                            {r.memo.confirmed_at && (
                              <span className="block text-xs text-muted-foreground">{r.memo.confirmed_at.slice(0, 10)}</span>
                            )}
                          </>
                        ) : (
                          <>
                            <Badge variant={STATUS_BADGE[r.status]} className="capitalize">
                              {r.status}
                            </Badge>
                            {r.posted_at && (
                              <span className="block text-xs text-muted-foreground">{r.posted_at.slice(0, 10)}</span>
                            )}
                            {r.status === "posted" && r.memo && (
                              <span className="block text-xs text-muted-foreground">
                                {DEBIT_MEMO_STATUS_LABELS[r.memo.status]}
                              </span>
                            )}
                          </>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums sm:table-cell">{r.record_count}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(r.total_amount)}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => openRun(r.id)}>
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
            title={payoutRunTitle(selected)}
            description={`${selected.record_count} people, ${formatCurrency(selected.total_amount)}. ${selected.memo?.status === "confirmed" ? `Paid, BDO reference ${selected.memo.bdo_reference}` : `Status: ${selected.status}`}.`}
          >
            <HStack gap="2" className="flex-wrap items-end">
              {canPostPayoutRun(selected) && (
                <Button onClick={() => setStatus(selected, "posted")} disabled={busy !== null || !lines || bonusUnsaved}>
                  Post run
                </Button>
              )}
              {canVoidPayoutRun(selected.status) && (
                <Button variant="outline" onClick={() => setStatus(selected, "void")} disabled={busy !== null}>
                  Void draft
                </Button>
              )}
              {canDownloadPayoutRunBdoFile(selected.status) && (
                <Button asChild variant="outline">
                  <Link href="/payroll/debit-memos">Open debit memo queue</Link>
                </Button>
              )}
            </HStack>
            {bonusUnsaved && (
              <p role="status" className="text-sm font-medium text-destructive">
                Some bonus amounts aren&apos;t saved. Save amounts before you post.
              </p>
            )}
            {selected.status === "draft" && (
              <BodySmall className="text-muted-foreground">Posting sends the run to the debit memo queue, where the BDO file is made. There is no approval after posting.</BodySmall>
            )}
            {bdoSplit && bdoSplit.notInApp > 0 && (
              <BodySmall className="text-muted-foreground">
                {bdoSplit.notInApp} {bdoSplit.notInApp === 1 ? "person isn't" : "people aren't"} in the app, so they
                won&apos;t be in the BDO file. People without a BDO account number are left out of it too and are counted in the debit memo as paid another way.
              </BodySmall>
            )}

            {linesFailed ? (
              <LoadError what="this run's lines" onRetry={() => loadLines(selected.id)} />
            ) : (
              lines === null && <BodySmall className="text-muted-foreground">Loading lines…</BodySmall>
            )}
            {editingBonus && lines && (
              <>
                <HStack gap="2" className="flex-wrap items-end">
                  <Input
                    type="search"
                    placeholder="Filter by name or ID"
                    value={bonusFilter}
                    onChange={(e) => setBonusFilter(e.target.value)}
                    className="w-64"
                  />
                  <Button onClick={() => saveBonusAmounts(selected)} disabled={busy !== null || !activeEmployees}>
                    {busy === "save" ? "Saving…" : "Save amounts"}
                  </Button>
                  <BodySmall className="text-muted-foreground">
                    Typed:{" "}
                    {formatCurrency(Object.values(bonusAmounts).reduce((sum, v) => sum + (Number(v) || 0), 0))}. Save
                    before posting.
                  </BodySmall>
                </HStack>
                {activeEmployees === null ? (
                  <BodySmall className="text-muted-foreground">Loading employees…</BodySmall>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Employee</TableHead>
                          <TableHead>Name on BDO file</TableHead>
                          <TableHead>BDO account</TableHead>
                          <TableHead className="text-right">Bonus</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {activeEmployees
                          .filter((e) =>
                            `${e.full_name ?? ""} ${e.employee_id ?? ""}`.toLowerCase().includes(bonusFilter.trim().toLowerCase())
                          )
                          .map((e) => (
                            <TableRow key={e.id}>
                              <TableCell>
                                {e.full_name}
                                {e.employee_id && (
                                  <span className="block text-xs text-muted-foreground">{e.employee_id}</span>
                                )}
                              </TableCell>
                              <TableCell className="text-base font-semibold">
                                {e.bank_account_name?.trim() || e.full_name}
                              </TableCell>
                              <TableCell className="whitespace-nowrap font-mono text-base font-semibold tracking-wide">
                                {e.bank_account_number || <span className="font-sans text-destructive">No BDO account</span>}
                              </TableCell>
                              <TableCell className="text-right">
                                <Input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="0.01"
                                  placeholder="0.00"
                                  aria-label={`Bonus for ${e.full_name ?? "employee"}`}
                                  value={bonusAmounts[e.id] ?? ""}
                                  onChange={(ev) => setBonusAmounts((prev) => ({ ...prev, [e.id]: ev.target.value }))}
                                  className="ml-auto w-32 text-right tabular-nums"
                                />
                              </TableCell>
                            </TableRow>
                          ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </>
            )}
            {lines && !editingBonus && (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      {selected.kind !== "bonus" && (
                        <>
                          <TableHead className="text-right">{basisLabel}</TableHead>
                          <TableHead className="text-right">Daily rate</TableHead>
                        </>
                      )}
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map((l, i) => (
                      <TableRow key={`${l.employee_id ?? l.name}-${i}`}>
                        <TableCell>
                          {l.name}
                          <span className="block text-xs text-muted-foreground">
                            {[l.sheet, l.code].filter(Boolean).join(" · ")}
                          </span>
                        </TableCell>
                        {selected.kind !== "bonus" && (
                          <>
                            <TableCell className="text-right tabular-nums">
                              {selected.kind === "sil_conversion" ? l.basis : formatCurrency(l.basis)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {l.daily_rate == null ? "—" : formatCurrency(l.daily_rate)}
                            </TableCell>
                          </>
                        )}
                        <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(l.amount)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{l.notes.join("; ")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardSection>
        )}
      </div>
    </DashboardLayout>
  );
}
