import { toast } from "sonner";
import { askConfirm } from "@/components/ui/confirm-dialog";

/**
 * Asks, then cancels a portal request. The API deletes it, so there is no undo.
 * True when a cancel was sent, even if it failed: reload the list, the request may have been decided meanwhile.
 */
export async function cancelPortalRequest(url: string, employeeId: string, requestId: string, title: string): Promise<boolean> {
  const ok = await askConfirm({
    title,
    description: "It will be removed. You can file a new one if you still need it.",
    confirmLabel: "Cancel request",
    cancelLabel: "Keep request",
    destructive: true,
  });
  if (!ok) return false;
  const response = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ request_id: requestId, employee_id: employeeId }),
  }).catch(() => null);
  const payload = await response?.json().catch(() => ({}));
  if (!response?.ok) {
    toast.error(payload?.error || "Couldn't cancel the request. Check your connection and try again.");
    return true;
  }
  toast.success("Request cancelled.");
  return true;
}
