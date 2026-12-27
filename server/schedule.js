// All scheduling happens in India Standard Time, which has no daylight saving,
// so a fixed offset is correct all year.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

export const SLOT_MINUTES = 30;
export const MIN_NOTICE_MS = 60 * MINUTE;
export const MAX_DAYS_AHEAD = 30;

/** "2026-01-31" for the calendar day this instant falls on in India. */
export const istDate = (instant) =>
  new Date(new Date(instant).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

/** The instant at which `minutes` past midnight happens on that day in India. */
export const istInstant = (date, minutes = 0) =>
  new Date(Date.parse(`${date}T00:00:00Z`) - IST_OFFSET_MS + minutes * MINUTE);

export const addDays = (date, days) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

export const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();

export const isWorkingDay = (provider, date) =>
  provider.day_off !== weekday(date) && !provider.time_off?.includes(date);

const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

/** Start times on `date` when the provider can do a job of `durationMin`. */
export function openSlots({ provider, date, durationMin, busy, now = new Date() }) {
  if (!isWorkingDay(provider, date)) return [];
  if (date > addDays(istDate(now), MAX_DAYS_AHEAD)) return [];

  const earliest = now.getTime() + MIN_NOTICE_MS;
  const slots = [];
  for (
    let minute = provider.work_start * 60;
    minute + durationMin <= provider.work_end * 60;
    minute += SLOT_MINUTES
  ) {
    const start = istInstant(date, minute);
    const end = new Date(start.getTime() + durationMin * MINUTE);
    if (start.getTime() < earliest) continue;
    if (busy.some((b) => overlaps(start, end, new Date(b.starts_at), new Date(b.ends_at)))) continue;
    slots.push(start);
  }
  return slots;
}

/** Same rules as openSlots, for one requested time. Overlaps are left to the database. */
export function isBookable({ provider, startsAt, durationMin, now = new Date() }) {
  return openSlots({ provider, date: istDate(startsAt), durationMin, busy: [], now }).some(
    (slot) => slot.getTime() === startsAt.getTime(),
  );
}
