export const attendanceTimeZone = 'Asia/Kolkata';

export function todayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: attendanceTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function formatTimeInKolkata(timestamp, options = {}) {
  if (timestamp === null || timestamp === undefined || !Number.isFinite(Number(timestamp))) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: attendanceTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  }).format(new Date(Number(timestamp)));
}

export function formatDateKeyInKolkata(dateKey, options = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: attendanceTimeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options,
  }).format(new Date(`${dateKey}T00:00:00+05:30`));
}

export function formatDuration(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder].map((value) => String(value).padStart(2, '0')).join(':');
}

export function sessionWorkMilliseconds(session, now = Date.now()) {
  if (!session) return 0;
  const isToday = session.date === todayKey(new Date(now));
  const activeMilliseconds = isToday && session.status === 'working' && Number.isFinite(session.activeWorkStartedAt)
    ? Math.max(0, now - session.activeWorkStartedAt)
    : 0;
  return session.workMs + activeMilliseconds;
}

export function sessionBreakMilliseconds(session, now = Date.now()) {
  if (!session) return 0;
  const isToday = session.date === todayKey(new Date(now));
  return session.breaks.reduce((total, item) => {
    const end = item.endAt ?? (isToday && session.status === 'break' ? now : item.startAt);
    return total + Math.max(0, end - item.startAt);
  }, 0);
}

export function addHoursToTime(time, hours) {
  const [hour, minute] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hour, minute + Math.round(hours * 60), 0, 0);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
