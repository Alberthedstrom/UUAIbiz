import { renderEmailLayout, MUTED } from "./layout";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function emailBox(email: string) {
  return `
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%;">
          <tr>
            <td style="padding:10px 14px;background-color:#f3efe8;font-size:13px;">
              <span style="color:${MUTED};">Your email</span><br/>${escapeHtml(email)}
            </td>
          </tr>
        </table>`;
}

const LINK_NOTE = `<p style="margin:0;font-size:12px;color:${MUTED};">The link works once and expires after an hour. If it has expired, use “Forgot password?” on the sign-in page to get a new one.</p>`;

export function welcomeEmail({ name, email, link }: { name: string; email: string; link: string }) {
  return {
    subject: "Your UUAIS Business Hub account is ready",
    html: renderEmailLayout({
      preheader: "An account has been created for you on the Business Hub.",
      heading: `Welcome, ${escapeHtml(name || email)}`,
      bodyHtml: `
        <p style="margin:0 0 12px;">An account has been created for you on the UUAIS Business Hub. Click the button below to choose your password and finish setting it up.</p>
        ${emailBox(email)}
        ${LINK_NOTE}
      `,
      cta: { label: "Set your password", url: link },
    }),
  };
}

export function passwordResetEmail({
  name,
  email,
  link,
  byAdmin,
}: {
  name: string;
  email: string;
  link: string;
  byAdmin: boolean;
}) {
  const greeting = name ? `, ${escapeHtml(name)}` : "";
  const intro = byAdmin
    ? `An admin sent you a password reset link for the UUAIS Business Hub${greeting}.`
    : `Someone asked to reset the password for your UUAIS Business Hub account${greeting}. If it wasn't you, ignore this email — your password stays the same.`;
  return {
    subject: "Reset your UUAIS Business Hub password",
    html: renderEmailLayout({
      preheader: "Choose a new password for the Business Hub.",
      heading: "Password reset",
      bodyHtml: `
        <p style="margin:0 0 12px;">${intro} Click the button below to choose a new password.</p>
        ${emailBox(email)}
        ${LINK_NOTE}
      `,
      cta: { label: "Choose a new password", url: link },
    }),
  };
}
