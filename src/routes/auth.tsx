import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { toast } from "sonner";
import { adminExists, bootstrapFirstAdmin } from "@/lib/bootstrap.functions";
import { requestPasswordReset } from "@/lib/auth.functions";
import { useMutation } from "@tanstack/react-query";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/dashboard" });
  },
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "forgot" | "bootstrap">("login");
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [requestOpen, setRequestOpen] = useState(false);

  useEffect(() => {
    adminExists()
      .then((r) => {
        if (!r.exists) setMode("bootstrap");
      })
      .catch(() => {});
  }, []);

  function showLogin() {
    setMode("login");
    setResetSentTo(null);
    setPassword("");
  }

  async function onSubmitLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast.error(
        error.message === "Invalid login credentials"
          ? "Wrong email or password. First time here? Use “Forgot password?” to set one."
          : error.message,
      );
      return;
    }
    const mustChange = (data.user?.user_metadata as any)?.must_change_password;
    navigate({ to: mustChange ? "/auth/change-password" : "/dashboard" });
  }

  async function onSubmitForgot(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await requestPasswordReset({ data: { email } });
      setResetSentTo(email.trim());
    } catch (err: any) {
      toast.error(err.message ?? "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitBootstrap(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await bootstrapFirstAdmin({ data: { name, email, password } });
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setLoading(false);
      if (error) return toast.error(error.message);
      toast.success("Admin account created");
      navigate({ to: "/dashboard" });
    } catch (err: any) {
      setLoading(false);
      toast.error(err.message ?? "Bootstrap failed");
    }
  }

  if (mode === "bootstrap") {
    return (
      <AuthLayout heading="First-time setup" sub="Create the first admin account to get started.">
        <form onSubmit={onSubmitBootstrap} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="name" className="microlabel text-muted-foreground">
              Full name
            </Label>
            <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email" className="microlabel text-muted-foreground">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password" className="microlabel text-muted-foreground">
              Password
            </Label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Working…" : "Create admin account"}
          </Button>
        </form>
      </AuthLayout>
    );
  }

  if (mode === "forgot") {
    return (
      <AuthLayout
        heading={resetSentTo ? "Check your email" : "Reset your password"}
        sub={
          resetSentTo
            ? "If that email belongs to an account, a link to choose a new password is on its way."
            : "Enter your email and we'll send you a link to choose a new password. This also works if you've never set one."
        }
      >
        {resetSentTo ? (
          <div className="space-y-5">
            <div className="border bg-muted/60 px-3 py-2">
              <span className="truncate font-mono text-xs">{resetSentTo}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              The link works once and expires after an hour. Nothing arrived? Check spam, then try
              again in a minute.
            </p>
            <Button type="button" className="w-full" onClick={showLogin}>
              Back to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmitForgot} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="microlabel text-muted-foreground">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Sending…" : "Send reset link"}
            </Button>
            <button
              type="button"
              onClick={showLogin}
              className="microlabel block w-full text-center text-[10px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              Back to sign in
            </button>
          </form>
        )}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout heading="Sign in" sub="Welcome back — sign in with your email and password.">
      <form onSubmit={onSubmitLogin} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email" className="microlabel text-muted-foreground">
            Email
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="password" className="microlabel text-muted-foreground">
              Password
            </Label>
            <button
              type="button"
              onClick={() => setMode("forgot")}
              className="microlabel text-[10px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              Forgot password?
            </button>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </Button>
        <p className="microlabel pt-1 text-center text-[10px] text-muted-foreground/70">
          No self sign-up — ask a team lead for access, or{" "}
          <button
            type="button"
            onClick={() => setRequestOpen(true)}
            className="underline underline-offset-2 hover:text-foreground"
          >
            request access
          </button>
        </p>
      </form>
      <RequestAccessDialog open={requestOpen} onOpenChange={setRequestOpen} />
    </AuthLayout>
  );
}

function RequestAccessDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  const submit = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("access_requests")
        .insert({ name: name.trim(), email: email.trim(), message: message.trim() || null });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Request sent — a team lead will follow up.");
      onOpenChange(false);
      setName("");
      setEmail("");
      setMessage("");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-medium tracking-tight">
            Request access
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !email.trim()) return toast.error("Name and email are required");
            submit.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label className="microlabel text-muted-foreground">Full name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label className="microlabel text-muted-foreground">Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label className="microlabel text-muted-foreground">Message (optional)</Label>
            <Textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Which team, why you need access…"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submit.isPending}>
              {submit.isPending ? "Sending…" : "Send request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
