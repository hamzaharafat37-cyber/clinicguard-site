const { createHmac, timingSafeEqual } = require('node:crypto');
const L = require('./_lib');
const { stripe } = require('./_stripe');

const subscriptions = new Set([
  'customer.subscription.created', 'customer.subscription.updated',
  'customer.subscription.deleted', 'customer.subscription.paused', 'customer.subscription.resumed',
]);
const checkouts = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);

async function readPayload(req) {
  const parts = [];
  let length = 0;
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk);
    length += bytes.length;
    if (length > 512 * 1024) throw new Error('Payload too large');
    parts.push(bytes);
  }
  return Buffer.concat(parts);
}

function verified(payload, header, secret) {
  const parts = String(header || '').split(',').map(part => part.trim());
  const timestamp = parts.find(part => /^t=\d+$/.test(part))?.slice(2);
  if (!timestamp || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const digest = createHmac('sha256', secret).update(timestamp + '.').update(payload).digest();
  return parts.some(part => /^v1=[a-f0-9]{64}$/i.test(part) &&
    timingSafeEqual(digest, Buffer.from(part.slice(3), 'hex')));
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end(); }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !process.env.STRIPE_SECRET_KEY || !L.getSql()) return res.status(503).end();

  let event;
  try {
    const payload = await readPayload(req);
    if (!verified(payload, req.headers['stripe-signature'], secret)) return res.status(400).end();
    event = JSON.parse(payload);
  } catch {
    return res.status(400).end();
  }

  const object = event?.data?.object;
  const checkout = checkouts.has(event?.type);
  if (!object || (!checkout && !subscriptions.has(event?.type))) return res.status(204).end();
  if (checkout && (object.mode !== 'subscription' || object.payment_status !== 'paid')) return res.status(204).end();
  const id = checkout ? object.subscription : object.id;
  if (typeof id !== 'string' || !/^sub_[A-Za-z0-9]+$/.test(id)) return res.status(204).end();

  try {
    await L.ensureSchema();
    // Fetch current state so a retried older event cannot restore a canceled subscription.
    const [{ version }] = await L.q("SELECT nextval('stripe_sync_seq') AS version");
    const subscription = await stripe('subscriptions/' + id, 'GET');
    const owner = String(subscription.metadata?.user_id || '');
    const userId = /^[1-9]\d{0,9}$/.test(owner) && Number(owner) <= 2147483647 ? Number(owner) : null;
    if (subscription.id !== id || !Number.isSafeInteger(subscription.created) || typeof subscription.status !== 'string') {
      throw new Error('Unexpected subscription response');
    }
    const active = ['active', 'trialing'].includes(subscription.status);
    await L.q(`UPDATE users SET
        plan = CASE WHEN $1 THEN 'personal' ELSE 'free' END,
        paid_at = CASE WHEN $1 THEN COALESCE(paid_at, now()) ELSE paid_at END,
        stripe_subscription = $2, stripe_subscription_created = $3, stripe_sync_version = $4
      WHERE email <> $5
        AND (stripe_sync_version IS NULL OR stripe_sync_version < $4)
        AND (
          stripe_subscription = $2
          OR (id = $6 AND (stripe_subscription IS NULL OR
              ($1 AND (stripe_subscription_created IS NULL OR stripe_subscription_created < $3))))
        )`, [active, id, subscription.created, version, L.DEMO_EMAIL, userId]);
    return res.status(204).end();
  } catch (error) {
    console.error('stripe webhook reconciliation failed:', error.status || error.name);
    return res.status(503).end();
  }
};
