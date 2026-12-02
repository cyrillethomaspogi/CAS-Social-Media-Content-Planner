import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { UserProfile } from '../services/firebaseClient';
import {
  DriveItemSummary,
  fetchDriveImageBlobUrl,
  listAuthorizedSharedDriveItems,
  readGoogleDocText,
  WorkspaceApiError,
} from '../services/googleWorkspace';
import {
  MemberDrivePreference,
  saveMemberDrivePreference,
} from '../services/memberFirestore';

interface MemberSharedFilesModuleProps {
  profile: UserProfile;
  drivePreference: MemberDrivePreference | null;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  getWorkspaceToken: () => string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onWorkspaceAuthExpired: (msg: string) => void;
  onDrivePreferenceUpdated: (pref: MemberDrivePreference) => void;
}

interface FolderBreadcrumb {
  id: string;
  name: string;
}

function safeHttpsUrl(url: string): string {
  return url.startsWith('https://') ? url : '';
}

function formatMimeLabel(mimeType: string): string {
  if (mimeType === 'application/vnd.google-apps.folder') return 'Folder';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Doc';
  if (mimeType === 'application/vnd.google-apps.spreadsheet')
    return 'Google Sheet';
  if (mimeType === 'application/vnd.google-apps.presentation')
    return 'Google Slides';
  if (mimeType === 'application/pdf') return 'PDF Document';
  if (mimeType.startsWith('image/')) return 'Image Asset';
  return 'Drive File';
}

export const MemberSharedFilesModule: React.FC<MemberSharedFilesModuleProps> = ({
  profile,
  drivePreference,
  workspaceConnected,
  workspaceConnecting,
  getWorkspaceToken,
  onConnectWorkspace,
  onWorkspaceAuthExpired,
  onDrivePreferenceUpdated,
}) => {
  const [breadcrumbs, setBreadcrumbs] = useState<FolderBreadcrumb[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [items, setItems] = useState<DriveItemSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingFolderPref, setSavingFolderPref] = useState(false);

  // In-app preview modal
  const [previewItem, setPreviewItem] = useState<DriveItemSummary | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewDocText, setPreviewDocText] = useState<string | null>(null);

  const currentFolder =
    breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1] : null;

  const loadFolderItems = useCallback(
    async (folderId?: string, queryText?: string) => {
      const token = getWorkspaceToken();
      if (!token) return;

      setLoading(true);
      setErrorMsg(null);
      try {
        const list = await listAuthorizedSharedDriveItems(token, {
          folderId,
          searchQuery: queryText,
        });
        setItems(list);
      } catch (err: unknown) {
        if (err instanceof WorkspaceApiError && err.isAuthExpired) {
          onWorkspaceAuthExpired(
            'Your Google Drive session expired or was revoked. Please reconnect to browse shared files.'
          );
        }
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to load shared Google Drive items.'
        );
      } finally {
        setLoading(false);
      }
    },
    [getWorkspaceToken, onWorkspaceAuthExpired]
  );

  useEffect(() => {
    if (!workspaceConnected) return;
    void loadFolderItems(currentFolder?.id, activeSearch);
  }, [workspaceConnected, currentFolder?.id, activeSearch, loadFolderItems]);

  useEffect(() => {
    return () => {
      if (previewImageUrl) {
        URL.revokeObjectURL(previewImageUrl);
      }
    };
  }, [previewImageUrl]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
  };

  const handleOpenFolder = (folder: DriveItemSummary) => {
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
    setActiveSearch('');
    setSearchInput('');
  };

  const handleJumpDesignatedFolder = () => {
    if (!drivePreference?.designatedFolderId) return;
    setBreadcrumbs([
      {
        id: drivePreference.designatedFolderId,
        name: drivePreference.designatedFolderName || 'Designated CAS Folder',
      },
    ]);
    setActiveSearch('');
    setSearchInput('');
  };

  const handleSetAsDesignated = async () => {
    if (!currentFolder) return;
    setSavingFolderPref(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const saved = await saveMemberDrivePreference(
        profile.uid,
        currentFolder.id,
        currentFolder.name
      );
      onDrivePreferenceUpdated(saved);
      setSuccessMsg(
        `"${currentFolder.name}" is now set as your designated upload destination for Google Docs and Drive images.`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to save designated folder preference.'
      );
    } finally {
      setSavingFolderPref(false);
    }
  };

  const handleCopyLink = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2200);
    } catch {
      setErrorMsg('Could not copy file link to clipboard.');
    }
  };

  const handlePreviewItem = async (item: DriveItemSummary) => {
    if (previewImageUrl) {
      URL.revokeObjectURL(previewImageUrl);
    }
    setPreviewImageUrl(null);
    setPreviewDocText(null);
    setPreviewItem(item);

    const token = getWorkspaceToken();
    if (!token) return;

    if (item.mimeType.startsWith('image/')) {
      setPreviewLoading(true);
      try {
        const url = await fetchDriveImageBlobUrl(token, item.id);
        setPreviewImageUrl(url);
      } catch (err: unknown) {
        if (err instanceof WorkspaceApiError && err.isAuthExpired) {
          onWorkspaceAuthExpired(
            'Google Drive authorization expired. Reconnect to preview files.'
          );
        }
      } finally {
        setPreviewLoading(false);
      }
    } else if (item.mimeType === 'application/vnd.google-apps.document') {
      setPreviewLoading(true);
      try {
        const doc = await readGoogleDocText(token, item.id);
        setPreviewDocText(doc.text || '(This Google Doc has no body text yet.)');
      } catch (err: unknown) {
        if (err instanceof WorkspaceApiError && err.isAuthExpired) {
          onWorkspaceAuthExpired(
            'Google Docs authorization expired. Reconnect to preview documents.'
          );
        }
      } finally {
        setPreviewLoading(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Shared Files
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Browse shared Google Drive folders and team materials you are authorized to access.
          </p>
        </div>

        {drivePreference?.designatedFolderId && workspaceConnected && (
          <button
            type="button"
            onClick={handleJumpDesignatedFolder}
            className="inline-flex min-h-[40px] items-center gap-1.5 self-start whitespace-nowrap rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>
              Open {drivePreference.designatedFolderName || 'Designated Folder'}
            </span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {!workspaceConnected ? (
        <div className="rounded-lg border border-[#E4E2D8] bg-white p-10 text-center">
          <FolderOpen className="mx-auto h-9 w-9 text-[#0F401D]" />
          <h2 className="mt-3 font-editorial text-xl font-semibold text-[#141D17]">
            Connect Google Drive to View Shared Files
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#424E46]">
            CAS Content Hub reads directly from the Google Drive folders shared with your Google account. Authorize Google Drive access to browse folders, preview materials, and copy links.
          </p>
          <div className="mt-5 flex justify-center">
            <GoogleSignInButton
              onClick={() => void onConnectWorkspace()}
              disabled={workspaceConnecting}
              label={
                workspaceConnecting
                  ? 'Authorizing Google Drive...'
                  : 'Connect Google Drive'
              }
            />
          </div>
        </div>
      ) : (
        <>
          {/* Navigation Breadcrumbs + Search */}
          <div className="flex flex-col gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setBreadcrumbs([])}
                className={`rounded px-2 py-1 font-medium ${
                  breadcrumbs.length === 0
                    ? 'bg-[#E6ECE5] text-[#0F401D]'
                    : 'text-[#424E46] hover:bg-[#FAF9F5]'
                }`}
              >
                Shared with Me
              </button>
              {breadcrumbs.map((crumb, index) => (
                <React.Fragment key={crumb.id}>
                  <span className="text-[#9B9E9F]">/</span>
                  <button
                    type="button"
                    onClick={() =>
                      setBreadcrumbs((prev) => prev.slice(0, index + 1))
                    }
                    className={`rounded px-2 py-1 font-medium ${
                      index === breadcrumbs.length - 1
                        ? 'bg-[#E6ECE5] text-[#0F401D]'
                        : 'text-[#424E46] hover:bg-[#FAF9F5]'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentFolder &&
                currentFolder.id !== drivePreference?.designatedFolderId && (
                  <button
                    type="button"
                    disabled={savingFolderPref}
                    onClick={() => void handleSetAsDesignated()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3]"
                  >
                    {savingFolderPref && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Set as Upload Folder</span>
                  </button>
                )}

              <form onSubmit={handleSearchSubmit} className="relative flex gap-1.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#5B665F]" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search files..."
                    className="w-48 rounded-md border border-[#D5D4CB] py-1.5 pr-3 pl-8 text-xs text-[#141D17] sm:w-56"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#ECEBE3]"
                >
                  Search
                </button>
              </form>

              <button
                type="button"
                onClick={() => void loadFolderItems(currentFolder?.id, activeSearch)}
                disabled={loading}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#D5D4CB] bg-white text-[#424E46] hover:bg-[#FAF9F5]"
                aria-label="Refresh files"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>

          {/* Items Table / Grid */}
          {loading ? (
            <div className="flex items-center justify-center rounded-lg border border-[#E4E2D8] bg-white py-16">
              <Loader2 className="h-6 w-6 animate-spin text-[#0F401D]" />
              <span className="ml-2.5 text-xs font-medium text-[#424E46]">
                Loading Google Drive items...
              </span>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-10 text-center">
              <FolderOpen className="mx-auto h-7 w-7 text-[#9B9E9F]" />
              <p className="mt-2 text-sm font-medium text-[#141D17]">
                No shared Drive items found here
              </p>
              <p className="mt-1 text-xs text-[#5B665F]">
                Ask your Team Head to share the CAS folder with your Google account, or open your designated folder in Account Settings.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2] overflow-hidden rounded-lg border border-[#E4E2D8] bg-white">
              {items.map((item) => {
                const safeUrl = safeHttpsUrl(item.webViewLink);
                const modified = item.modifiedTime
                  ? item.modifiedTime.slice(0, 10)
                  : '';
                const ownerName =
                  item.owners?.[0]?.displayName ||
                  item.owners?.[0]?.emailAddress ||
                  'CAS Drive';

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {item.isFolder ? (
                        <FolderOpen className="h-5 w-5 shrink-0 text-[#9A6B06]" />
                      ) : item.mimeType.startsWith('image/') ? (
                        <ImageIcon className="h-5 w-5 shrink-0 text-[#6B1422]" />
                      ) : (
                        <FileText className="h-5 w-5 shrink-0 text-[#0F401D]" />
                      )}

                      <div className="min-w-0">
                        {item.isFolder ? (
                          <button
                            type="button"
                            onClick={() => handleOpenFolder(item)}
                            className="truncate text-left text-sm font-semibold text-[#0F401D] hover:underline"
                          >
                            {item.name}
                          </button>
                        ) : (
                          <p className="truncate text-sm font-medium text-[#141D17]">
                            {item.name}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-[#5B665F]">
                          {formatMimeLabel(item.mimeType)} · {ownerName}
                          {modified ? (
                            <>
                              {' '}
                              ·{' '}
                              <span className="font-mono tabular-nums">
                                {modified}
                              </span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {item.isFolder ? (
                        <button
                          type="button"
                          onClick={() => handleOpenFolder(item)}
                          className="rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#ECEBE3]"
                        >
                          Open Folder
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handlePreviewItem(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Preview</span>
                        </button>
                      )}

                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5]"
                        >
                          <span>Open in Drive</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyLink(item.id, item.webViewLink)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#E4E2D8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#424E46] hover:bg-[#FAF9F5]"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3.5 w-3.5 text-[#0F401D]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedId === item.id ? 'Copied' : 'Copy Link'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* In-App File Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-lg border border-[#E4E2D8] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E4E2D8] px-5 py-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#141D17]">
                  {previewItem.name}
                </p>
                <p className="text-[11px] text-[#5B665F]">
                  {formatMimeLabel(previewItem.mimeType)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {safeHttpsUrl(previewItem.webViewLink) && (
                  <a
                    href={safeHttpsUrl(previewItem.webViewLink)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14]"
                  >
                    <span>Open in Google Drive</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#F3F2EC]"
                  aria-label="Close file preview"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="max-h-[72vh] overflow-y-auto bg-[#FAF9F5] p-6">
              {previewLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-6 w-6 animate-spin text-[#0F401D]" />
                  <span className="ml-2 text-xs text-[#424E46]">
                    Loading preview...
                  </span>
                </div>
              ) : previewImageUrl ? (
                <div className="flex justify-center">
                  <img
                    src={previewImageUrl}
                    alt={previewItem.name}
                    className="max-h-[60vh] rounded border border-[#E4E2D8] object-contain"
                  />
                </div>
              ) : previewDocText !== null ? (
                <div className="whitespace-pre-wrap rounded-md border border-[#E4E2D8] bg-white p-5 text-sm leading-relaxed text-[#141D17]">
                  {previewDocText}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-[#424E46]">
                  <p>
                    Inline preview supports images and Google Docs. Open this file in Google Drive to inspect or download it.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
