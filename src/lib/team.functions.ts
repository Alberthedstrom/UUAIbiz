import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AppRole } from "@/lib/roles";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin only");
}

export const createTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { name: string; email: string; role: AppRole }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createPasswordLink, unusablePassword } = await import("@/lib/password-links.server");
    // The member never learns this password: they set their own through the
    // one-time link in the welcome email.
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: unusablePassword(),
      email_confirm: true,
      user_metadata: { name: data.name, must_change_password: true },
    });
    if (error) throw new Error(error.message);
    if (!created.user) throw new Error("User not created");
    const { error: roleErr } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: created.user.id, role: data.role });
    if (roleErr) throw new Error(roleErr.message);
    const link = await createPasswordLink(data.email, "welcome");
    const { sendEmail } = await import("@/lib/email.server");
    const { welcomeEmail } = await import("@/lib/emails/templates");
    const { subject, html } = welcomeEmail({ name: data.name, email: data.email, link });
    const { sent } = await sendEmail({ to: data.email, subject, html });
    // Only hand the link back to the admin when the email didn't go out, so
    // they can pass it on themselves.
    return { id: created.user.id, emailSent: sent, link: sent ? null : link };
  });

export const deleteTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) throw new Error("Cannot remove yourself");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setMemberRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; role: AppRole }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: data.userId, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const resetMemberPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error } = await supabaseAdmin
      .from("profiles")
      .select("name, email")
      .eq("id", data.userId)
      .single();
    if (error) throw new Error(error.message);
    if (!profile?.email) throw new Error("This member has no email address");
    // Sends a one-time link; the current password keeps working until the
    // member actually chooses a new one.
    const { createPasswordLink } = await import("@/lib/password-links.server");
    const link = await createPasswordLink(profile.email, "reset");
    const { sendEmail } = await import("@/lib/email.server");
    const { passwordResetEmail } = await import("@/lib/emails/templates");
    const { subject, html } = passwordResetEmail({
      name: profile.name ?? "",
      email: profile.email,
      link,
      byAdmin: true,
    });
    const { sent } = await sendEmail({ to: profile.email, subject, html });
    return { email: profile.email, emailSent: sent, link: sent ? null : link };
  });
