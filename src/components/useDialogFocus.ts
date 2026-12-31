import { useEffect, useRef } from 'react';

/** Keep keyboard focus in modal dialogs; Escape and focus restoration also work without a mouse. */
export function useDialogFocus(open: boolean, dismiss: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(dismiss);
  useEffect(() => { close.current = dismiss; }, [dismiss]);
  useEffect(() => {
    const node = panel.current;
    if (!open || !node) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([hidden]), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')).filter(el => el.getClientRects().length > 0);
    (focusable()[0] ?? node).focus();
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); close.current(); return; }
      if (event.key !== 'Tab') return;
      const els = focusable();
      const first = els[0], last = els.at(-1);
      if (!first) { event.preventDefault(); node?.focus(); return; }
      const pos = els.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey && pos <= 0) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (pos < 0 || pos === els.length - 1)) { event.preventDefault(); first.focus(); }
    }
    node.addEventListener('keydown', key);
    return () => { node.removeEventListener('keydown', key); if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, [open]);
  return panel;
}
