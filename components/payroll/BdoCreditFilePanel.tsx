"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardSection } from "@/components/ui/card-section";
import { BodySmall } from "@/components/ui/typography";
import { HStack } from "@/components/ui/stack";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/utils/format";
import { ADDBELL_BDO_COMPANY_CODE, buildBdoAtmCreditTxt } from "@/lib/bdo-atm-credit-file";

type BankEmployee = {
  id: string;
  employee_id: string | null;
  full_name: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
};

const manilaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

/** Type an amount per person; builds BDO's ATM payroll .txt from their saved BDO account numbers. */
export function BdoCreditFilePanel() {
  const supabase = useMemo(() => createClient(), []);
  const [employees, setEmployees] = useState<BankEmployee[] | null>(null);
  const [withoutAccount, setWithoutAccount] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [uploadDate, setUploadDate] = useState(manilaToday);
  const [batchNo, setBatchNo] = useState("1");
  const [result, setResult] = useState<{ error?: string; done?: string } | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, employee_id, full_name, bank_name, bank_account_number")
        .eq("is_active", true)
        .order("full_name");
      if (error) {
        setLoadError(`Couldn't load bank details: ${error.message}`);
        return;
      }
      const rows = (data ?? []) as BankEmployee[];
      const withAcct = rows.filter((e) => (e.bank_account_number ?? "").replace(/\D/g, ""));
      setEmployees(withAcct);
      setWithoutAccount(rows.length - withAcct.length);
    })();
  }, [supabase]);

  const total = useMemo(
    () => Object.values(amounts).reduce((s, v) => s + (Number(v) || 0), 0),
    [amounts]
  );

  function download() {
    const built = buildBdoAtmCreditTxt({
      uploadDate,
      batchNo: Number(batchNo),
      today: manilaToday(),
      rows: (employees ?? []).map((e) => ({
        name: e.full_name ?? e.employee_id ?? e.id,
        accountNo: e.bank_account_number,
        amount: Number(amounts[e.id] || 0),
      })),
    });
    if (!built.ok) {
      setResult({ error: built.error });
      return;
    }
    const url = URL.createObjectURL(new Blob([built.text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = built.filename;
    a.click();
    URL.revokeObjectURL(url);
    const skipped = built.warnings.length;
    setResult({
      done: `Downloaded ${built.filename}: ${built.recordCount} ${built.recordCount === 1 ? "person" : "people"}, ${formatCurrency(built.totalAmount)}.${
        skipped ? ` ${skipped} with no amount ${skipped === 1 ? "was" : "were"} left out.` : ""
      }`,
    });
  }

  return (
    <CardSection
      title="BDO payroll file"
      description={`Type the amount for each person, then download the .txt for BDO's ATM payroll upload (company code ${ADDBELL_BDO_COMPANY_CODE}). Account numbers come from each employee's profile.`}
    >
      <HStack gap="2" className="flex-wrap items-end">
        <label className="text-sm">
          <span className="mb-1 block text-muted-foreground">Upload date</span>
          <Input type="date" value={uploadDate} onChange={(e) => setUploadDate(e.target.value)} className="w-40" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted-foreground">Batch</span>
          <Input type="number" min={1} max={99} value={batchNo} onChange={(e) => setBatchNo(e.target.value)} className="w-20" />
        </label>
        <Button onClick={download} disabled={!employees?.length}>
          Download BDO file
        </Button>
        <Button variant="outline" onClick={() => setAmounts({})} disabled={total === 0}>
          Clear amounts
        </Button>
      </HStack>

      {loadError && <BodySmall className="text-destructive">{loadError}</BodySmall>}
      {result?.error && <BodySmall className="text-destructive">{result.error}</BodySmall>}
      {result?.done && <BodySmall>{result.done}</BodySmall>}
      {withoutAccount > 0 && (
        <BodySmall className="text-muted-foreground">
          {withoutAccount} active {withoutAccount === 1 ? "employee has" : "employees have"} no bank account number, so they
          aren&apos;t listed. Add it on their employee profile.
        </BodySmall>
      )}

      {employees === null && !loadError && <BodySmall className="text-muted-foreground">Loading…</BodySmall>}
      {employees && employees.length > 0 && (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Bank</TableHead>
                <TableHead className="text-right">Account number</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    {e.full_name}
                    {e.employee_id && <span className="block text-xs text-muted-foreground">{e.employee_id}</span>}
                  </TableCell>
                  <TableCell>{e.bank_name ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{e.bank_account_number}</TableCell>
                  <TableCell className="text-right">
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      placeholder="0.00"
                      aria-label={`Amount for ${e.full_name ?? "employee"}`}
                      value={amounts[e.id] ?? ""}
                      onChange={(ev) => setAmounts((prev) => ({ ...prev, [e.id]: ev.target.value }))}
                      className="ml-auto w-32 text-right tabular-nums"
                    />
                  </TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="font-semibold" colSpan={3}>
                  Total
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(total)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      )}
    </CardSection>
  );
}
