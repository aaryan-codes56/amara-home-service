import { Star } from 'lucide-react';
import { plural } from '../lib/format';

export const Rating = ({ value, count }) =>
  value == null ? <span className="rating soft">No reviews yet</span> : (
    <span className="rating">
      <Star size={14} fill="currentColor" strokeWidth={0} aria-hidden="true" />
      <span className="sr-only">Rated </span>{value.toFixed(1)}
      {count != null && <span className="soft">({plural(count, 'review')})</span>}
    </span>
  );

export function RatingInput({ value, onChange }) {
  return (
    <fieldset className="rating-input">
      <legend>Your rating</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={n <= value ? 'on' : ''}>
          <input type="radio" name="rating" value={n} checked={n === value} onChange={() => onChange(n)} />
          <Star size={28} fill={n <= value ? 'currentColor' : 'none'} strokeWidth={1.5} aria-hidden="true" />
          <span className="sr-only">{plural(n, 'star')}</span>
        </label>
      ))}
    </fieldset>
  );
}
