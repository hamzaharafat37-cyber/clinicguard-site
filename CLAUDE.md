# Lumio

Lumio helps students start tasks they've been avoiding. It gives an AI first step, then a five-minute focus session, plus an optional trusted buddy who sees *that* you started but never *what* you're working on.
Penn State student startup and class project. Earlier names: ClinicGuard Personal, then Comeback, then Lumio, briefly Stepify, now Lumio again.

- Live site: https://clinicguard-site.vercel.app (deployed by Vercel on every push to `main`)
- Repo: github.com/hamzaharafat37-cyber/clinicguard-site

## Class requirements (never break these)
- A homepage, real login backed by Neon, a working AI feature, and Stripe Checkout.
- A demo account, `demo@demo.com` / `password123!`, with full paid access. `ensureSchema()` seeds it with plan `personal`.
- Graders must be able to get in easily:
  - The login screen opens on "Log in", not sign-up.
  - "Try the full demo" buttons (`data-demo`) log straight into the demo account.
  - Signing up with an existing email and the correct password just logs you in.
  - The demo account can still open Stripe Checkout (the "Open Stripe checkout" box on the account page), so Stripe is visible even though the demo is already paid.

## Stack
- A static frontend: `index.html`, `styles.css`, `app.js` (hash router), `when.js` (time parsing, exposed as `window.ComebackWhen`), `sw.js` (network first, never caches `/api`).
- Vercel serverless functions in `/api`, written in CommonJS:
  - `_lib.js` holds the schema, auth helpers, the AI quota and `callClaude`.
  - `auth.js` handles login, signup, logout and account delete.
  - `step.js` handles the AI actions: `breakdown`, `smaller`, `another`.
  - `together.js` is the buddy system.
  - `checkout.js` is Stripe Checkout over REST, sold as the Lumio Plus subscription at $6.99/month (`mode=subscription`). Payment is verified on return using `client_reference_id`. When configured, `stripe-webhook.js` reconciles access against Stripe subscription state.
  - `event.js` is anonymous analytics with a whitelist of event names.
  - `plan.js` serves Today and Labs. It drafts plans from text or selected PNG, JPEG, or PDF files.
  - `circles.js` provides private invite codes, membership, and a shared timer.
  - `tasks.js` supports opt-in account backups with revision checks.
- Database: Neon Postgres via `@neondatabase/serverless` (`neon(url).query(text, params)`). The schema is additive only: `CREATE IF NOT EXISTS` and `ALTER ... ADD COLUMN IF NOT EXISTS`.
- AI: `claude-haiku-5-5` via the Anthropic Messages API, called from the server only. Usage logs record token counts only, never content.
  - Quota limits: free 5 a day, paid 100 a day.
  - `reserveAi` takes quota atomically; `refundAi` gives it back if a call fails.
- Auth: passwords hashed with scrypt. The session token is random and stored as a sha256. It travels in the HttpOnly cookie `cg_session` (SameSite=Lax, Secure except on localhost).
- Buddy system (`together.js`):
  - One buddy at a time. Invites expire after 7 days and only the token hash is stored.
  - Nudges and "together" requests have a 30-minute cooldown, enforced on the server.
  - Sharing is off by default. Turning it off deletes the user's `focus_status`.
  - A buddy's status payload must never include task text.

## Environment variables (set in Vercel; never commit them)
`DATABASE_URL` (or `POSTGRES_URL`), `ANTHROPIC_API_KEY`, `STRIPE_SECRET_KEY`, and optionally `PRICE_CENTS` (default 699).
Stripe needs only the secret key. The publishable key isn't used, because checkout redirects to Stripe's hosted page.
`.env*` is in .gitignore. Never print or hardcode secrets, and never put keys in client code.

## Commands
- `npm test` runs node:test on `tests/*.test.js`. The API tests use PGlite through `global.__cgTestSql`, so they don't need a real database.
- Deploy by pushing to `main`.

## Rules
- Don't change production data or the live database without asking Hamzah first.
- Never present mocked behavior as working backend functionality.
- Keep the internal storage keys `comeback:v1`, `comeback:theme` and `comeback:join`, and the global `window.ComebackWhen`. Renaming them would wipe users' saved data.
- `legacy/` and `msp*` hold the old ClinicGuard site and are kept for reference.
- Design: one-finger friendly on mobile (bottom tabs, big tap targets) and works well with a mouse. Dark mode uses `[data-theme]`.
- Hamzah prefers short, direct, step-by-step explanations.

## App demo (/demo/)
- `demo/` is the mobile-first Lumio app that matches the approved design (Today, Planner, Together, Progress, plus a full-screen Focus). The homepage's "Open App Demo" buttons link here.
- On desktop it renders inside a phone frame; at 600px wide or less it fills the screen like a native app.
- Files: `demo/index.html` (markup plus icon sprite), `demo/app.css` (design tokens), `demo/app.js` (all logic), `demo/district.js` (isometric district SVG), `demo/art/*.svg`, `demo/fonts/` (self-hosted Plus Jakarta Sans, OFL).
- Where data lives:
  - Tasks and focus history: on the device, in `localStorage` under `lumio:demo:v1`.
  - Accounts, AI and the buddy: the real APIs (`/api/auth`, `/api/plan`, `/api/step`, `/api/together`, `/api/checkout` with `from: 'demo'`).
- Honesty rules: sample tasks and the demo friends Maya, Leo and Jin are labeled as samples or demo data. Progress, district level and achievements come only from real sessions.
- Design review screenshots are in `design-review/`.

## Known gaps (not built yet)
Password reset, automatic cross-device sync, push notifications, a browser extension, and staging verification of live integrations.

## Naming note
"Lumio" is also a registered trademark of SMART Technologies (education software), so the name may change again before a public launch.
