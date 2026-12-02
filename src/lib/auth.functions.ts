import { createServerFn } from "@tanstack/react-start";

// Minimum gap between reset emails to the same account, so the public form
// can't be used to flood someone's inbox.
const RESEND_COOLDOWN_MS = 60_000;

/**
 * Self-service "forgot password". Always resolves the same way whether or not
 * the email has an account, so it can't be used to discover who is a member.
 */
export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((d: { email: string }) => d)
  .handler(async ({ data }) => {
    const email = String(data.email ?? "")
      .trim()
      .toLowerCase();
    if (!email || !email.includes("@") || email.length > 320) {
      throw new Error("Enter a valid email address");
    }

    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      // Escape LIKE wildcards so "%" can't match someone else's row.
      const pattern = email.replace(/[\\%_]/g, (c) => `\\${c}`);
      const { data: profile, error } = await supabaseAdmin
        .from("profiles")
        .select("id, name, email")
        .ilike("email", pattern)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!profile?.email) return { ok: true };

      const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(profile.id);
      const lastSent = authUser.user?.recovery_sent_at;
      if (lastSent && Date.now() - Date.parse(lastSent) < RESEND_COOLDOWN_MS) {
        return { ok: true };
      }

      const { createPasswordLink } = await import("@/lib/password-links.server");
      const { sendEmail } = await import("@/lib/email.server");
      const { passwordResetEmail } = await import("@/lib/emails/templates");
      const link = await createPasswordLink(profile.email, "reset");
      const { subject, html } = passwordResetEmail({
        name: profile.name ?? "",
        email: profile.email,
        link,
        byAdmin: false,
      });
      await sendEmail({ to: profile.email, subject, html });
    } catch (err) {
      // Log, but answer like every other request so failures don't leak
      // whether the account exists.
      console.error("requestPasswordReset failed:", err);
    }
    return { ok: true };
  });
