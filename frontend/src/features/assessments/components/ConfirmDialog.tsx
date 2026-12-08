import { useEffect, useId, useRef } from 'react';
import { Button } from '../../../components/ui/Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Stay here',
  confirmVariant = 'danger',
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) {
          dialog.showModal();
        }
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (typeof dialog.close === 'function') {
      if (dialog.open) {
        dialog.close();
      }
    } else {
      dialog.removeAttribute('open');
    }
  }, [open]);

  if (!open) {
    return (
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="hidden"
      />
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!confirmDisabled) {
          onCancel();
        }
      }}
      onClick={(event) => {
        if (!confirmDisabled && event.target === dialogRef.current) {
          onCancel();
        }
      }}
      className="m-auto w-[min(92vw,28rem)] rounded-[var(--radius-panel)] border border-line-strong bg-surface p-6 text-ink-primary shadow-[var(--shadow-panel)] backdrop:bg-canvas/80 backdrop:backdrop-blur-xs"
    >
      <h2 id={titleId} className="text-lg font-semibold text-ink-primary">
        {title}
      </h2>
      <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-ink-secondary">
        {description}
      </p>

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" autoFocus disabled={confirmDisabled} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={confirmVariant} disabled={confirmDisabled} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
