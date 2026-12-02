import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { UserProfile } from '../services/firebaseClient';
import {
  createDriveFolder,
  DriveItemSummary,
  fetchDriveImageBlobUrl,
  listAuthorizedSharedDriveItems,
  moveDriveFileToFolder,
  readGoogleDocText,
  WorkspaceApiError,
} from '../services/googleWorkspace';
import { recordActivityLog } from '../services/teamHeadFirestore';

interface HeadSharedFilesModuleProps {
  profile: UserProfile;
  sharedDriveFolderId?: string;
  sharedDriveFolderName?: string;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  getWorkspaceToken: () => string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onWorkspaceAuthExpired: (msg: string) => void;
  onOpenSettingsFolderConfig: () => void;
}

export const HeadSharedFilesModule: React.FC<HeadSharedFilesModuleProps> = ({
  profile,
  sharedDriveFolderId,
  sharedDriveFolderName,
  workspaceConnected,
  workspaceConnecting,
  getWorkspaceToken,
  onConnectWorkspace,
  onWorkspaceAuthExpired,
  onOpenSettingsFolderConfig,
}) => {
  const [items, setItems] = useState<DriveItemSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [folderStack, setFolderStack] = useState<{ id: string; name: string }[]>(
    () =>
      sharedDriveFolderId
        ? [
            {
              id: sharedDriveFolderId,
              name: sharedDriveFolderName || 'CAS Shared Folder',
            },
          ]
        : []
  );

  // Create Folder & Move File controls
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [moveTargetFile, setMoveTargetFile] =
    useState<DriveItemSummary | null>(null);
  const [moveDestFolderId, setMoveDestFolderId] = useState('');
  const [movingFile, setMovingFile] = useState(false);

  // Preview state
  const [previewItem, setPreviewItem] = useState<DriveItemSummary | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewDocText, setPreviewDocText] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const activeFolder = folderStack[folderStack.length - 1] || null;

  useEffect(() => {
    if (sharedDriveFolderId && folderStack.length === 0) {
      setFolderStack([
        {
          id: sharedDriveFolderId,
          name: sharedDriveFolderName || 'CAS Shared Folder',
        },
      ]);
    }
  }, [sharedDriveFolderId, sharedDriveFolderName]);

  const loadFiles = useCallback(async () => {
    const token = getWorkspaceToken();
    if (!token) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listAuthorizedSharedDriveItems(token, {
        folderId: activeFolder?.id || undefined,
        searchQuery,
      });
      setItems(list);
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Drive session expired. Reconnect to browse shared files.'
        );
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to list Google Drive files.'
      );
    } finally {
      setLoading(false);
    }
  }, [activeFolder?.id, searchQuery, getWorkspaceToken, onWorkspaceAuthExpired]);

  useEffect(() => {
    if (workspaceConnected) {
      void loadFiles();
    }
  }, [workspaceConnected, loadFiles]);

  useEffect(() => {
    return () => {
      if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    };
  }, [previewImageUrl]);

  const handleOpenPreview = async (item: DriveItemSummary) => {
    const token = getWorkspaceToken();
    if (!token) return;
    setPreviewItem(item);
    setPreviewImageUrl(null);
    setPreviewDocText(null);
    setLoadingPreview(true);
    try {
      if (item.mimeType.startsWith('image/')) {
        const blobUrl = await fetchDriveImageBlobUrl(token, item.id);
        setPreviewImageUrl(blobUrl);
      } else if (item.mimeType === 'application/vnd.google-apps.document') {
        const docData = await readGoogleDocText(token, item.id);
        setPreviewDocText(docData.text || '(Empty Google Doc)');
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to preview file.'
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const token = getWorkspaceToken() || (await onConnectWorkspace());
    if (!token) return;

    setCreatingFolder(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await createDriveFolder(
        token,
        newFolderName.trim(),
        activeFolder?.id
      );
      await recordActivityLog(profile, {
        action: 'Created Drive folder',
        targetType: 'file',
        targetId: created.id,
        targetTitle: created.name,
      });
      setNewFolderName('');
      setSuccessMsg(`Created Google Drive folder "${created.name}".`);
      await loadFiles();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create Drive folder.'
      );
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleMoveFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTargetFile || !moveDestFolderId.trim()) return;
    const token = getWorkspaceToken() || (await onConnectWorkspace());
    if (!token) return;

    setMovingFile(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await moveDriveFileToFolder(
        token,
        moveTargetFile.id,
        moveDestFolderId.trim()
      );
      await recordActivityLog(profile, {
        action: 'Organized file into Drive folder',
        targetType: 'file',
        targetId: moveTargetFile.id,
        targetTitle: moveTargetFile.name,
      });
      setSuccessMsg(`Moved "${moveTargetFile.name}" to the selected folder.`);
      setMoveTargetFile(null);
      setMoveDestFolderId('');
      await loadFiles();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to move file.'
      );
    } finally {
      setMovingFile(false);
    }
  };

  const handleCopy = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const foldersInCurrentView = items.filter((i) => i.isFolder);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Shared Files (Google Drive)
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Browse, preview, create folders, and organize approved CAS Social Media Team assets directly in Google Drive.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettingsFolderConfig}
          className="rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
        >
          Configure Shared CAS Folder
        </button>
      </div>

      {!workspaceConnected ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#D5D4CB] bg-white p-10 text-center">
          <Folder className="h-9 w-9 text-[#0F401D]" />
          <h2 className="mt-3 font-editorial text-lg font-semibold text-[#141D17]">
            Connect Google Drive to browse team files
          </h2>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-[#5B665F]">
            Authorize Google Drive to inspect shared CAS folders, preview uploaded graphics and Google Docs, and organize approved materials.
          </p>
          <div className="mt-5">
            <GoogleSignInButton
              onClick={() => void onConnectWorkspace()}
              disabled={workspaceConnecting}
              label={
                workspaceConnecting
                  ? 'Connecting Google Drive...'
                  : 'Connect Google Drive'
              }
            />
          </div>
        </div>
      ) : (
        <>
          {errorMsg && (
            <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
              {successMsg}
            </div>
          )}

          {/* Toolbar: Breadcrumbs, Search, New Folder, Refresh */}
          <div className="space-y-3 rounded-lg border border-[#E4E2D8] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setFolderStack([])}
                  className={`font-medium ${
                    folderStack.length === 0
                      ? 'text-[#0F401D]'
                      : 'text-[#5B665F] hover:underline'
                  }`}
                >
                  Shared with Me
                </button>
                {folderStack.map((f, idx) => (
                  <React.Fragment key={f.id}>
                    <span className="text-[#C4C2B7]">/</span>
                    <button
                      type="button"
                      onClick={() =>
                        setFolderStack((prev) => prev.slice(0, idx + 1))
                      }
                      className={`font-medium ${
                        idx === folderStack.length - 1
                          ? 'text-[#0F401D]'
                          : 'text-[#5B665F] hover:underline'
                      }`}
                    >
                      {f.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void loadFiles()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadFiles();
                }}
                className="relative md:col-span-6"
              >
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#5B665F]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search authorized Google Drive files..."
                  className="w-full rounded-md border border-[#D5D4CB] py-2 pr-3 pl-9 text-xs text-[#141D17]"
                />
              </form>

              <form
                onSubmit={handleCreateFolder}
                className="flex gap-2 md:col-span-6"
              >
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="New folder name in current location..."
                  className="flex-1 rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                />
                <button
                  type="submit"
                  disabled={creatingFolder || !newFolderName.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-50"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Create Folder</span>
                </button>
              </form>
            </div>
          </div>

          {/* File Grid */}
          {loading ? (
            <div className="flex items-center justify-center py-14 text-xs text-[#5B665F]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0F401D]" />
              <span>Loading authorized Google Drive items...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-10 text-center text-xs text-[#5B665F]">
              No files found in this Drive location.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => {
                const isImage = item.mimeType.startsWith('image/');
                const isDoc =
                  item.mimeType === 'application/vnd.google-apps.document';
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-lg border border-[#E4E2D8] bg-white p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E4E2D8] bg-[#FAF9F5]">
                        {item.isFolder ? (
                          <Folder className="h-5 w-5 text-[#9A6B06]" />
                        ) : isDoc ? (
                          <FileText className="h-5 w-5 text-[#0F401D]" />
                        ) : isImage ? (
                          <ImageIcon className="h-5 w-5 text-[#6B1422]" />
                        ) : (
                          <FileText className="h-5 w-5 text-[#5B665F]" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        {item.isFolder ? (
                          <button
                            type="button"
                            onClick={() =>
                              setFolderStack((prev) => [
                                ...prev,
                                { id: item.id, name: item.name },
                              ])
                            }
                            className="truncate text-left text-sm font-semibold text-[#0F401D] hover:underline"
                          >
                            {item.name}
                          </button>
                        ) : (
                          <p className="truncate text-sm font-semibold text-[#141D17]">
                            {item.name}
                          </p>
                        )}
                        <p className="mt-0.5 truncate text-[11px] text-[#5B665F]">
                          {item.owners?.[0]?.displayName || 'Shared Drive'}
                          {item.modifiedTime
                            ? ` · ${new Date(
                                item.modifiedTime
                              ).toLocaleDateString()}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[#ECEAE2] pt-2.5">
                      {!item.isFolder && (isImage || isDoc) && (
                        <button
                          type="button"
                          onClick={() => void handleOpenPreview(item)}
                          className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] px-2.5 py-1 text-[11px] font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Preview</span>
                        </button>
                      )}
                      <a
                        href={item.webViewLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] px-2.5 py-1 text-[11px] font-medium text-[#0F401D] hover:bg-[#F2F7F3]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopy(item.id, item.webViewLink)}
                        className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] px-2.5 py-1 text-[11px] font-medium text-[#424E46]"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3 w-3 text-[#0F401D]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedId === item.id ? 'Copied' : 'Link'}</span>
                      </button>
                      {!item.isFolder && (
                        <button
                          type="button"
                          onClick={() => {
                            setMoveTargetFile(item);
                            setMoveDestFolderId(
                              foldersInCurrentView[0]?.id ||
                                sharedDriveFolderId ||
                                ''
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] px-2.5 py-1 text-[11px] font-medium text-[#424E46] hover:bg-[#F3F2EC]"
                        >
                          <FolderInput className="h-3 w-3" />
                          <span>Move</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Move File Modal */}
      {moveTargetFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3">
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Move File to Drive Folder
              </h2>
              <button
                type="button"
                onClick={() => setMoveTargetFile(null)}
                className="rounded p-1 text-[#5B665F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleMoveFile} className="mt-4 space-y-4">
              <p className="text-xs text-[#424E46]">
                Selected file: <strong>{moveTargetFile.name}</strong>
              </p>

              {foldersInCurrentView.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Choose Visible Folder
                  </label>
                  <select
                    value={moveDestFolderId}
                    onChange={(e) => setMoveDestFolderId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    {foldersInCurrentView.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Or Enter Target Google Drive Folder ID
                </label>
                <input
                  type="text"
                  required
                  value={moveDestFolderId}
                  onChange={(e) => setMoveDestFolderId(e.target.value)}
                  placeholder="Google Drive Folder ID"
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMoveTargetFile(null)}
                  className="rounded-md border border-[#D5D4CB] px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={movingFile}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {movingFile && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Move File</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-[#E4E2D8] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3">
              <h2 className="truncate font-editorial text-lg font-semibold text-[#141D17]">
                {previewItem.name}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded p-1 hover:bg-[#F3F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4">
              {loadingPreview ? (
                <div className="flex items-center justify-center py-12 text-xs text-[#5B665F]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0F401D]" />
                  <span>Loading preview...</span>
                </div>
              ) : previewImageUrl ? (
                <img
                  src={previewImageUrl}
                  alt={previewItem.name}
                  className="mx-auto max-h-[68vh] rounded object-contain"
                />
              ) : previewDocText !== null ? (
                <pre className="max-h-[65vh] overflow-y-auto whitespace-pre-wrap rounded border border-[#E4E2D8] bg-[#FAF9F5] p-4 font-sans text-xs leading-relaxed text-[#141D17]">
                  {previewDocText}
                </pre>
              ) : (
                <p className="py-8 text-center text-xs text-[#5B665F]">
                  Preview unavailable. Open directly in Google Drive.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
