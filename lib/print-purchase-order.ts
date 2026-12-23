import { PRINT_NO_FIND_HIGHLIGHT_CSS } from "@/lib/print-find-highlight";
import { purchaseOrderPrintFileName, purchaseOrderPrintHtmlTitle } from "@/lib/purchase-order-print-filename";

/** Opens the browser print dialog with the PO exactly as shown on screen (also "Save as PDF"). */
export async function printPurchaseOrder(
  source: HTMLElement,
  name: { poNumber: string; vendorName: string }
): Promise<void> {
  const previousTitle = document.title;
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:absolute;width:0;height:0;border:0;opacity:0;pointer-events:none;";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  const printWin = iframe.contentWindow;
  if (!doc || !printWin) {
    iframe.remove();
    throw new Error("Couldn't open the print dialog. Please try again.");
  }
  document.title = purchaseOrderPrintFileName(name);
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><base href="${window.location.origin}/" /><title>${purchaseOrderPrintHtmlTitle(name)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <style>*{box-sizing:border-box}body{font-family:'Plus Jakarta Sans',sans-serif;margin:0;padding:0;font-size:11px;color:#1e293b}img{max-width:240px;height:auto}table{width:100%;border-collapse:collapse;font-size:9px;table-layout:fixed}@page{size:A4;margin:12mm}@media print{body{margin:0;padding:0}.po-print-root{max-width:186mm!important;width:100%!important;padding:0 8mm!important}.po-table-header th{background:#e8e8e8!important}}${PRINT_NO_FIND_HIGHLIGHT_CSS}</style>
      </head><body>${source.innerHTML}</body></html>`);
  doc.close();
  await Promise.all(
    Array.from(doc.querySelectorAll("img")).map((img) =>
      img.complete
        ? undefined
        : new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
            setTimeout(resolve, 500);
          })
    )
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  await new Promise<void>((resolve) => {
    printWin.onafterprint = () => resolve();
    setTimeout(resolve, 3000);
    printWin.focus();
    printWin.print();
  });
  document.title = previousTitle;
  iframe.remove();
}
