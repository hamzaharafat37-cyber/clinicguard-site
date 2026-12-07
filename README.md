# Lumio

**Start the thing you keep putting off.** Pick a focus window, get one small first step, and start a calm five-minute focus. A trusted buddy can see *that* you showed up, never *what* you're working on.

Live: https://lumio-focus.vercel.app · App: `/app/` · App Demo: `/demo/`

## What's in it

- **Homepage** (`/`): what Lumio does, the interactive 3D island preview, pricing and FAQ.
- **App** (`/app/`): Today (focus window, suggested start, queue, daily card), Planner, Together (one buddy, demo friends, cooperative challenge), Progress (week stats, 3D island, card journal, achievements).
- **Focus mode**: timer, current step, "I'm stuck" help, pickup note, sparks for your island when you finish.
- **Island**: focus and finished tasks earn sparks (up to 25 a day). You choose which of six buildings to upgrade, five stages each. Nothing decays.
- **Daily card**: one line and one small action a day, with an evening close and a journal. No points or streak penalties.
- **AI** (with an account): brain dump to plan, first steps, "make it smaller".
- **App Demo** (`/demo/`): the live app inside a phone frame, with a one-tap demo account.

## Where data lives

| Where | What |
|---|---|
| Browser (localStorage `lumio:demo:v1`) | Tasks, steps, focus sessions, island, daily cards, settings |
| Neon (only with an account) | Email, scrypt password hash, plan, today's AI count, buddy and sharing settings |
| Neon `events` / `ai_usage` | Event names and token counts. Never task text |
| Anthropic | Text or a file you submit for AI help |

## Limits and pricing

- Free account: 5 AI actions a day. Lumio Plus ($6.99/month via Stripe Checkout): 100 a day, fair use.
- Limits are enforced on the server with one atomic SQL update. Failed AI calls are refunded.

## Environment variables (Vercel → Settings → Environment Variables)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Neon (added automatically when Neon is connected) |
| `ANTHROPIC_API_KEY` | Claude for AI features |
| `STRIPE_SECRET_KEY` | Stripe Checkout |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the subscription webhook |
| `PRICE_CENTS` | Optional, default `699` ($6.99 a month) |

Tables are created automatically. The demo account `demo@demo.com` / `password123!` is created automatically with paid access and can't be deleted.

## Local preview

Run `npm ci`, then `npm run dev`, and open http://127.0.0.1:8766. The preview uses an in-memory PostgreSQL database. `npm test` runs the test suite.
