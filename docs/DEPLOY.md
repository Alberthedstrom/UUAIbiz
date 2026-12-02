# Deploying to Cloudflare Workers

Production runs at **https://crm.uuais.com** as a Cloudflare Worker named `uuais-crm`.
`npm run build` already produces a Worker: the Lovable Vite config builds with
Nitro's `cloudflare-module` preset and merges [`wrangler.jsonc`](../wrangler.jsonc)
into `.output/server/wrangler.json`. `wrangler deploy` picks that file up on its own.

Supabase is not touched by deploys. Migrations are still pushed by hand (see README).

## One-time setup (dashboard)

The `uuais.com` zone is already on Cloudflare, in the same account as `accounting.uuais.com`.

1. **Workers & Pages → Create → Import a repository** → pick `All-Light/UUAIbiz`
   (the fork; sync it from `Williyami/UUAIbiz` to pick up Lovable changes).
   - Project name: `uuais-crm` (must match `name` in `wrangler.jsonc`)
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Root directory: `/`, production branch: `main`
   - Turn **off** non-production branch builds. Lovable pushes often and every
     build uses build minutes.
2. **Build variables** (Settings → Build → Variables and secrets). Vite bakes these
   into the browser bundle at build time, so they must exist during the build:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
3. **Runtime secrets** (Settings → Variables and secrets → type _Secret_). The
   server code reads these through `process.env`:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `RESEND_API_KEY`

   Add them as **Secret**, not plain text. Plain-text vars set in the dashboard
   are overwritten by `vars` in `wrangler.jsonc` on the next deploy; secrets are kept.
   `APP_URL` and `RESEND_FROM_EMAIL` live in `wrangler.jsonc`.

   The sender address must be on a domain verified in Resend. That's
   `crm.uuais.com`: a verified subdomain doesn't cover its parent, so an
   `@uuais.com` sender is refused and no email goes out. Without `RESEND_API_KEY`,
   emails are skipped and the app shows admins the link to pass on by hand.

4. Trigger the first deploy (push to `main`, or _Retry build_). The
   `crm.uuais.com` custom domain in `wrangler.jsonc` creates its DNS record and
   certificate on that first deploy.
5. **Supabase (project `ejefgpuqzxwndtlkgowa`) → Authentication → URL Configuration**:
   set _Site URL_ to `https://crm.uuais.com` and add `https://crm.uuais.com/**` to
   _Redirect URLs_. This project serves only the CRM (accounting uses a separate one).
6. Optional: protect the whole hostname with **Cloudflare Access**
   (Zero Trust → Access → Applications → Self-hosted → `crm.uuais.com`), the same
   way `accounting.uuais.com` is protected. Free for up to 50 users.

After that, every push to the fork's `main` deploys automatically. Lovable commits
land in `Williyami/UUAIbiz`, so bring them over with
GitHub's _Sync fork_ button, or `git pull upstream main && git push origin main`. Avoid
`gh repo sync --force`: once the fork has its own commits, it would delete them.

## Deploying from your machine instead

```bash
npx wrangler login
VITE_SUPABASE_URL=... VITE_SUPABASE_PUBLISHABLE_KEY=... npm run build
npx wrangler deploy
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY   # once per secret
```

Preview the production build locally in the real Workers runtime with
`npx wrangler dev` after building. Put local runtime secrets in
`.output/server/.dev.vars` (git-ignored, wiped by every build).

## No public duplicate URLs

`workers_dev` and `preview_urls` are off, so the Worker answers only on
`crm.uuais.com`. There is no `*.workers.dev` copy to redirect.

## Cost and limits

This runs on the **Workers Free plan**, which has no usage billing. Hitting a
limit makes requests fail; it never creates a charge.

| Limit (Free)                                               | What happens when hit                        |
| ---------------------------------------------------------- | -------------------------------------------- |
| 100,000 Worker requests per day, reset 00:00 UTC           | Requests get error 1027 until the reset      |
| 10 ms CPU per request (waiting on Supabase does not count) | That request fails (error 1102)              |
| Static assets (`/assets/*`, images)                        | Free and unlimited, do not count as requests |

Billing only becomes possible if someone upgrades the account to **Workers Paid**
($5/month minimum). Keep the account on Free and add no card to keep it at $0. If
Paid is ever needed (for example, frequent 1102 errors on heavy pages), set a
spending limit under Billing → Spend management first. It caps usage charges
on top of the $5, but enforcement is not instant.

Check usage under Workers & Pages → `uuais-crm` → Metrics, and errors under Logs.
