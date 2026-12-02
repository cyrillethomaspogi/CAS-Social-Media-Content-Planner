import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  details,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[#E6E4DD] bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
                destructive
                  ? 'border-[#E6C4C8] bg-[#FDF4F4] text-[#6B1422]'
                  : 'border-[#D5DED6] bg-[#E6ECE5] text-[#0F401D]'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="font-editorial text-lg font-semibold text-[#141D17]"
              >
                {title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#424E46]">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#F3F2EC] hover:text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {details && details.length > 0 && (
          <div className="mt-4 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] px-3.5 py-2.5">
            <ul className="space-y-1 text-xs text-[#424E46]">
              {details.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] transition-colors hover:bg-[#F3F2EC] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`whitespace-nowrap rounded-md px-4 py-2 text-xs font-medium text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
              destructive
                ? 'bg-[#6B1422] hover:bg-[#520F1A] focus-visible:outline-[#6B1422]'
                : 'bg-[#0F401D] hover:bg-[#0A2E14] focus-visible:outline-[#0F401D]'
            } disabled:opacity-60`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
