import { useEffect, useRef, useState } from 'react';

/**
 * A button that opens a panel. Closes on Escape, on a click elsewhere, when focus
 * leaves it, and after following a link inside. With `hover`, a mouse resting on it opens it too.
 */
export default function Popover({ label, trigger, buttonClass, panelClass = '', hover = false, onClose, children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);
  const leaving = useRef(null);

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

  // Only for a mouse, and only while the menu floats: on phones it is part of the page.
  const canHover = (event) => hover && event.pointerType === 'mouse' && window.matchMedia('(min-width: 52.01rem)').matches;
  const onPointerEnter = (event) => {
    clearTimeout(leaving.current);
    if (canHover(event)) setOpen(true);
  };
  // The short wait forgives a pointer that slips off the edge on its way to the panel.
  const onPointerLeave = (event) => {
    if (canHover(event) && open) leaving.current = setTimeout(close, 180);
  };
  useEffect(() => () => clearTimeout(leaving.current), []);

  const onClick = (event) => {
    if (!open) setOpen(true);
    else if (!canHover(event.nativeEvent)) close(); // a mouse click must not shut what hovering just opened
  };

  return (
    <div className="popover" ref={box} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <button ref={button} type="button" className={buttonClass} aria-expanded={open} aria-label={label} onClick={onClick}>
        {trigger}
      </button>
      {open && (
        <div className={`panel ${panelClass}`} onClick={(e) => e.target.closest('a, [data-close]') && close()}>{children}</div>
      )}
    </div>
  );
}
