const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
// Commas, semicolons, backslashes and line breaks have special meaning in calendar files.
const escape = (text) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** A calendar file that Google, Apple and Outlook calendars can all open. */
export function calendarFile({ id, serviceName, providerName, address, startsAt, endsAt }) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Amara//Bookings//EN', 'BEGIN:VEVENT',
    `UID:booking-${id}@amara`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(startsAt)}`, `DTEND:${stamp(endsAt)}`,
    `SUMMARY:${escape(`${serviceName} with ${providerName}`)}`,
    ...(address ? [`LOCATION:${escape(address)}`] : []),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

export function downloadCalendar(booking) {
  const url = URL.createObjectURL(new Blob([calendarFile(booking)], { type: 'text/calendar' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `amara-booking-${booking.id}.ics` });
  link.click();
  URL.revokeObjectURL(url);
}
