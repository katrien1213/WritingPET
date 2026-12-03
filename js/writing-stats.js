// Per-day writing log across all projects: minutes with an editor focused, and
// net words added. Kept in its own key, so every V1/V2 key stays untouched.
const writingStats = (() => {
  const LOG_KEY = 'writingpet_daily_log'; // { "YYYY-MM-DD": { minutes, words } }
  const baselines = new Map(); // planId → word count last seen

  function dayKey(date = new Date()) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function readLog() {
    try {
      const log = JSON.parse(localStorage.getItem(LOG_KEY));
      return log && typeof log === 'object' ? log : {};
    } catch (error) {
      return {};
    }
  }

  function add(field, amount) {
    if (!amount) return;
    const log = readLog();
    const day = log[dayKey()] || { minutes: 0, words: 0 };
    day[field] = (day[field] || 0) + amount;
    log[dayKey()] = day;
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(log));
    } catch (error) {
      // Storage full: the log is a convenience, never block writing for it.
    }
  }

  // Monday of the week that contains `date`.
  function weekStart(date = new Date()) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
  }

  return {
    addMinutes(minutes) {
      add('minutes', minutes);
    },

    // Remembers a project's word count without logging it, so opening or
    // duplicating a project never counts its existing text as written today.
    track(plan) {
      if (plan && !baselines.has(String(plan.id))) baselines.set(String(plan.id), countWords(plan.content));
    },

    recordWords(planId, words) {
      const id = String(planId);
      const before = baselines.has(id) ? baselines.get(id) : words;
      baselines.set(id, words);
      add('words', words - before);
    },

    // Seven days, Monday first: { date, key, minutes, words }.
    week(date = new Date()) {
      const log = readLog();
      const start = weekStart(date);
      return Array.from({ length: 7 }, (_, index) => {
        const day = new Date(start);
        day.setDate(start.getDate() + index);
        const key = dayKey(day);
        return { date: day, key, minutes: log[key]?.minutes || 0, words: log[key]?.words || 0 };
      });
    },

    todayKey: () => dayKey(),
  };
})();
