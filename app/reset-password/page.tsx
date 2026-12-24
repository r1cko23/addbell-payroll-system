"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Toaster, toast } from "react-hot-toast";

// This page must remain dynamic because it relies on Supabase auth recovery.
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function ResetPasswordClient() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [canReset, setCanReset] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    // The link works once, so it must be used only once even if this effect runs twice.
    if (started.current) return;
    started.current = true;
    const badLink = "This reset link is invalid or has expired.";

    void (async () => {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const query = new URLSearchParams(window.location.search);
      try {
        if (hash.get("error") || query.get("error")) {
          setLinkError(badLink);
          return;
        }
        const accessToken = hash.get("access_token");
        const refreshToken = hash.get("refresh_token");
        if (accessToken && refreshToken && hash.get("type") === "recovery") {
          const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
          if (error) setLinkError(badLink);
          else {
            window.history.replaceState(null, "", window.location.pathname);
            setCanReset(true);
          }
          return;
        }
        // The Supabase client exchanges a ?code= link by itself; getSession waits for that.
        const { data } = await supabase.auth.getSession();
        if (data.session) setCanReset(true);
        else if (query.get("code")) setLinkError(badLink);
      } catch (error) {
        console.error("Reading the reset link failed:", error);
        setLinkError("Couldn't check the reset link. Check your connection and reload the page.");
      } finally {
        setChecking(false);
      }
    })();
  }, [supabase]);

  const handleSendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    const response = await fetch("/api/auth/reset-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }).catch(() => null);
    setSending(false);
    if (!response?.ok) {
      toast.error("Couldn't send the link. Check your connection and try again.");
      return;
    }
    setSent(true);
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newPassword.trim() || !confirmPassword.trim()) {
      toast.error("Enter and confirm your new password.");
      return;
    }

    if (newPassword.trim().length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword.trim(),
      });

      if (error) {
        throw error;
      }

      toast.success("Password updated. You can now sign in.");
      router.push("/login");
      router.refresh();
    } catch (error: any) {
      const msg = error?.message || "Unable to update password. Try again.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "hsl(var(--background))",
            color: "hsl(var(--foreground))",
            border: "1px solid hsl(var(--border))",
          },
        }}
      />
      <div className="max-w-md w-full">
        <div className="bg-card rounded-2xl shadow-lg border p-8">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold text-primary mb-2">
              Reset password
            </h1>
            <p className="text-muted-foreground text-sm">
              {canReset || checking
                ? "Enter a new password for your account."
                : linkError ?? "Open this page from the link in your reset email, or get a new link."}
            </p>
          </div>

          {checking ? (
            <p role="status" className="text-center text-sm text-muted-foreground">Checking your link…</p>
          ) : !canReset ? (
            sent ? (
              <p role="status" className="text-sm text-foreground">
                If {email.trim()} has an account, a new link is on its way. Links can be sent once every 5 minutes,
                so check your spam folder before asking again.
              </p>
            ) : (
              <form onSubmit={handleSendLink} className="space-y-5">
                <div>
                  <label htmlFor="reset-email" className="block text-sm font-medium text-foreground mb-2">
                    Email
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-3 border border-input rounded-lg bg-background focus:ring-2 focus:ring-ring focus:border-transparent transition text-foreground"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sending}
                  className="w-full bg-primary text-primary-foreground py-3 rounded-lg font-semibold hover:opacity-90 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                >
                  {sending ? "Sending…" : "Send new link"}
                </button>
              </form>
            )
          ) : (
          <form onSubmit={handleReset} className="space-y-5">
            <div>
              <label
                htmlFor="new-password"
                className="block text-sm font-medium text-foreground mb-2"
              >
                New password
              </label>
              <input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-3 border border-input rounded-lg bg-background focus:ring-2 focus:ring-ring focus:border-transparent transition text-foreground"
                placeholder="••••••••"
                required
                minLength={8}
              />
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-sm font-medium text-foreground mb-2"
              >
                Confirm password
              </label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-3 border border-input rounded-lg bg-background focus:ring-2 focus:ring-ring focus:border-transparent transition text-foreground"
                placeholder="Repeat new password"
                required
                minLength={8}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary text-primary-foreground py-3 rounded-lg font-semibold hover:opacity-90 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              {loading ? "Updating password..." : "Update password"}
            </button>
          </form>
          )}
        </div>

        <div className="mt-6 text-center text-sm text-muted-foreground">
          <p>
            Return to{" "}
            <button
              onClick={() => router.push("/login")}
              className="text-primary hover:underline"
            >
              sign in
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">
          Loading...
        </div>
      }
    >
      <ResetPasswordClient />
    </Suspense>
  );
}