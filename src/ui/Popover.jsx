import { useEffect, useRef, useState } from 'react';

/**
 * A button that opens a panel. Closes on Escape, on a click elsewhere, when focus
 * leaves it, and after following a link inside. `trigger` may be a function of `open`.
 */
export default function Popover({ label, trigger, buttonClass, panelClass = '', onClose, children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);

  const close = () => {
    setOpen(false);
    onClose?.();
  };
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => !box.current.contains(event.target) && closeRef.current();
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      closeRef.current();
      button.current.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className="popover" ref={box}>
      <button ref={button} type="button" className={buttonClass} aria-expanded={open} aria-label={label} onClick={() => (open ? close() : setOpen(true))}>
        {trigger}
      </button>
      {open && (
        <div className={`panel ${panelClass}`} onClick={(e) => e.target.closest('a, [data-close]') && close()}>{children}</div>
      )}
    </div>
  );
}
