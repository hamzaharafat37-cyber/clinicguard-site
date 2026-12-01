const { randomBytes } = require('node:crypto');
const L = require('./_lib');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).end();
  if (!L.getSql()) return res.status(503).json({ error: 'Circles are unavailable.' });
  try {
    await L.ensureSchema();
    const user = await L.currentUser(req);
    if (!user || user.email === L.DEMO_EMAIL) return res.status(403).json({ error: 'Log in with your own account to use circles.' });

    if (req.method === 'GET') {
      const circles = await L.q(`SELECT c.id, c.name, c.focus_end, (c.owner_id = $1) AS owner,
          (SELECT count(*)::int FROM circle_members WHERE circle_id = c.id) + 1 AS members
        FROM focus_circles c WHERE c.owner_id = $1 OR EXISTS (
          SELECT 1 FROM circle_members m WHERE m.circle_id = c.id AND m.user_id = $1
        ) ORDER BY c.created_at DESC LIMIT 30`, [user.id]);
      return res.status(200).json({ circles });
    }

    if (L.limited('circles:' + user.id, 30, 10 * 60_000)) return res.status(429).json({ error: 'Wait a few minutes before trying again.' });
    const body = L.body(req);
    if (body.action === 'join') {
      const invite = typeof body.invite === 'string' ? body.invite.trim() : '';
      if (!/^[a-zA-Z0-9_-]{32}$/.test(invite)) return res.status(400).json({ error: 'Enter a valid invite code.' });
      const [circle] = await L.q(`SELECT id, owner_id FROM focus_circles WHERE invite_hash = $1 AND invite_expires > now()`, [L.sha(invite)]);
      if (!circle) return res.status(404).json({ error: 'This invitation has expired or is unavailable.' });
      if (circle.owner_id === user.id) return res.status(200).json({ ok: true });
      const joined = await L.q(`INSERT INTO circle_members (circle_id, user_id)
        SELECT id, $3 FROM focus_circles WHERE id = $1 AND invite_hash = $2 AND invite_expires > now()
        ON CONFLICT (circle_id, user_id) DO UPDATE SET user_id = EXCLUDED.user_id
        RETURNING circle_id`, [circle.id, L.sha(invite), user.id]);
      return joined.length ? res.status(200).json({ ok: true })
        : res.status(404).json({ error: 'This invitation has expired or is unavailable.' });
    }

    if (body.action === 'create' || body.action === 'invite') {
      const invite = randomBytes(24).toString('base64url');
      const hash = L.sha(invite);
      if (body.action === 'create') {
        const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
        if (name.length < 2 || name.length > 40) return res.status(400).json({ error: 'Use a circle name between 2 and 40 characters.' });
        const [circle] = await L.q(`INSERT INTO focus_circles (id, owner_id, name, invite_hash, invite_expires)
          SELECT $1, $2, $3, $4, now() + interval '7 days'
          WHERE (SELECT count(*) FROM focus_circles WHERE owner_id = $2) < 10 RETURNING id`,
        [randomBytes(12).toString('hex'), user.id, name, hash]);
        if (!circle) return res.status(409).json({ error: 'You have reached the limit of 10 circles.' });
      } else {
        const [circle] = await L.q(`UPDATE focus_circles SET invite_hash = $1, invite_expires = now() + interval '7 days'
          WHERE id = $2 AND owner_id = $3 RETURNING id`, [hash, body.id, user.id]);
        if (!circle) return res.status(404).json({ error: 'Circle unavailable.' });
      }
      return res.status(200).json({ invite });
    }

    if (body.action === 'start') {
      const [circle] = await L.q(`UPDATE focus_circles SET focus_end = CASE
        WHEN focus_end > now() THEN focus_end ELSE now() + interval '5 minutes' END
        WHERE id = $1 AND owner_id = $2 RETURNING focus_end`, [body.id, user.id]);
      return circle ? res.status(200).json(circle) : res.status(404).json({ error: 'Circle unavailable.' });
    }

    if (body.action === 'leave') {
      const [circle] = await L.q('DELETE FROM circle_members WHERE circle_id = $1 AND user_id = $2 RETURNING circle_id', [body.id, user.id]);
      return circle ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'Circle unavailable.' });
    }

    if (body.action === 'delete') {
      const [circle] = await L.q('DELETE FROM focus_circles WHERE id = $1 AND owner_id = $2 RETURNING id', [body.id, user.id]);
      return circle ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'Circle unavailable.' });
    }

    return res.status(400).json({ error: 'Choose a valid circle action.' });
  } catch (error) {
    console.error('Circle request failed:', error.code || error.name);
    return res.status(503).json({ error: 'Circles are temporarily unavailable.' });
  }
};
