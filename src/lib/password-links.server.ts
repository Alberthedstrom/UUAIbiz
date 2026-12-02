// One-time "set your password" links, used for welcome, admin reset and
// self-service "forgot password" emails.
//
// The link carries a Supabase recovery token_hash. /auth/reset-password only
// redeems it (verifyOtp) when the person submits a new password, so email
// scanners that prefetch links can't burn the token. We send the email
// ourselves through Resend, so this doesn't depend on Supabase's SMTP or its
// redirect-URL allowlist.

export type PasswordLinkPurpose = "welcome" | "reset";

function appUrl() {
  return (process.env.APP_URL || "https://crm.uuais.com").replace(/\/+$/, "");
}

export async function createPasswordLink(email: string, purpose: PasswordLinkPurpose) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: "recovery",
    email,
  });
  if (error) throw new Error(error.message);
  const tokenHash = data.properties?.hashed_token;
  if (!tokenHash) throw new Error("Supabase did not return a recovery token");
  const params = new URLSearchParams({ token_hash: tokenHash });
  if (purpose === "welcome") params.set("welcome", "1");
  return `${appUrl()}/auth/reset-password?${params.toString()}`;
}

/** Cryptographically random throwaway password nobody ever sees. */
export function unusablePassword() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
