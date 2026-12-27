import { upcomingDays } from '../lib/format';

export default function DateStrip({ value, onChange, days = 14 }) {
  return (
    <div className="date-strip" role="group" aria-label="Date">
      {upcomingDays(days).map((day) => (
        <button key={day.value} type="button" aria-pressed={day.value === value} onClick={() => onChange(day.value)}>
          {day.label}
        </button>
      ))}
    </div>
  );
}
