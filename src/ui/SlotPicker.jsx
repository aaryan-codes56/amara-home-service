import { formatTime } from '../lib/format';
import { useApi } from '../lib/useApi';
import DateStrip from './DateStrip';
import DayBar, { DayAxis, DayKey } from './DayBar';
import { Problem } from './Feedback';

/** Pick a day, see it drawn, then pick a free start time. */
export default function SlotPicker({ providerId, service, durationMin, date, slot, onDate, onSlot, version = 0 }) {
  const { data: day, error, loading, reload } = useApi(
    `/providers/${providerId}/availability?service=${service}&date=${date}&v=${version}`,
  );

  return (
    <div className="slot-picker" aria-busy={loading}>
      <DateStrip value={date} onChange={onDate} />
      {error && <Problem error={error} onRetry={reload} />}
      {day && (
        <>
          <DayBar day={day} selected={slot} durationMin={durationMin} />
          <DayAxis />
          <DayKey />
          {day.slots.length === 0 ? (
            <p>{day.closed ? 'This provider is off that day.' : 'Nothing free that day.'} Pick another date.</p>
          ) : (
            <div className="slots" role="group" aria-label="Start time">
              {day.slots.map((s) => (
                <button key={s} type="button" aria-pressed={s === slot} onClick={() => onSlot(s)}>{formatTime(s)}</button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
