(() => {
  const MINUTE = 60_000;

  function availableToday(start, minutes) {
    const midnight = new Date(start);
    midnight.setHours(24, 0, 0, 0);
    return Math.max(0, Math.min(minutes, Math.floor((midnight.getTime() - start) / MINUTE)));
  }

  function buildSchedule(tasks, start, minutes, energy) {
    const end = start + availableToday(start, minutes) * MINUTE;
    const nextEvent = tasks
      .filter(task => task.kind === 'event' && task.dueAt >= start)
      .reduce((earliest, task) => Math.min(earliest, task.dueAt), end);
    const eligible = tasks.filter(task => task.kind === 'task')
      .sort((a, b) => (a.dueAt || Infinity) - (b.dueAt || Infinity));
    let cursor = start;
    const entries = [];
    for (const task of eligible) {
      const duration = Math.min(energy === 'low' ? 10 : 45, task.estMinutes || 5) * MINUTE;
      if (cursor + duration > nextEvent) continue;
      entries.push({ id: task.id, title: task.title, at: cursor, duration });
      cursor += duration;
    }
    return entries;
  }

  function localDraft(text, budget, energy) {
    const blockLength = energy === 'low' ? 10 : 20;
    let minutesLeft = budget;
    return text.split(/\n+/).map(line => line.trim()).filter(Boolean).slice(0, 7).flatMap(title => {
      if (minutesLeft < 5) return [];
      const minutes = Math.min(blockLength, minutesLeft);
      minutesLeft -= minutes;
      return [{ title: title.slice(0, 80), minutes }];
    });
  }

  function recommendNext(tasks, now, declared, preferred) {
    const event = tasks.filter(task => task.kind === 'event' && task.dueAt >= now)
      .sort((a, b) => a.dueAt - b.dueAt)[0];
    const limit = event ? Math.floor((event.dueAt - now) / MINUTE) : Infinity;
    const window = Math.min(availableToday(now, declared), limit);
    const task = window < 5 ? null : tasks.filter(item => item.kind === 'task' && item.steps?.some(step => !step.done))
      .sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) ||
        Number(Boolean(b.firstStartAt)) - Number(Boolean(a.firstStartAt)) ||
        (a.estMinutes ?? Infinity) - (b.estMinutes ?? Infinity))[0];
    return { event, window, task, minutes: task ? Math.min(window, preferred) : 0 };
  }

  const planning = { availableToday, buildSchedule, localDraft, recommendNext };
  if (typeof module !== 'undefined') module.exports = planning;
  else window.LumioPlanning = planning;
})();
