import {
  useEffect,
  useId,
  useRef,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { X } from 'lucide-react';

export interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  variant?: 'center' | 'sheet';
  preventOutsideClose?: boolean;
  children: ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  title,
  variant = 'center',
  preventOutsideClose = false,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pointerDownOutsideRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const isEventOutsideDialog = (e: MouseEvent<HTMLDialogElement>): boolean => {
    const dialog = dialogRef.current;
    if (!dialog || e.target !== dialog) return false;
    if (e.clientX === 0 && e.clientY === 0) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const handleMouseDown = (e: MouseEvent<HTMLDialogElement>) => {
    pointerDownOutsideRef.current = isEventOutsideDialog(e);
  };

  const handleClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (
      !preventOutsideClose &&
      pointerDownOutsideRef.current &&
      isEventOutsideDialog(e)
    ) {
      onClose();
    }
    pointerDownOutsideRef.current = false;
  };

  const handleCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    if (!preventOutsideClose) {
      onClose();
    }
  };

  const positionClass =
    variant === 'sheet'
      ? 'm-0 mt-auto sm:m-auto w-full max-w-full sm:w-[calc(100%-2rem)] sm:max-w-lg rounded-t-2xl sm:rounded-2xl pb-safe'
      : 'm-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onCancel={handleCancel}
      className={`${positionClass} max-h-[90dvh] overflow-y-auto border border-[var(--border-strong)] bg-theme-card p-0 text-theme-primary shadow-glass backdrop-blur-xl`}
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h1
            id={titleId}
            className="text-lg sm:text-xl font-bold tracking-tight text-theme-primary"
          >
            {title}
          </h1>
          <button
            type="button"
            onClick={onClose}
            disabled={preventOutsideClose}
            aria-label="Sluiten"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-theme-surface text-theme-secondary transition hover:border-[var(--border-strong)] hover:text-theme-primary disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">{children}</div>
      </div>
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'default';
  busy?: boolean;
}

const CONFIRM_TONE_CLASSES: Record<
  NonNullable<ConfirmDialogProps['tone']>,
  string
> = {
  danger: 'bg-festive-holly text-white hover:brightness-110',
  warning: 'bg-festive-amber text-festive-canvas hover:brightness-105',
  default: 'bg-festive-gold text-festive-canvas hover:brightness-105',
};

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Annuleren',
  tone = 'default',
  busy = false,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => {
        cancelRef.current?.focus();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [open]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={title}
      variant="center"
      preventOutsideClose={busy}
    >
      <p className="text-sm leading-relaxed text-festive-secondary">
        {description}
      </p>
      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button
          ref={cancelRef}
          type="button"
          autoFocus
          disabled={busy}
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border-strong)] bg-festive-evergreen px-4 py-2.5 text-sm font-semibold text-festive-champagne transition hover:bg-festive-pine disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2.5 text-sm font-bold shadow transition active:scale-[0.98] disabled:opacity-50 ${CONFIRM_TONE_CLASSES[tone]}`}
        >
          {busy ? 'Bezig...' : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
