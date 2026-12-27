const zone = 'Asia/Kolkata';
const formatter = (options) => new Intl.DateTimeFormat('en-IN', { timeZone: zone, ...options });

const time = formatter({ hour: 'numeric', minute: '2-digit', hour12: true });
const dayLong = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
const dayShort = formatter({ weekday: 'short', day: 'numeric', month: 'short' });
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export const formatTime = (iso) => time.format(new Date(iso));
export const formatDay = (iso) => dayLong.format(new Date(iso));
export const formatPrice = (amount) => rupees.format(amount);
export const formatDuration = (minutes) =>
  minutes < 60 ? `${minutes} min` : `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Minutes past midnight in India for an instant. */
export const minuteOfDay = (iso) => {
  const shifted = new Date(new Date(iso).getTime() + 5.5 * 3600_000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
};

/** The next `count` days in India, starting today. */
export function upcomingDays(count) {
  const now = Date.now() + 5.5 * 3600_000;
  return Array.from({ length: count }, (_, i) => {
    const value = new Date(now + i * 86_400_000).toISOString().slice(0, 10);
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayShort.format(new Date(`${value}T06:00:00Z`));
    const phrase = i < 2 ? label.toLowerCase() : `on ${label}`;
    return { value, label, phrase };
  });
}
export const isDate = (value) => upcomingDays(31).some((d) => d.value === value);

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const formatHour = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
export const formatDate = (date) => dayShort.format(new Date(`${date}T06:00:00Z`));

const moment = formatter({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
export const formatMoment = (iso) => moment.format(new Date(iso));

/** "2026-01" as "Jan" or "January 2026". */
export const formatMonth = (month, style) =>
  formatter(style === 'short' ? { month: 'short' } : { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T06:00:00Z`));

export function formatAgo(iso) {
  const minutes = Math.round((Date.now() - new Date(iso)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${plural(Math.round(minutes / 60), 'hour')} ago`;
  return formatMoment(iso);
}

export function initials(name) {
  const words = name.split(/\s+/).filter((w) => /^\w/.test(w));
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase();
}
