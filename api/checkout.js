// Stripe Checkout (monthly subscription, Lumio Plus):
//   POST /api/checkout?action=create  -> { url } to redirect to Stripe
//   POST /api/checkout?action=verify  { sessionId } -> marks the account as Plus
// Env: STRIPE_SECRET_KEY (sk_test_... while testing, sk_live_... for real money). Only the secret key is needed;
//      the publishable key isn't used because we redirect to Stripe's hosted checkout page.
//      PRICE_CENTS (optional, default 699 = $6.99 a month)
//      STRIPE_TAX_CODE (optional, default txcd_10103000 = SaaS, personal use)
// With STRIPE_WEBHOOK_SECRET configured, the signed webhook manages access.

const L = require('./_lib');

const { stripe } = require('./_stripe');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST.' }); }
  if (!L.getSql()) return res.status(503).json({ error: 'Accounts are not set up yet.' });
  if (!process.env.STRIPE_SECRET_KEY) return res.status(503).json({ error: 'Payments are not set up yet: STRIPE_SECRET_KEY is missing on the server.' });

  const action = String(req.query?.action || new URL(req.url, 'http://x').searchParams.get('action') || '');
  try {
    await L.ensureSchema();
    const user = await L.currentUser(req);
    if (!user) return res.status(401).json({ error: 'Log in first so we can attach Lumio Plus to your account.' });

    const isDemo = user.email === L.DEMO_EMAIL;
    if (isDemo && !/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY)) {
      return res.status(403).json({ error: 'Demo checkout is available in the Stripe test environment.' });
    }

    if (action === 'create') {
      if (user.plan === 'personal' && !isDemo) return res.status(200).json({ already: true });
      const cents = Math.max(50, parseInt(process.env.PRICE_CENTS || '699', 10) || 699);
      const origin = L.siteOrigin(req);
      const session = await stripe('checkout/sessions', 'POST', {
        mode: 'subscription',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(cents),
        'line_items[0][price_data][recurring][interval]': 'month',
        'line_items[0][price_data][product_data][name]': 'Lumio Plus',
        // Stripe tax category; required when Managed Payments is on. SaaS - personal use.
        'line_items[0][price_data][product_data][tax_code]': process.env.STRIPE_TAX_CODE || 'txcd_10103000',
        'line_items[0][price_data][product_data][description]': 'Monthly. 100 AI actions a day (fair use), the browser extension when it ships. Cancel anytime.',
        customer_email: user.email,
        client_reference_id: String(user.id),
        'metadata[user_id]': String(user.id),
        'subscription_data[metadata][user_id]': String(user.id),
        // The app demo at /demo/ asks to come back to itself; anything else returns to the main app.
        success_url: L.body(req).from === 'demo' ? `${origin}/demo/?checkout=success&session_id={CHECKOUT_SESSION_ID}#progress` : `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}#/account`,
        cancel_url: L.body(req).from === 'demo' ? `${origin}/demo/?checkout=cancel#progress` : `${origin}/?checkout=cancel#/account`,
      });
      return res.status(200).json({ url: session.url });
    }

    if (action === 'verify') {
      const sessionId = String(L.body(req).sessionId || '');
      if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return res.status(400).json({ error: 'Invalid checkout session.' });
      const s = await stripe(`checkout/sessions/${sessionId}`, 'GET');
      if (String(s.client_reference_id) !== String(user.id)) return res.status(403).json({ error: 'That payment belongs to a different account.' });
      if (s.payment_status !== 'paid') return res.status(402).json({ error: 'Payment not completed yet.' });
      const subId = typeof s.subscription === 'string' ? s.subscription : (s.subscription && s.subscription.id) || null;
      if (isDemo) return res.status(200).json({ user: L.publicUser(user) });
      if (process.env.STRIPE_WEBHOOK_SECRET) {
        return res.status(200).json({ user: L.publicUser(user), pending: user.plan !== 'personal' });
      }
      await L.q(`UPDATE users SET plan = 'personal', paid_at = now(), stripe_session = $1, stripe_subscription = COALESCE($3, stripe_subscription) WHERE id = $2`, [sessionId, user.id, subId]);
      const rows = await L.q('SELECT id, email, plan, ai_day, ai_count, display_name FROM users WHERE id = $1', [user.id]);
      return res.status(200).json({ user: L.publicUser(rows[0]) });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (err) {
    console.error('checkout error:', err.message);
    if (err.status === 401) return res.status(502).json({ error: 'The server\'s Stripe key is invalid. Check STRIPE_SECRET_KEY in Vercel.' });
    // Stripe's own 4xx messages explain setup problems (e.g. missing business name) and contain no secrets.
    if (err.status >= 400 && err.status < 500) return res.status(502).json({ error: `Stripe: ${String(err.message).slice(0, 300)}` });
    return res.status(502).json({ error: 'Payment service error. Please try again.' });
  }
};
