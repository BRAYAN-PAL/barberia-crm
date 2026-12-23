import { useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, onClose, children }) {
  const dialogRef = useRef(null);
  const titleRef = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog.showModal();
    titleRef.current.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger !== document.body && trigger.isConnected && !trigger.matches(':disabled')) {
        trigger.focus({ preventScroll: true });
      } else if (!document.querySelector('dialog[open]')) {
        document.querySelector('#contenido-principal')?.focus({ preventScroll: true });
      }
    };
  }, []);

  function keepFocus(event) {
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll(
      'button, input, select, textarea, a[href], summary, [tabindex]',
    )].filter((element) => {
      const closedDetails = element.closest('details:not([open])');
      if (closedDetails && element !== closedDetails.querySelector(':scope > summary')) return false;
      const tabbable = element.tabIndex >= 0 || element.matches('summary:not([tabindex])');
      return tabbable && !element.matches(':disabled') && element.getClientRects().length > 0
        && getComputedStyle(element).visibility === 'visible';
    });
    const first = controls[0] ?? titleRef.current;
    const last = controls.at(-1) ?? first;
    const active = document.activeElement;
    if (!controls.includes(active) || active === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="crm-dialog m-auto max-h-[90svh] max-w-xl overflow-y-auto rounded-xl border border-outline-variant/50 bg-surface-container p-space-lg text-on-surface shadow-2xl"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={keepFocus}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}
    >
      <div className="mb-space-md flex items-center justify-between gap-3">
        <h2 ref={titleRef} id={titleId} tabIndex={-1} className="font-headline-md text-headline-md">{title}</h2>
        <button type="button" onClick={onClose} className="icon-target rounded-lg text-on-surface-variant hover:bg-surface-container-high" aria-label="Cerrar ventana">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
