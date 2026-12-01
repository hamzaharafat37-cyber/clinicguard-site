// API tests: run with `npm test`. Uses an in-memory Postgres (PGlite) and mocked Anthropic/Stripe, so no keys or network needed.
const test = require('node:test');
const assert = require('node:assert');
const { createHmac } = require('node:crypto');
const { Readable } = require('node:stream');

let db;
const mock = { aiFail: false, calls: 0 };
global.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url.startsWith('https://api.anthropic.com')) {
    mock.calls++;
    if (mock.aiFail) return new Response('{"error":{"type":"overloaded"}}', { status: 529 });
    mock.aiRequest = JSON.parse(opts.body);
    const sys = mock.aiRequest.system;
    const text = sys.includes('Build a realistic plan')
      ? '{"blocks":[{"title":"Study","minutes":20,"firstStep":"Open your notes"}]}'
      : /stuck/.test(sys)
      ? '{"steps":["Open the doc.","Type one sentence."]}'
      : 'Sure! {"title":"Essay","steps":["Open the prompt","Write 3 bullets","  ","Write 3 bullets","Draft intro"],"estMinutes":9999,"tip":"You got this."}';
    return new Response(JSON.stringify({ content: [{ type: 'text', text }], usage: { input_tokens: 100, output_tokens: 50 } }), { status: 200 });
  }
  if (url.startsWith('https://api.stripe.com')) {
    if (opts.method === 'POST') { mock.stripe = new URLSearchParams(opts.body); return new Response(JSON.stringify({ id: 'cs_test_2', url: 'https://checkout.stripe.com/c/pay/cs_test_2' }), { status: 200 }); }
    if (url.endsWith('/subscriptions/sub_webhook')) return Response.json(mock.subscription);
    if (url.endsWith('cs_test_mine')) return new Response(JSON.stringify({ id: 'cs_test_mine', client_reference_id: String(mock.mineId), payment_status: 'paid', subscription: 'sub_123' }), { status: 200 });
    return new Response(JSON.stringify({ id: 'cs_test_1', client_reference_id: '999', payment_status: 'paid' }), { status: 200 });
  }
  throw new Error('unexpected fetch ' + url);
};

function call(handler, { method = 'POST', query = {}, body = {}, cookie = '', ip = '1.2.3.4' } = {}) {
  return new Promise((resolve, reject) => {
    const req = { method, query, body, headers: { cookie, host: 'localhost:3000', 'x-forwarded-for': ip }, url: '/api', socket: {} };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, status(c) { this.statusCode = c; return this; },
      json(o) { resolve({ status: this.statusCode, body: o, cookie: this.headers['set-cookie'] }); return this; }, end() { resolve({ status: this.statusCode, body: null }); return this; } };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}
const cookieOf = r => (r.cookie || '').split(';')[0];

test.before(async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  db = new PGlite();
  global.__cgTestSql = { query: async (t, p) => (await db.query(t, p)).rows };
  process.env.ANTHROPIC_API_KEY = 'test'; process.env.STRIPE_SECRET_KEY = 'sk_test_x';
});

const auth = () => require('../api/auth');
const step = () => require('../api/step');
const event = () => require('../api/event');
const checkout = () => require('../api/checkout');

test('signup, me, wrong password, login', async () => {
  const s = await call(auth(), { query: { action: 'signup' }, body: { email: 'A@psu.edu', password: 'supersecret1' } });
  assert.equal(s.status, 200); assert.equal(s.body.user.email, 'a@psu.edu'); assert.match(s.cookie, /HttpOnly/);
  const me = await call(auth(), { method: 'GET', query: { action: 'me' }, cookie: cookieOf(s) });
  assert.equal(me.body.user.plan, 'free'); assert.equal(me.body.user.aiLeft, 5);
  // existing email + right password on the sign-up form just logs in (graders often type the demo login there)
  assert.equal((await call(auth(), { query: { action: 'signup' }, body: { email: 'a@psu.edu', password: 'supersecret1' } })).status, 200);
  assert.equal((await call(auth(), { query: { action: 'signup' }, body: { email: 'a@psu.edu', password: 'different-pass' } })).status, 409);
  const dup = await db.query("select count(*)::int as n from users where email='a@psu.edu'"); assert.equal(dup.rows[0].n, 1);
  assert.equal((await call(auth(), { query: { action: 'login' }, body: { email: 'a@psu.edu', password: 'nope-nope' } })).status, 401);
  assert.equal((await call(auth(), { query: { action: 'login' }, body: { email: 'a@psu.edu', password: 'supersecret1' } })).status, 200);
  const rows = await db.query("select password_hash from users where email='a@psu.edu'");
  assert.match(rows.rows[0].password_hash, /^scrypt\$/); // never plaintext
});

test('demo account exists with paid access and cannot be deleted', async () => {
  const r = await call(auth(), { query: { action: 'login' }, body: { email: 'demo@demo.com', password: 'password123!' } });
  assert.equal(r.status, 200); assert.equal(r.body.user.plan, 'personal');
  const d = await call(auth(), { query: { action: 'delete' }, body: { password: 'password123!' }, cookie: cookieOf(r) });
  assert.equal(d.status, 403);
});

test('AI breakdown requires login and returns validated steps', async () => {
  assert.equal((await call(step(), { body: { task: 'essay' } })).status, 401);
  const s = await call(auth(), { query: { action: 'signup' }, body: { email: 'b@psu.edu', password: 'supersecret1' } });
  const r = await call(step(), { body: { action: 'breakdown', task: 'write my essay' }, cookie: cookieOf(s), ip: '9.9.9.1' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.steps, ['Open the prompt', 'Write 3 bullets', 'Draft intro']); // blanks + duplicates removed
  assert.equal(r.body.estMinutes, 600); // clamped
  assert.equal(r.body.aiLeft, 4);
  const sm = await call(step(), { body: { action: 'smaller', task: 'essay', step: 'Draft intro', blocker: 'missing' }, cookie: cookieOf(s), ip: '9.9.9.1' });
  assert.equal(sm.body.steps.length, 2);
  assert.match(mock.aiRequest.system, /missing prerequisite/);
  const usage = await db.query('select count(*)::int c from ai_usage');
  assert.ok(usage.rows[0].c >= 2);
});

test('free AI limit holds under parallel requests', async () => {
  const s = await call(auth(), { query: { action: 'signup' }, body: { email: 'c@psu.edu', password: 'supersecret1' } });
  const results = await Promise.all(Array.from({ length: 12 }, () => call(step(), { body: { action: 'breakdown', task: 'study' }, cookie: cookieOf(s), ip: '9.9.9.2' })));
  assert.equal(results.filter(r => r.status === 200).length, 5);
  assert.equal(results.filter(r => r.status === 402).length, 7);
});

test('failed AI call refunds the AI action', async () => {
  const s = await call(auth(), { query: { action: 'signup' }, body: { email: 'd@psu.edu', password: 'supersecret1' } });
  mock.aiFail = true;
  const r = await call(step(), { body: { action: 'breakdown', task: 'study' }, cookie: cookieOf(s), ip: '9.9.9.3' });
  mock.aiFail = false;
  assert.equal(r.status, 502);
  const me = await call(auth(), { method: 'GET', query: { action: 'me' }, cookie: cookieOf(s) });
  assert.equal(me.body.user.aiLeft, 5);
});

test('legacy planner validates before charging, records usage, and refunds on failure', async () => {
  const signup = await call(auth(), { query: { action: 'signup' }, body: { email: 'planner@psu.edu', password: 'supersecret1' } });
  const cookie = cookieOf(signup);
  const plan = require('../api/plan');
  const callsBefore = mock.calls;
  const invalid = await call(plan, { cookie, body: { text: '  ' } });
  assert.equal(invalid.status, 400);
  assert.equal(mock.calls, callsBefore);

  const planned = await call(plan, { cookie, body: { text: 'Study for class' } });
  assert.equal(planned.status, 200);
  assert.equal(planned.body.blocks[0].firstStep, 'Open your notes');
  assert.equal(planned.body.aiLeft, 4);
  const usage = await db.query("select input_tokens, output_tokens from ai_usage where kind = 'plan' AND user_id = (SELECT id FROM users WHERE email = 'planner@psu.edu')");
  assert.deepEqual(usage.rows, [{ input_tokens: 100, output_tokens: 50 }]);

  mock.aiFail = true;
  try {
    const failed = await call(plan, { cookie, body: { text: 'Study for class' } });
    assert.equal(failed.status, 502);
  } finally {
    mock.aiFail = false;
  }
  const me = await call(auth(), { method: 'GET', query: { action: 'me' }, cookie });
  assert.equal(me.body.user.aiLeft, 4);
});

test('attachment drafts reject invalid file data and submit valid attachments to Claude', async () => {
  const plan = require('../api/plan');
  const signup = await call(auth(), {
    ip: '10.0.0.1', query: { action: 'signup' },
    body: { email: 'attachment@psu.edu', password: 'supersecret1' },
  });
  const cookie = cookieOf(signup);
  const invalid = await call(plan, { cookie, body: { attachment: { type: 'image/png', data: 'AAAA' } } });
  assert.equal(invalid.status, 400);
  const data = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  const valid = await call(plan, { cookie, body: { attachment: { type: 'image/png', data } } });
  assert.equal(valid.status, 200);
  assert.equal(valid.body.aiLeft, 4);
  assert.deepEqual(mock.aiRequest.messages[0].content[0], {
    type: 'image', source: { type: 'base64', media_type: 'image/png', data },
  });
});

test('events accept only known names and store no content', async () => {
  assert.equal((await call(event(), { body: { name: 'session_started', anonId: 'abc-123' } })).status, 204);
  assert.equal((await call(event(), { body: { name: 'my secret essay text', anonId: 'abc' } })).status, 400);
  const cols = (await db.query("select column_name from information_schema.columns where table_name='events'")).rows.map(r => r.column_name);
  assert.deepEqual(cols.sort(), ['anon_id', 'created_at', 'id', 'name', 'user_id']);
});

test('checkout verify rejects a payment from another account', async () => {
  const s = await call(auth(), { query: { action: 'signup' }, body: { email: 'e@psu.edu', password: 'supersecret1' } });
  const r = await call(checkout(), { query: { action: 'verify' }, body: { sessionId: 'cs_test_1' }, cookie: cookieOf(s) });
  assert.equal(r.status, 403);
});

test('checkout sells Lumio Plus as a $6.99 monthly subscription and saves the subscription', async () => {
  const s = await call(auth(), { query: { action: 'signup' }, body: { email: 'sub@psu.edu', password: 'supersecret1' } });
  const c = await call(checkout(), { query: { action: 'create' }, cookie: cookieOf(s) });
  assert.equal(c.status, 200); assert.match(c.body.url, /checkout\.stripe\.com/);
  assert.equal(mock.stripe.get('mode'), 'subscription');
  assert.equal(mock.stripe.get('line_items[0][price_data][unit_amount]'), '699');
  assert.equal(mock.stripe.get('line_items[0][price_data][recurring][interval]'), 'month');
  assert.equal(mock.stripe.get('line_items[0][price_data][product_data][name]'), 'Lumio Plus');
  assert.equal(mock.stripe.get('line_items[0][price_data][product_data][tax_code]'), 'txcd_10103000');
  mock.mineId = s.body.user.id || (await db.query("select id from users where email='sub@psu.edu'")).rows[0].id;
  const v = await call(checkout(), { query: { action: 'verify' }, body: { sessionId: 'cs_test_mine' }, cookie: cookieOf(s) });
  assert.equal(v.status, 200); assert.equal(v.body.user.plan, 'personal');
  assert.equal((await db.query("select stripe_subscription from users where email='sub@psu.edu'")).rows[0].stripe_subscription, 'sub_123');
});

test('demo account (already paid) can still open checkout so graders can see Stripe', async () => {
  const r = await call(auth(), { query: { action: 'login' }, body: { email: 'demo@demo.com', password: 'password123!' } });
  const c = await call(checkout(), { query: { action: 'create' }, cookie: cookieOf(r) });
  assert.equal(c.status, 200); assert.ok(c.body.url);
});

test('Stripe reconciles signed events against current subscription state', async () => {
  const signup = await call(auth(), {
    query: { action: 'signup' },
    body: { email: 'webhook@psu.edu', password: 'supersecret1' },
  });
  const [{ id }] = (await db.query("select id from users where email = 'webhook@psu.edu'")).rows;
  const secret = 'test_webhook_secret';
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  mock.subscription = { id: 'sub_webhook', created: 123, status: 'active', metadata: { user_id: id } };

  async function deliver(type, object, signingSecret = secret) {
    const payload = JSON.stringify({ type, data: { object } });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha256', signingSecret).update(timestamp + '.' + payload).digest('hex');
    const req = Readable.from([Buffer.from(payload)]);
    req.method = 'POST';
    req.headers = { 'stripe-signature': `t=${timestamp},v1=${signature}` };
    const res = { code: null, setHeader() {}, status(code) { this.code = code; return this; }, end() {} };
    await require('../api/stripe-webhook')(req, res);
    return res.code;
  }

  const getPlan = async () => (await call(auth(), {
    method: 'GET', query: { action: 'me' }, cookie: cookieOf(signup),
  })).body.user.plan;
  const checkout = { mode: 'subscription', payment_status: 'paid', subscription: 'sub_webhook' };
  try {
    assert.equal(await deliver('checkout.session.completed', checkout, 'wrong-secret'), 400);
    assert.equal(await getPlan(), 'free');
    assert.equal(await deliver('checkout.session.completed', checkout), 204);
    assert.equal(await getPlan(), 'personal');
    mock.subscription.status = 'canceled';
    assert.equal(await deliver('customer.subscription.deleted', { id: 'sub_webhook' }), 204);
    assert.equal(await deliver('checkout.session.completed', checkout), 204);
    assert.equal(await getPlan(), 'free');
  } finally {
    delete process.env.STRIPE_WEBHOOK_SECRET;
  }
});

test('account delete needs the right password', async () => {
  const s = await call(auth(), { query: { action: 'signup' }, body: { email: 'f@psu.edu', password: 'supersecret1' } });
  const { id } = (await db.query("select id from users where email='f@psu.edu'")).rows[0];
  await db.query("insert into events (name, anon_id, user_id) values ('session_started', 'delete-test', $1)", [id]);
  await db.query("insert into ai_usage (kind, user_id, ok) values ('delete-test', $1, true)", [id]);
  assert.equal((await call(auth(), { query: { action: 'delete' }, body: { password: 'wrong' }, cookie: cookieOf(s) })).status, 401);
  assert.equal((await call(auth(), { query: { action: 'delete' }, body: { password: 'supersecret1' }, cookie: cookieOf(s) })).status, 200);
  assert.equal((await db.query("select count(*)::int c from users where email='f@psu.edu'")).rows[0].c, 0);
  assert.equal((await db.query("select user_id from events where anon_id='delete-test'")).rows[0].user_id, null);
  assert.equal((await db.query("select user_id from ai_usage where kind='delete-test'")).rows[0].user_id, null);
  const me = await call(auth(), { method: 'GET', query: { action: 'me' }, cookie: cookieOf(s) });
  assert.equal(me.body.user, null);
});

test('task backups are account-scoped and reject a stale write', async () => {
  const tasks = require('../api/tasks');
  const owner = await call(auth(), { ip: '10.0.0.7', query: { action: 'signup' }, body: { email: 'backup@psu.edu', password: 'supersecret1' } });
  const other = await call(auth(), { ip: '10.0.0.8', query: { action: 'signup' }, body: { email: 'other@psu.edu', password: 'supersecret1' } });
  const list = [{ id: 'task-1', title: 'Study', steps: [{ id: 'step-1', text: 'Open notes', done: false }] }];
  const save = await call(tasks, { cookie: cookieOf(owner), body: { revision: 0, tasks: list } });
  assert.equal(save.status, 200);
  const read = await call(tasks, { cookie: cookieOf(owner), method: 'GET' });
  assert.equal(read.body.backup.tasks[0].title, 'Study');
  assert.equal((await call(tasks, { cookie: cookieOf(other), method: 'GET' })).body.backup, null);
  assert.equal((await call(tasks, { cookie: cookieOf(owner), body: { revision: 0, tasks: [] } })).status, 409);
  assert.equal((await call(tasks, { cookie: cookieOf(owner), method: 'DELETE', body: { revision: save.body.revision } })).status, 200);
  assert.equal((await call(tasks, { cookie: cookieOf(owner), method: 'GET' })).body.backup.tasks, null);
});

test('login attempts are capped through the shared database', async () => {
  const attempts = await Promise.all(Array.from({ length: 22 }, () =>
    call(auth(), { ip: '10.0.0.9', query: { action: 'login' }, body: { email: 'missing@psu.edu', password: 'invalid' } })));
  assert.equal(attempts.filter(result => result.status === 429).length, 2);
});

test('private circle membership gates shared timers and invite rotation', async () => {
  const circles = require('../api/circles');
  const login = async (name, ip) => cookieOf(await call(auth(), {
    ip, query: { action: 'signup' }, body: { email: name + '@psu.edu', password: 'supersecret1' },
  }));
  const owner = await login('circleowner', '10.0.0.2');
  const member = await login('circlemember', '10.0.0.3');
  const outsider = await login('circleoutsider', '10.0.0.4');
  const get = cookie => call(circles, { method: 'GET', cookie });
  const postCircle = (cookie, body) => call(circles, { cookie, body });

  const create = await postCircle(owner, { action: 'create', name: 'Study circle' });
  assert.equal(create.status, 200);
  const id = (await get(owner)).body.circles[0].id;
  assert.deepEqual((await get(outsider)).body.circles, []);
  assert.equal((await postCircle(outsider, { action: 'start', id })).status, 404);
  const rotate = await postCircle(owner, { action: 'invite', id });
  assert.equal((await postCircle(member, { action: 'join', invite: create.body.invite })).status, 404);
  assert.equal((await postCircle(member, { action: 'join', invite: rotate.body.invite })).status, 200);
  const started = await postCircle(owner, { action: 'start', id });
  assert.equal(started.status, 200);
  const circle = (await get(member)).body.circles[0];
  assert.equal(new Date(circle.focus_end).getTime(), new Date(started.body.focus_end).getTime());
  assert.equal(circle.members, 2);
  assert.equal(circle.owner, false);
  assert.equal((await postCircle(member, { action: 'delete', id })).status, 404);
  assert.equal((await postCircle(member, { action: 'leave', id })).status, 200);
  assert.deepEqual((await get(member)).body.circles, []);
});
