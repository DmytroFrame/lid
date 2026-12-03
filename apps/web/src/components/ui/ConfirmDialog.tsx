import { useEffect } from 'react';

/** Bottom-sheet style confirmation (centred on wide screens). Escape or a tap outside cancels. */
export function ConfirmDialog({
  icon,
  title,
  text,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  icon: string;
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog" role="alertdialog" aria-modal aria-labelledby="dialog-title" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-icon">{icon}</div>
        <h2 id="dialog-title">{title}</h2>
        <p>{text}</p>
        <div className="dialog-actions">
          <button className="btn btn-primary btn-block" onClick={onConfirm} autoFocus>
            {confirmLabel}
          </button>
          <button className="btn btn-ghost btn-block" onClick={onCancel}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
