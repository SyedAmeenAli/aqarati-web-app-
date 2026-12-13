'use client';

import { forwardRef, useId } from 'react';

/** "Cancel this …?" asked first (as the app's sheet): the danger button confirms, the other keeps it. */
export const ConfirmDialog = forwardRef<HTMLDialogElement, { title: string; body: string; confirm: string; keep: string; onConfirm: () => void }>(function ConfirmDialog(
  { title, body, confirm, keep, onConfirm },
  ref,
) {
  const id = useId();
  const close = () => (ref && typeof ref !== 'function' ? ref.current?.close() : undefined);
  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p>{body}</p>
      <div className="actions">
        <button
          type="button"
          className="button button--danger"
          onClick={() => {
            close();
            onConfirm();
          }}
        >
          {confirm}
        </button>
        <button type="button" className="button button--secondary" onClick={close}>
          {keep}
        </button>
      </div>
    </dialog>
  );
});
