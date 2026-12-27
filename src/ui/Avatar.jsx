import { initials } from '../lib/format';

/** Initials, because the sample providers are not real people with photos. */
export default function Avatar({ name, large = false }) {
  return <span className={`avatar${large ? ' large' : ''}`} aria-hidden="true">{initials(name)}</span>;
}
