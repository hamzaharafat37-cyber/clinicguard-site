const L = require('./_lib');

const validId = value => typeof value === 'string' && /^[a-z0-9-]{1,80}$/i.test(value);
const validText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const validTime = value => value == null || (Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15);

function cleanTasks(tasks) {
  if (!Array.isArray(tasks) || tasks.length > 500) return null;
  const ids = new Set();
  const clean = [];
  for (const task of tasks) {
    if (!task || !validId(task.id) || ids.has(task.id) || !validText(task.title, 80) ||
        !Array.isArray(task.steps) || task.steps.length < 1 || task.steps.length > 150) return null;
    const stepIds = new Set();
    const steps = [];
    for (const step of task.steps) {
      if (!step || !validId(step.id) || stepIds.has(step.id) || !validText(step.text, 700) || typeof step.done !== 'boolean') return null;
      stepIds.add(step.id);
      steps.push({ id: step.id, text: step.text, done: step.done });
    }
    const dates = {};
    for (const key of ['createdAt', 'dueAt', 'scheduledAt', 'firstStartAt', 'lastActiveAt', 'finishedAt', 'droppedAt']) {
      if (!validTime(task[key])) return null;
      dates[key] = task[key] ?? null;
    }
    ids.add(task.id);
    clean.push({
      ...dates, id: task.id, title: task.title, steps,
      source: ['ai', 'quick', 'own'].includes(task.source) ? task.source : 'quick',
      kind: task.kind === 'event' ? 'event' : 'task',
      dayOnly: task.dayOnly === true,
      focusMs: Number.isSafeInteger(task.focusMs) && task.focusMs >= 0 ? task.focusMs : 0,
      distractions: Number.isSafeInteger(task.distractions) && task.distractions >= 0 ? task.distractions : 0,
      firstMinutes: Number.isInteger(task.firstMinutes) && task.firstMinutes > 0 && task.firstMinutes <= 600 ? task.firstMinutes : null,
      scheduledMinutes: Number.isInteger(task.scheduledMinutes) && task.scheduledMinutes > 0 && task.scheduledMinutes <= 600 ? task.scheduledMinutes : null,
      estMinutes: Number.isInteger(task.estMinutes) && task.estMinutes > 0 && task.estMinutes <= 600 ? task.estMinutes : null,
      tip: typeof task.tip === 'string' ? task.tip.slice(0, 300) : '',
      rejected: Array.isArray(task.rejected) ? task.rejected.filter(text => validText(text, 700)).slice(0, 25) : [],
    });
  }
  return clean;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).end();
  }
  if (!L.getSql()) return res.status(503).json({ error: 'Account storage is unavailable.' });
  try {
    await L.ensureSchema();
    const user = await L.currentUser(req);
    if (!user || user.email === L.DEMO_EMAIL) return res.status(403).json({ error: 'Sign in with your own account to use task backups.' });
    if (req.method === 'GET') {
      const [backup] = await L.q('SELECT tasks, revision, updated_at FROM task_backups WHERE user_id = $1', [user.id]);
      return res.status(200).json({ backup: backup || null });
    }

    const body = L.body(req);
    if (!Number.isInteger(body.revision) || body.revision < 0 || body.revision >= 2147483647) {
      return res.status(400).json({ error: 'Refresh the backup before making changes.' });
    }

    let rows;
    if (req.method === 'DELETE') {
      rows = await L.q(`UPDATE task_backups SET tasks = 'null'::jsonb, revision = revision + 1, updated_at = now()
        WHERE user_id = $1 AND revision = $2 RETURNING revision`, [user.id, body.revision]);
    } else {
      const tasks = cleanTasks(body.tasks);
      if (!tasks) return res.status(400).json({ error: 'Some tasks exceed the backup format limits.' });
      const data = JSON.stringify(tasks);
      if (Buffer.byteLength(data) > 750_000) return res.status(413).json({ error: 'This task list is too large to back up.' });
      rows = body.revision === 0
        ? await L.q('INSERT INTO task_backups (user_id, tasks) VALUES ($1, $2::jsonb) ON CONFLICT DO NOTHING RETURNING revision', [user.id, data])
        : await L.q(`UPDATE task_backups SET tasks = $2::jsonb, revision = revision + 1, updated_at = now()
            WHERE user_id = $1 AND revision = $3 RETURNING revision`, [user.id, data, body.revision]);
    }
    return rows.length
      ? res.status(200).json({ revision: rows[0].revision })
      : res.status(409).json({ error: 'Another device updated this backup. Refresh before trying again.' });
  } catch (error) {
    console.error('Task backup failed:', error.code || error.name);
    return res.status(503).json({ error: 'Task backups are temporarily unavailable.' });
  }
};
