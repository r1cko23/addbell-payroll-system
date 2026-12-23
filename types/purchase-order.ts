/**
 * Purchase Order types - matches Addbell PO format and construction industry standards
 */

import type { PoVatMode } from "@/lib/po-vat";

export interface PurchaseOrderLineItem {
  itemNo: number;
  description: string;
  qty: string;
  unitPrice: number;
  totalAmount: number;
}

export interface PurchaseOrderVendor {
  name: string;
  contactPerson: string;
  tin: string;
  address: string;
  phone: string;
  email: string;
}

export interface PurchaseOrderCompany {
  name: string;
  tin: string;
  address: string;
  phone: string;
  email: string;
}

export interface PurchaseOrder {
  poNumber: string;
  date: string;
  vendor: PurchaseOrderVendor;
  requisitioner: string;
  company: PurchaseOrderCompany;
  projectTitle: string;
  deliverTo: string;
  /** Shown when purchasing created the PO without a client P.O. yet. */
  basisNote?: string;
  items: PurchaseOrderLineItem[];
  vatMode: PoVatMode;
  paymentTerms: string[];
  preparedBy: string;
  approvedBy: string;
  approvedByTitle: string;
  /** Client P.O. of the linked project; not printed, kept so version history shows a relink. */
  clientPoNumber?: string;
  /** Saved version being shown; 2 and up replaces "ORIGINAL COPY" on the print. */
  version?: number;
  /** Auto-set when printing - ISO string */
  printTimestamp?: string;
}

/** Default Addbell company info - from sample PO */
export const DEFAULT_COMPANY: PurchaseOrderCompany = {
  name: "ADD-BELL TECHNICAL SERVICES, INC.",
  tin: "007-997-875-00000",
  address: "BLK 6 LOT 26 LONDON ST. VILLA OLYMPIA 1 BRGY. MAHARLIKA SAN PEDRO LAGUNA",
  phone: "(02) 7117-6128",
  email: "admin@addbell.com",
};

/** Who suppliers email about a PO (footer note). */
export const PURCHASE_ORDER_CONTACT_EMAIL = "phen.conte@addbell.com";

/** Default payment terms — empty until a preset or manual term is chosen. */
export const DEFAULT_PAYMENT_TERMS: string[] = [];