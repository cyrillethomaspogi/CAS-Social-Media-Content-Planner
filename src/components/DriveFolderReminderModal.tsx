import React, { useEffect, useState } from 'react';
import { FolderPlus, Loader2, X } from 'lucide-react';
import { validateGoogleDriveFolderUrl } from '../services/memberFirestore';

interface DriveFolderReminderModalProps {
  open: boolean;
  contentTitle: string;
  busy?: boolean;
  initialUrl?: string;
  onSaveLink: (driveFolderUrl: string, driveFolderId: string) => void | Promise<void>;
  onSkip: () => void | Promise<void>;
  onCancel: () => void;
}

export const DriveFolderReminderModal: React.FC<DriveFolderReminderModalProps> = ({
  open,
  contentTitle,
  busy = false,
  initialUrl = '',
  onSaveLink,
  onSkip,
  onCancel,
}) => {
  const [folderUrl, setFolderUrl] = useState(initialUrl);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFolderUrl(initialUrl);
      setErrorMsg(null);
    }
  }, [open, initialUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = folderUrl.trim();
    if (!trimmed) {
      setErrorMsg(
        'Please paste your Google Drive folder link, or choose "Skip for Now".'
      );
      return;
    }

    const check = validateGoogleDriveFolderUrl(trimmed);
    if (!check.valid) {
      setErrorMsg(
        check.error ||
          'Please paste a valid Google Drive folder link starting with https://drive.google.com/.'
      );
      return;
    }

    void onSaveLink(check.url, check.folderId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/50 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-reminder-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="drive-reminder-title"
                className="font-editorial text-xl font-semibold text-[#141D17]"
              >
                Google Drive Folder Reminder
              </h2>
              {contentTitle && (
                <p className="mt-0.5 text-xs font-medium text-[#5B665F]">
                  Content: <span className="text-[#141D17]">{contentTitle}</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close reminder"
            className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#FAF9F5] hover:text-[#141D17] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-md border border-[#E7D8B0] bg-[#FCF7E8] px-4 py-3 text-xs leading-relaxed text-[#6F4D02]">
          Don&apos;t forget to create a Google Drive folder for the photos and captured materials from this content/event.
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#424E46]">
          Create the folder manually in Google Drive, set sharing permissions for the team, and paste the folder link below so everyone can access and share it in the team group chat (GC).
        </p>

        <form onSubmit={handleSaveSubmit} className="mt-4 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]"
            >
              {errorMsg}
            </div>
          )}

          <div>
            <label
              htmlFor="drive-folder-link-input"
              className="block text-xs font-medium text-[#141D17]"
            >
              Google Drive Folder Link
            </label>
            <input
              id="drive-folder-link-input"
              type="url"
              autoFocus
              disabled={busy}
              value={folderUrl}
              onChange={(e) => {
                setFolderUrl(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="https://drive.google.com/drive/folders/..."
              className="mt-1.5 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-[#ECEAE2] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="rounded-md px-3 py-2 text-xs font-medium text-[#5B665F] hover:bg-[#FAF9F5] hover:text-[#141D17] disabled:opacity-50"
            >
              Back to Edit
            </button>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onSkip()}
                className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC] disabled:opacity-50"
              >
                Skip for Now
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save Link</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
