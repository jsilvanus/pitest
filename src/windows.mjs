/**
 * Helsinki-timezone quiet-window checking.
 *
 * Quiet windows are when the venue is in use (Sunday services, Saturday evening,
 * Monday evening, weekday lunchtime). T2+ cannot run during these windows.
 * T1 cannot run during these windows unless manifest.policy.readOnlyDuringService is true.
 * T4 (heavy/batch) also cannot run during these windows.
 */

const TZ = 'Europe/Helsinki';

/** { day 0=Sun…6=Sat, start HH:MM, end HH:MM, label } in Helsinki local time */
export const QUIET_WINDOWS = [
  { day: 0, start: '09:00', end: '12:00', label: 'Sunday morning service' },
  { day: 0, start: '17:00', end: '20:00', label: 'Sunday evening service' },
  { day: 6, start: '17:00', end: '20:00', label: 'Saturday evening service' },
  { day: 1, start: '18:00', end: '20:00', label: 'Monday evening' },
  { day: 1, start: '11:45', end: '12:30', label: 'Monday lunchtime' },
  { day: 2, start: '11:45', end: '12:30', label: 'Tuesday lunchtime' },
  { day: 3, start: '11:45', end: '12:30', label: 'Wednesday lunchtime' },
  { day: 4, start: '11:45', end: '12:30', label: 'Thursday lunchtime' },
  { day: 5, start: '11:45', end: '12:30', label: 'Friday lunchtime' },
];

function toHelsinki(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    day: days[p.weekday],
    hhmm: `${p.hour.padStart(2, '0')}:${p.minute.padStart(2, '0')}`,
  };
}

function toMins(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Returns the matching quiet window, or null. */
export function currentQuietWindow(now = new Date()) {
  const { day, hhmm } = toHelsinki(now);
  const mins = toMins(hhmm);
  return QUIET_WINDOWS.find((w) => w.day === day && mins >= toMins(w.start) && mins < toMins(w.end)) ?? null;
}

export function isQuietWindow(now = new Date()) {
  return currentQuietWindow(now) !== null;
}

/** Human-readable description of the next quiet window. */
export function nextQuietWindowDesc(now = new Date()) {
  const { day, hhmm } = toHelsinki(now);
  const mins = toMins(hhmm);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (const w of QUIET_WINDOWS) {
    if (w.day > day || (w.day === day && toMins(w.start) > mins)) {
      const ahead = (w.day - day + 7) % 7;
      return `${ahead === 0 ? 'today' : `+${ahead}d`} ${w.start} Helsinki (${dayNames[w.day]} ${w.label})`;
    }
  }
  return 'next week';
}

export { TZ };
