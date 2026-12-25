type ConfirmDeleteProps = {
  title: string;
  message: string;
  /** True while the delete request runs; both buttons wait for it. */
  isDeleting?: boolean;
  /** Why the last delete failed. The overlay stays open to try again. */
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

// Asks before deleting a category or product. It opens on top of the edit
// overlay, and clicking outside it cancels unless a delete is running.
const ConfirmDelete = ({
  title,
  message,
  isDeleting = false,
  error = null,
  onCancel,
  onConfirm,
}: ConfirmDeleteProps) => (
  <div
    className="fixed inset-0 z-60 flex items-center justify-center bg-black/40 p-4"
    onClick={(event) => {
      event.stopPropagation();
      if (!isDeleting) onCancel();
    }}
  >
    <div
      aria-labelledby="confirm-delete-title"
      aria-describedby="confirm-delete-message"
      aria-modal="true"
      aria-busy={isDeleting}
      role="alertdialog"
      className="bg-containerbg rounded-3xl w-140 max-w-full"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="px-10 py-6 border-b border-stroke">
        <h2 id="confirm-delete-title" className="font-medium text-[32px]">
          {title}
        </h2>
      </div>

      <p
        id="confirm-delete-message"
        className="px-10 py-8 text-[16px] text-textsecondary"
      >
        {message}
      </p>

      {error && (
        <p
          role="alert"
          className="mx-10 mb-6 rounded-xl bg-secwarning px-4 py-3 text-sm text-warning"
        >
          {error}
        </p>
      )}

      <div className="flex justify-end gap-4 px-10 pb-10">
        <button
          type="button"
          autoFocus
          disabled={isDeleting}
          onClick={onCancel}
          className="font-medium text-xl border border-stroke rounded-xl px-8 py-4 text-textprimary cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isDeleting}
          onClick={onConfirm}
          className="font-medium text-xl bg-warning rounded-xl px-8 py-4 text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isDeleting ? "Deleting…" : "Delete"}
        </button>
      </div>
    </div>
  </div>
);

export default ConfirmDelete;
