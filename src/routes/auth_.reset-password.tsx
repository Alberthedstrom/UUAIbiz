import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { toast } from "sonner";

type Search = { token_hash?: string; welcome?: boolean };

// Landing page for the one-time links in welcome and reset emails. The token
// is only redeemed when the form is submitted, so mail scanners that prefetch
// the link don't use it up.
export const Route = createFileRoute("/auth_/reset-password")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): Search => ({
    token_hash: typeof search.token_hash === "string" ? search.token_hash : undefined,
    welcome: search.welcome === 1 || search.welcome === "1" || search.welcome === true,
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const search = Route.useSearch();
  // Captured once: the effect below strips the token from the URL, after which
  // the router reports empty search params.
  const [{ token_hash: tokenHash, welcome }] = useState(search);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  // Set once the token has been redeemed, so a retry after a rejected
  // password doesn't try to use the same token twice.
  const [verified, setVerified] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(
    tokenHash ? null : "This link is missing its code.",
  );

  useEffect(() => {
    // Keep the token out of browser history once we've read it.
    if (tokenHash) window.history.replaceState(null, "", window.location.pathname);
  }, [tokenHash]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return toast.error("Password must be at least 8 characters");
    if (password !== confirm) return toast.error("Passwords do not match");
    setLoading(true);
    try {
      if (!verified) {
        const { error } = await supabase.auth.verifyOtp({
          type: "recovery",
          token_hash: tokenHash!,
        });
        if (error) {
          setLinkError("This link has expired or has already been used.");
          return;
        }
        setVerified(true);
      }
      const { data, error } = await supabase.auth.updateUser({
        password,
        data: { must_change_password: false },
      });
      if (error) return toast.error(error.message);
      await supabase
        .from("profiles")
        .update({ must_change_password: false })
        .eq("id", data.user.id);
      qc.clear();
      toast.success(welcome ? "Password set — welcome!" : "Password updated");
      navigate({ to: welcome ? "/auth/setup-profile" : "/dashboard" });
    } finally {
      setLoading(false);
    }
  }

  if (linkError) {
    return (
      <AuthLayout heading="Link not valid" sub={linkError}>
        <div className="space-y-4 text-sm text-muted-foreground">
          <p>
            Request a fresh link with <span className="text-foreground">Forgot password?</span> on
            the sign-in page, or ask a team lead to send you one.
          </p>
          <Button asChild className="w-full">
            <Link to="/auth">Back to sign in</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      heading={welcome ? "Set your password" : "Choose a new password"}
      sub={
        welcome
          ? "Choose a password to finish setting up your account."
          : "Enter a new password for your account."
      }
    >
      <form onSubmit={onSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="p1" className="microlabel text-muted-foreground">
            New password
          </Label>
          <PasswordInput
            id="p1"
            autoComplete="new-password"
            autoFocus
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="p2" className="microlabel text-muted-foreground">
            Confirm password
          </Label>
          <PasswordInput
            id="p2"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Saving…" : welcome ? "Set password & sign in" : "Save password"}
        </Button>
      </form>
    </AuthLayout>
  );
}
