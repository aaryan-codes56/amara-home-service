/** Initials, because the sample providers are not real people with photos. */
export default function Avatar({ name, large = false }) {
  const words = name.split(/\s+/).filter((w) => /^\w/.test(w));
  const initials = (words[0]?.[0] ?? '') + (words.length > 1 ? words.at(-1)[0] : '');
  return <span className={`avatar${large ? ' large' : ''}`} aria-hidden="true">{initials.toUpperCase()}</span>;
}
