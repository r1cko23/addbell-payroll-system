import { PO_VAT_MODES, poVatTotals } from "@/lib/po-vat";
import type { PurchaseOrder, PurchaseOrderLineItem } from "@/types/purchase-order";
import { formatCurrency } from "@/utils/format";

export type PurchaseOrderChange = { label: string; before: string; after: string };

const total = (po: PurchaseOrder) =>
  poVatTotals(po.items.reduce((sum, i) => sum + i.totalAmount, 0), po.vatMode).totalAmount;
const itemSummary = (i: PurchaseOrderLineItem) => `${i.description} (${i.qty} × ${formatCurrency(i.unitPrice)})`;

/** What a reader would see differently between two versions of a purchase order. Print time is ignored. */
export function purchaseOrderChanges(prev: PurchaseOrder, next: PurchaseOrder): PurchaseOrderChange[] {
  const changes: PurchaseOrderChange[] = [];
  const compare = (label: string, before: string | undefined, after: string | undefined) => {
    if ((before ?? "") !== (after ?? "")) changes.push({ label, before: before || "—", after: after || "—" });
  };
  const field = (label: string, read: (po: PurchaseOrder) => string | undefined) => compare(label, read(prev), read(next));

  field("Linked client P.O.", (po) => po.clientPoNumber);
  field("Date", (po) => po.date);
  field("Vendor name", (po) => po.vendor.name);
  field("Vendor contact", (po) => po.vendor.contactPerson);
  field("Vendor TIN", (po) => po.vendor.tin);
  field("Vendor address", (po) => po.vendor.address);
  field("Vendor phone", (po) => po.vendor.phone);
  field("Vendor email", (po) => po.vendor.email);
  field("Company name", (po) => po.company.name);
  field("Company TIN", (po) => po.company.tin);
  field("Company address", (po) => po.company.address);
  field("Company phone", (po) => po.company.phone);
  field("Company email", (po) => po.company.email);
  field("Project title", (po) => po.projectTitle);
  field("Deliver to", (po) => po.deliverTo);

  // Pair lines by description first, so removing line 1 doesn't read as a change to every line after it.
  const unmatched = [...next.items];
  const pairs = prev.items.map((before) => {
    const at = unmatched.findIndex((i) => i.description === before.description);
    return { before, after: at >= 0 ? unmatched.splice(at, 1)[0] : undefined };
  });
  for (const pair of pairs) pair.after ??= unmatched.shift();
  for (const { before, after } of pairs) {
    if (!after) {
      changes.push({ label: "Item removed", before: itemSummary(before), after: "—" });
      continue;
    }
    compare("Item description", before.description, after.description);
    compare(`Item “${after.description}” quantity`, before.qty, after.qty);
    compare(`Item “${after.description}” unit price`, formatCurrency(before.unitPrice), formatCurrency(after.unitPrice));
  }
  for (const added of unmatched) changes.push({ label: "Item added", before: "—", after: itemSummary(added) });

  field("VAT", (po) => PO_VAT_MODES.find((m) => m.value === po.vatMode)?.label);
  field("Total amount", (po) => formatCurrency(total(po)));
  field("Payment terms", (po) => po.paymentTerms.filter(Boolean).join(" | "));
  field("Requisitioner", (po) => po.requisitioner);
  field("Purchasing officer", (po) => po.preparedBy);
  field("Authorized signatory", (po) => po.approvedBy);
  field("Signatory title", (po) => po.approvedByTitle);
  return changes;
}
