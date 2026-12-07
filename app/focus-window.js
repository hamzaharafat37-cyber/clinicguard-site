// Shared by the public example and the user's Today screen.
(function (root) {
  const durations = [5, 15, 30];
  function rank(tasks, minutes, today) {
    const useSamples = !tasks.some(task => !task.sample);
    const candidates = tasks.filter(task => !task.done && task.date && task.date <= today && (useSamples || !task.sample));
    const estimate = task => Math.max(1, Number(task.minutes) || 30);
    const score = task => [
      estimate(task) <= minutes ? 0 : 1,
      task.dueAt || Infinity,
      task.high ? 0 : 1,
      task.date < today ? 0 : 1,
      estimate(task) <= minutes ? -estimate(task) : estimate(task)
    ];
    return candidates.slice().sort((a, b) => {
      const first = score(a), second = score(b);
      for (let i = 0; i < first.length; i++) {
        if (first[i] !== second[i]) return first[i] - second[i];
      }
      return 0;
    }).map(task => ({ task, duration: Math.min(minutes, estimate(task)), fits: estimate(task) <= minutes }));
  }
  const api = { durations, rank };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumioWindow = api;
})(globalThis);
