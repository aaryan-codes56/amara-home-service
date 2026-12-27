import { formatTime, minuteOfDay } from '../lib/format';

/**
 * A provider's working day drawn to scale. All bars share the same 8 am to 8 pm
 * axis, so free time lines up when several are stacked.
 */
const AXIS_START = 8 * 60;
const AXIS_END = 20 * 60;
const place = (start, end) => ({
  left: `${((Math.max(start, AXIS_START) - AXIS_START) / (AXIS_END - AXIS_START)) * 100}%`,
  width: `${((Math.min(end, AXIS_END) - Math.max(start, AXIS_START)) / (AXIS_END - AXIS_START)) * 100}%`,
});

export default function DayBar({ day, selected, durationMin }) {
  const summary = day.closed
    ? 'Day off'
    : `${day.slots.length} start times free${day.busy.length ? `. Booked ${day.busy.map((b) => `${formatTime(b.start)} to ${formatTime(b.end)}`).join(', ')}` : ''}`;

  return (
    <div className="day-bar" role="img" aria-label={summary}>
      {day.closed ? <span className="day-off">Day off</span> : (
        <div className="day-fill" key={day.date}>{/* a new date draws itself in again */}
          <span className="day-open" style={place(day.workStart * 60, day.workEnd * 60)} />
          {day.busy.map((b) => (
            <span key={b.start} className="day-busy" style={place(minuteOfDay(b.start), minuteOfDay(b.end))} />
          ))}
          {selected && (
            <span className="day-picked" style={place(minuteOfDay(selected), minuteOfDay(selected) + durationMin)} />
          )}
        </div>
      )}
    </div>
  );
}

export const DayAxis = () => (
  <div className="day-axis" aria-hidden="true">
    {['8 am', '11 am', '2 pm', '5 pm', '8 pm'].map((label) => <span key={label}>{label}</span>)}
  </div>
);

export const DayKey = () => (
  <p className="day-key"><span className="swatch open" /> Free <span className="swatch busy" /> Booked</p>
);
