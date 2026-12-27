import { useEffect, useRef } from 'react';

/** Counts up to a number when it first appears. Screen readers and the first paint get the final value. */
export default function CountUp({ value, format = String }) {
  const ref = useRef(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const node = ref.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const done = Math.min(Math.max(now - start, 0) / 700, 1);
      node.textContent = format(Math.round(value * (1 - (1 - done) ** 3)));
      if (done < 1) frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      node.textContent = format(value);
    };
  }, [value, format]);
  return <><span className="sr-only">{format(value)}</span><span ref={ref} aria-hidden="true">{format(value)}</span></>;
}
