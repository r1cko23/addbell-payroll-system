"use client";

import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/**
 * In-app replacement for window.confirm / window.prompt. <ConfirmDialogHost /> is mounted once
 * in app/layout.tsx; call `await askConfirm(...)` or `await askText(...)` from any handler.
 */

type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};
type TextOptions = ConfirmOptions & { label?: string; placeholder?: string; required?: boolean };

type Request =
  | ({ kind: "confirm"; resolve: (v: boolean) => void } & ConfirmOptions)
  | ({ kind: "text"; resolve: (v: string | null) => void } & TextOptions);

let show: ((r: Request) => void) | null = null;

export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  if (!show) return Promise.resolve(window.confirm(options.description ? `${options.title}\n\n${options.description}` : options.title));
  return new Promise((resolve) => show!({ kind: "confirm", resolve, ...options }));
}

/** Resolves to the trimmed text, or null when cancelled. */
export function askText(options: TextOptions): Promise<string | null> {
  if (!show) return Promise.resolve(window.prompt(options.title));
  return new Promise((resolve) => show!({ kind: "text", resolve, ...options }));
}

export function ConfirmDialogHost() {
  const [req, setReq] = useState<Request | null>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    show = (r) => {
      setText("");
      setReq(r);
    };
    return () => {
      show = null;
    };
  }, []);

  const close = (ok: boolean) => {
    if (!req) return;
    if (req.kind === "confirm") req.resolve(ok);
    else req.resolve(ok ? text.trim() : null);
    setReq(null);
  };

  const needsText = req?.kind === "text" && req.required !== false && !text.trim();

  return (
    <AlertDialog open={!!req} onOpenChange={(open) => !open && close(false)}>
      <AlertDialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!needsText) close(true);
          }}
          className="grid gap-4"
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{req?.title}</AlertDialogTitle>
            {req?.description ? <AlertDialogDescription>{req.description}</AlertDialogDescription> : null}
          </AlertDialogHeader>
          {req?.kind === "text" ? (
            <div className="grid gap-1.5">
              {req.label ? <label className="text-sm font-medium" htmlFor="ask-text">{req.label}</label> : null}
              <Textarea
                id="ask-text"
                autoFocus
                rows={3}
                value={text}
                placeholder={req.placeholder}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">{req?.cancelLabel ?? "Cancel"}</AlertDialogCancel>
            <Button type="submit" variant={req?.destructive ? "destructive" : "default"} disabled={needsText}>
              {req?.confirmLabel ?? "Confirm"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
