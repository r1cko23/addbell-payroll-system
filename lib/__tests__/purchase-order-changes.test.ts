import { describe, expect, it } from "vitest";
import { purchaseOrderChanges } from "@/lib/purchase-order-changes";
import { DEFAULT_COMPANY, type PurchaseOrder } from "@/types/purchase-order";

const item = (itemNo: number, description: string, qty: string, unitPrice: number) => ({
  itemNo, description, qty, unitPrice, totalAmount: Number(qty) * unitPrice,
});

const base: PurchaseOrder = {
  poNumber: "ADDPO-2612-2201",
  date: "Dec. 23, 2026",
  vendor: { name: "Vendor A", contactPerson: "", tin: "1", address: "Laguna", phone: "1", email: "a@a.com" },
  requisitioner: "Phen Conte",
  company: DEFAULT_COMPANY,
  projectTitle: "Arca South",
  deliverTo: "Taguig",
  items: [item(1, "Cement", "10", 100), item(2, "Sand", "5", 50), item(3, "Gravel", "1", 70)],
  vatMode: "vat_inclusive",
  paymentTerms: ["30 DAYS"],
  preparedBy: "Josefina E. Conte",
  approvedBy: "Diosdado B. Leonardo",
  approvedByTitle: "President",
  printTimestamp: "2026-12-23T00:00:00Z",
};

describe("purchaseOrderChanges", () => {
  it("finds nothing when only the print time differs", () => {
    expect(purchaseOrderChanges(base, { ...base, printTimestamp: "2026-12-24T00:00:00Z" })).toEqual([]);
  });

  it("lists header, vendor and terms changes with the old and new value", () => {
    const next = {
      ...base,
      deliverTo: "Makati",
      requisitioner: "Gigi",
      vendor: { ...base.vendor, name: "Vendor B" },
      paymentTerms: ["50% DP", "BALANCE ON DELIVERY"],
    };
    expect(purchaseOrderChanges(base, next)).toEqual([
      { label: "Vendor name", before: "Vendor A", after: "Vendor B" },
      { label: "Deliver to", before: "Taguig", after: "Makati" },
      { label: "Payment terms", before: "30 DAYS", after: "50% DP | BALANCE ON DELIVERY" },
      { label: "Requisitioner", before: "Phen Conte", after: "Gigi" },
    ]);
  });

  it("shows a quantity change and the total it moves", () => {
    const next = { ...base, items: [item(1, "Cement", "12", 100), base.items[1], base.items[2]] };
    expect(purchaseOrderChanges(base, next)).toEqual([
      { label: "Item “Cement” quantity", before: "10", after: "12" },
      { label: "Total amount", before: "₱1,320.00", after: "₱1,520.00" },
    ]);
  });

  it("reports one removed line, not a change on every line after it", () => {
    const next = { ...base, items: [item(1, "Sand", "5", 50), item(2, "Gravel", "1", 70)] };
    expect(purchaseOrderChanges(base, next)).toEqual([
      { label: "Item removed", before: "Cement (10 × ₱100.00)", after: "—" },
      { label: "Total amount", before: "₱1,320.00", after: "₱320.00" },
    ]);
  });

  it("reports an added line and a reworded one", () => {
    const next = {
      ...base,
      items: [item(1, "Portland cement", "10", 100), base.items[1], base.items[2], item(4, "Rebar", "2", 200)],
    };
    expect(purchaseOrderChanges(base, next)).toEqual([
      { label: "Item description", before: "Cement", after: "Portland cement" },
      { label: "Item added", before: "—", after: "Rebar (2 × ₱200.00)" },
      { label: "Total amount", before: "₱1,320.00", after: "₱1,720.00" },
    ]);
  });

  it("notices a VAT switch and a newly linked client P.O.", () => {
    const next: PurchaseOrder = { ...base, vatMode: "vat_exclusive", clientPoNumber: "PO0000012936" };
    const labels = purchaseOrderChanges(base, next).map((c) => c.label);
    expect(labels).toEqual(["Linked client P.O.", "VAT", "Total amount"]);
  });
});
