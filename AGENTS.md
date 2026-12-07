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
  - "Try the demo account" on the homepage (`/app/?demo=1`) and "Use the demo account" in the app log straight into the demo account.
  - Signing up with an existing email and the correct password just logs you in.
  - The demo account can still open Stripe Checkout ("See the Stripe checkout" in the app's Account & settings sheet; the homepage links there), so Stripe is visible even though the demo is already paid.

## Stack
- Website: `index.html` + `home.css` + `home.js` (marketing only; the hero is a floating bubble that tilts with the mouse and cycles the four-step loop; redirects old `#/now`, `#/join/...` and `?checkout=` links to the app). `privacy.html` uses `home.css`.
- App: `app/` (the only app). App Demo: `demo/` (index.html, demo.css, demo.js) shows the live `/app/` in an iframe inside a phone frame with intro text, "Use the demo account" and Fullscreen; on screens 600px or narrower it redirects to `/app/`. Keep the homepage "Open App Demo" buttons (nav, hero, final section) pointing at `/demo/`; graders use them. `when.js` (time parsing, `window.ComebackWhen`) and `sw.js` (network first, never caches `/api`) are shared.
- Vercel serverless functions in `/api`, written in CommonJS:
  - `_lib.js` holds the schema, auth helpers, the AI quota and `callClaude`.
  - `auth.js` handles login, signup, logout and account delete.
  - `step.js` handles the AI actions: `breakdown`, `smaller`, `another`.
  - `together.js` is the buddy system.
  - `checkout.js` is Stripe Checkout over REST, sold as the Lumio Plus subscription at $6.99/month (`mode=subscription`). Payment is verified on return using `client_reference_id`. Without a webhook, a canceled subscription doesn't downgrade the account.
  - `event.js` is anonymous analytics with a whitelist of event names.
  - `plan.js` is legacy but still in use.
- Database: Neon Postgres via `@neondatabase/serverless` (`neon(url).query(text, params)`). The schema is additive only: `CREATE IF NOT EXISTS` and `ALTER ... ADD COLUMN IF NOT EXISTS`.
- AI: `Codex-haiku-5-5` via the Anthropic Messages API, called from the server only. Usage logs record token counts only, never content.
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
- Design: calm-modern, one-finger friendly on mobile (bottom tabs, 44px+ tap targets, key actions in the bottom half) and good with a mouse. Light only for now; dark mode is a later step.
- Hamzah prefers short, direct, step-by-step explanations.

## Next up
The island: sparks earned for starting (daily cap), buildings to upgrade, a night sky with a star per start, and a buddy bridge (needs island progress stored on the server).

## Known gaps (not built yet)
Password reset, Stripe webhook, push notifications, syncing tasks across devices, a browser extension.

## Naming note
"Lumio" is also a registered trademark of SMART Technologies (education software), so the name may change again before a public launch.

- Town: `app/town3d.js` (`window.LumioTown`) draws the town as a CSS-3D voxel island, with no libraries. `mount(el, {level, interactive, compact, night, showLocked})` returns `{setLevel(n, {animate}), setNight}`. Interactive mode supports drag and arrow keys to rotate, tapping a building (or Enter) for its card, and a day/night toggle. The next locked building shows as a see-through ghost, and newly unlocked buildings rise from the ground. Levels come from focus minutes (thresholds 0, 30, 90, 180, 300, 480, 720, 1000) and never go down. Used on the homepage (assembles on scroll, plus a "try it" minutes slider labeled as a preview), in Progress (interactive), in Together (small) and on the focus done screen (rise animation). `app/district.js` is the old 2D version, kept only for reference.
