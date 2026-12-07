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
- Design: calm-modern, one-finger friendly on mobile (bottom tabs, 44px+ tap targets, key actions in the bottom half) and good with a mouse. Light only for now; dark mode is a later step.
- Hamzah prefers short, direct, step-by-step explanations.

## The app (/app/)
- Tabs: Today, Planner, Together, Progress, plus a full-screen Focus. On desktop it shows inside a phone frame; at 600px wide or less it fills the screen.
- Files: `app/index.html` (markup + icon sprite), `app/app.css` (tokens), `app/app.js` (all logic), `app/island3d.js` + `app/island-core.js` (3D island), `app/ritual-core.js` + `app/ritual.js` (daily card), `app/vendor/three.min.js`, `app/art/*.svg`, `app/fonts/` (self-hosted Plus Jakarta Sans, OFL).
- Palette "Pine & Glow" (chosen to look nothing like Tiimo's lavender): sage paper `#F4F5F0`, ink `#15241F`, pine `#1E5B4F` for buttons and active states, sunglow `#FFC548` only for Start actions, the homepage "Open App Demo" and reward moments, coral `#E9785A` for warm social touches (icons and tints only, never text). No purple, no red for missed things, flat surfaces.
- Island: `app/island3d.js` (`window.LumioIsland3D`) is a real 3D island built with Three.js. `app/vendor/three.min.js` is a minified subset bundle of three r187 (MIT, about 150 KB gzipped), injected only when an island scrolls into view. `mount(el, {state, interactive, compact, night: 'auto'|bool, autoRotate, onSelect(id), label})` returns `{update(state, {animate, focus}), select(id), celebrate(id?), setNight, destroy, ready}`. Static meshes are merged per material, so the scene is a few dozen draw calls. Rendering pauses when off screen or the tab is hidden. Reduced motion freezes waves, boats and the draw animation. Without WebGL it falls back to the CSS voxel town in `app/town3d.js` (`window.LumioTown`), which is kept only for that.
- Sparks and upgrades: `app/island-core.js` (`window.LumioIsland`, pure, tested in `tests/island.test.js`). Six buildings (home, lighthouse, library, cafe, mill, harbor) with 5 stages each. Costs per stage: 5, 10, 18, 28, 40. Sparks: +3 for starting a focus of at least 30 s, +1 per 5 focused minutes (max +6), +2 for a finished real task. There is a daily cap of 25, and each grant is keyed by session or task id so it pays once. A new island starts with a beach hut and 10 starter sparks. Past sessions are credited once on first load. Nothing decays, nothing can be bought, and there is no raiding. State lives in `S.island`. Used on the homepage ("days of showing up" preview slider), in Progress (interactive, with building list and upgrade sheet), in Together (small) and on the focus done screen (sparks earned plus "Upgrade your island").
- Daily card: `app/ritual-core.js` (`window.LumioRitual`, pure, tested in `tests/ritual.test.js`) and `app/ritual.js` (UI). Draw ritual of about 3.4 s (or instant with reduced motion), then a card with one line and one small action, "Keep this", and "Not for me today" (one redraw, then set aside). The evening close (after 5 pm, or "Close it now") offers Done or Not today with a warm one-line reply and "Tomorrow's card unlocks at midnight". "Welcome back" appears after a gap; there are no penalties. The card journal lives in Progress. No fortune repeats until all 24 are seen, the action category changes daily, and actions don't repeat within a category cycle. A provider interface (`LumioRitual.setProvider({pick})`) lets a backend supply cards later. Copy rules: second person, gentle, no exclamation marks. Do not add points, punishing streaks, leaderboards, push copy or social sharing to the card without asking.
- Data: tasks and focus history live on the device in `localStorage` under `lumio:demo:v1`. Old data from `comeback:v1` is imported once. Accounts, AI and the buddy use the real APIs.
- Website handoffs: `/app/?q=<text>` runs the AI on that text, `/app/?demo=1` logs into the demo account, `/app/#account` opens the account sheet, and `/app/#/join/<token>` opens an invite.
- Honesty: sample tasks and demo friends (Maya, Leo, Jin) are labeled. Progress, sparks and achievements come only from real sessions and tasks (plus the labeled starter sparks).
- Design review screenshots are in `design-review/`.

## Next up
The island: sparks earned for starting (daily cap), buildings to upgrade, a night sky with a star per start, and a buddy bridge (needs island progress stored on the server).

## Known gaps (not built yet)
Password reset, automatic cross-device sync, push notifications, a browser extension, and staging verification of live integrations.

## Naming note
"Lumio" is also a registered trademark of SMART Technologies (education software), so the name may change again before a public launch.
