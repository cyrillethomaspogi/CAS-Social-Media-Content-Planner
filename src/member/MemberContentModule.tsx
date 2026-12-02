import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { UserProfile } from '../services/firebaseClient';
import {
  createGoogleDocWithContent,
  DriveAssetReference,
  fetchDriveImageBlobUrl,
  readGoogleDocText,
  updateGoogleDocText,
  uploadImageToDrive,
  WorkspaceApiError,
} from '../services/googleWorkspace';
import {
  CAS_CONTENT_CATEGORIES,
  ContentEntryDoc,
  ContentEntryStatus,
  createContentEntry,
  MemberDrivePreference,
  todayISODate,
  updateContentEntry,
} from '../services/memberFirestore';

interface MemberContentModuleProps {
  profile: UserProfile;
  contents: ContentEntryDoc[];
  drivePreference: MemberDrivePreference | null;
  initialSelectedContentId?: string | null;
  initialOpenCreateForm?: boolean;
  onClearInitialTriggers?: () => void;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  getWorkspaceToken: () => string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onWorkspaceAuthExpired: (msg: string) => void;
}

type ContentFilter = 'All' | ContentEntryStatus;

const CONTENT_FILTERS: { id: ContentFilter; label: string }[] = [
  { id: 'All', label: 'All Content' },
  { id: 'Draft', label: 'Draft' },
  { id: 'For Review', label: 'For Review' },
  { id: 'Approved', label: 'Approved' },
  { id: 'Published', label: 'Published' },
];

function toSafeHttpsUrl(url: string): string {
  return url.startsWith('https://') ? url : '';
}

export const MemberContentModule: React.FC<MemberContentModuleProps> = ({
  profile,
  contents,
  drivePreference,
  initialSelectedContentId,
  initialOpenCreateForm,
  onClearInitialTriggers,
  workspaceConnected,
  workspaceConnecting,
  getWorkspaceToken,
  onConnectWorkspace,
  onWorkspaceAuthExpired,
}) => {
  const [filter, setFilter] = useState<ContentFilter>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedContentId || null
  );
  const [showCreateForm, setShowCreateForm] = useState(Boolean(initialOpenCreateForm));

  // New content form state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>(CAS_CONTENT_CATEGORIES[0]);
  const [newBrief, setNewBrief] = useState('');
  const [newTargetDate, setNewTargetDate] = useState(todayISODate());
  const [newInitialCopy, setNewInitialCopy] = useState('');
  const [creatingContent, setCreatingContent] = useState(false);

  // Selected content workspace state
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>(CAS_CONTENT_CATEGORIES[0]);
  const [editBrief, setEditBrief] = useState('');
  const [editTargetDate, setEditTargetDate] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  // Google Docs state
  const [draftDocText, setDraftDocText] = useState('');
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [loadingDocEditor, setLoadingDocEditor] = useState(false);
  const [isEditingDoc, setIsEditingDoc] = useState(false);
  const [editedDocText, setEditedDocText] = useState('');
  const [confirmDocSaveOpen, setConfirmDocSaveOpen] = useState(false);
  const [savingDocEdit, setSavingDocEdit] = useState(false);

  // Google Drive image upload & preview state
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [loadingPreviewIds, setLoadingPreviewIds] = useState<Record<string, boolean>>({});
  const [lightboxAsset, setLightboxAsset] = useState<DriveAssetReference | null>(null);

  // Feedback
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialSelectedContentId) {
      setSelectedId(initialSelectedContentId);
      setShowCreateForm(false);
      onClearInitialTriggers?.();
    } else if (initialOpenCreateForm) {
      setShowCreateForm(true);
      onClearInitialTriggers?.();
    }
  }, [initialSelectedContentId, initialOpenCreateForm, onClearInitialTriggers]);

  const filteredContents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return contents.filter((item) => {
      if (filter !== 'All' && item.status !== filter) return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.brief.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [contents, filter, searchTerm]);

  const selectedContent = useMemo(
    () => contents.find((c) => c.id === selectedId) || null,
    [contents, selectedId]
  );

  useEffect(() => {
    if (!selectedContent) return;
    setEditTitle(selectedContent.title);
    setEditCategory(selectedContent.category);
    setEditBrief(selectedContent.brief);
    setEditTargetDate(selectedContent.targetDate);
    setDraftDocText('');
    setIsEditingDoc(false);
    setEditedDocText('');
    setSelectedImageFile(null);
    setActionError(null);
    setActionSuccess(null);
  }, [selectedContent?.id]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(previewUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previewUrls]);

  // Automatically load Drive image previews when workspace token is active
  useEffect(() => {
    if (!selectedContent || !workspaceConnected) return;
    const token = getWorkspaceToken();
    if (!token) return;

    let cancelled = false;
    const assetsToLoad = selectedContent.driveAssets.filter(
      (a) => !previewUrls[a.fileId] && !loadingPreviewIds[a.fileId]
    );
    if (assetsToLoad.length === 0) return;

    assetsToLoad.forEach(async (asset) => {
      setLoadingPreviewIds((prev) => ({ ...prev, [asset.fileId]: true }));
      try {
        const blobUrl = await fetchDriveImageBlobUrl(token, asset.fileId);
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        setPreviewUrls((prev) => ({ ...prev, [asset.fileId]: blobUrl }));
      } catch (err: unknown) {
        if (err instanceof WorkspaceApiError && err.isAuthExpired) {
          onWorkspaceAuthExpired(
            'Your Google Drive session expired. Please reconnect to load image previews.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingPreviewIds((prev) => ({ ...prev, [asset.fileId]: false }));
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [selectedContent, workspaceConnected, getWorkspaceToken, previewUrls, loadingPreviewIds, onWorkspaceAuthExpired]);

  const ensureWorkspaceToken = async (): Promise<string | null> => {
    const existing = getWorkspaceToken();
    if (existing) return existing;
    return await onConnectWorkspace();
  };

  const handleCopyLink = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      setActionError('Unable to copy link to clipboard. Please copy it manually.');
    }
  };

  const handleCreateContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    if (newTitle.trim().length < 2) {
      setActionError('Content Title must be at least 2 characters.');
      return;
    }

    setCreatingContent(true);
    try {
      let docInfo: {
        googleDocId?: string;
        googleDocUrl?: string;
        googleDocTitle?: string;
      } = {};

      if (newInitialCopy.trim()) {
        const token = await ensureWorkspaceToken();
        if (!token) {
          throw new Error(
            'Google Docs authorization is required to generate the linked Google Doc for your written copy.'
          );
        }
        const docRes = await createGoogleDocWithContent(token, {
          title: newTitle.trim(),
          writtenContent: newInitialCopy,
          folderId: drivePreference?.designatedFolderId,
        });
        docInfo = {
          googleDocId: docRes.documentId,
          googleDocUrl: docRes.documentUrl,
          googleDocTitle: docRes.title,
        };
      }

      const created = await createContentEntry(profile, {
        title: newTitle,
        category: newCategory,
        brief: newBrief,
        targetDate: newTargetDate,
        driveFolderId: drivePreference?.designatedFolderId || '',
        ...docInfo,
      });

      setNewTitle('');
      setNewBrief('');
      setNewInitialCopy('');
      setNewTargetDate(todayISODate());
      setShowCreateForm(false);
      setSelectedId(created.id);
      setActionSuccess(
        docInfo.googleDocUrl
          ? 'Content entry and linked Google Doc created.'
          : 'Content entry saved. You can create its Google Doc and upload Drive images below.'
      );
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Docs authorization expired or was revoked. Please reconnect and retry.'
        );
      }
      setActionError(
        err instanceof Error ? err.message : 'Unable to create content entry.'
      );
    } finally {
      setCreatingContent(false);
    }
  };

  const handleSaveMetadata = async (
    e: React.FormEvent,
    overrideStatus?: 'Draft' | 'For Review'
  ) => {
    e.preventDefault();
    if (!selectedContent) return;
    setActionError(null);
    setActionSuccess(null);

    if (editTitle.trim().length < 2) {
      setActionError('Content Title must be at least 2 characters.');
      return;
    }

    setSavingMeta(true);
    try {
      await updateContentEntry(selectedContent.id, {
        title: editTitle,
        category: editCategory,
        brief: editBrief,
        targetDate: editTargetDate,
        status: overrideStatus,
      });
      setActionSuccess(
        overrideStatus === 'For Review'
          ? 'Content submitted for Team Head review.'
          : 'Content details updated.'
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save content metadata.'
      );
    } finally {
      setSavingMeta(false);
    }
  };

  const handleCreateLinkedGoogleDoc = async () => {
    if (!selectedContent) return;
    setActionError(null);
    setActionSuccess(null);
    setCreatingDoc(true);

    try {
      const token = await ensureWorkspaceToken();
      if (!token) {
        throw new Error(
          'Connect your Google account to create a Google Doc for this content.'
        );
      }

      const initialBody =
        draftDocText.trim() ||
        `${selectedContent.title}\n\nCategory: ${selectedContent.category}\n${
          selectedContent.brief ? `Brief: ${selectedContent.brief}\n` : ''
        }`;

      const docRes = await createGoogleDocWithContent(token, {
        title: selectedContent.title,
        writtenContent: initialBody,
        folderId:
          drivePreference?.designatedFolderId ||
          selectedContent.driveFolderId ||
          undefined,
      });

      await updateContentEntry(selectedContent.id, {
        googleDocId: docRes.documentId,
        googleDocUrl: docRes.documentUrl,
        googleDocTitle: docRes.title,
        driveFolderId:
          drivePreference?.designatedFolderId || selectedContent.driveFolderId,
      });

      setDraftDocText('');
      setActionSuccess(`Created Google Doc "${docRes.title}".`);
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Docs authorization expired or was revoked. Please reconnect and try again.'
        );
      }
      setActionError(
        err instanceof Error
          ? err.message
          : 'Failed to create Google Doc. Please try again.'
      );
    } finally {
      setCreatingDoc(false);
    }
  };

  const handleOpenDocEditor = async () => {
    if (!selectedContent?.googleDocId) return;
    setActionError(null);
    setActionSuccess(null);
    setLoadingDocEditor(true);

    try {
      const token = await ensureWorkspaceToken();
      if (!token) {
        throw new Error(
          'Connect your Google account to read and edit the linked Google Doc.'
        );
      }
      const docData = await readGoogleDocText(token, selectedContent.googleDocId);
      setEditedDocText(docData.text);
      setIsEditingDoc(true);
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Docs authorization expired or was revoked. Please reconnect to edit.'
        );
      }
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to load the Google Doc content.'
      );
    } finally {
      setLoadingDocEditor(false);
    }
  };

  const handleConfirmSaveDocEdit = async () => {
    if (!selectedContent?.googleDocId) return;
    setSavingDocEdit(true);
    setActionError(null);

    try {
      const token = await ensureWorkspaceToken();
      if (!token) {
        throw new Error('Google Docs authorization is required to save edits.');
      }
      await updateGoogleDocText(token, selectedContent.googleDocId, editedDocText);
      setConfirmDocSaveOpen(false);
      setIsEditingDoc(false);
      setActionSuccess('Google Doc updated with your latest copy.');
    } catch (err: unknown) {
      setConfirmDocSaveOpen(false);
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Docs authorization expired or was revoked. Reconnect and try saving again.'
        );
      }
      setActionError(
        err instanceof Error ? err.message : 'Failed to update Google Doc.'
      );
    } finally {
      setSavingDocEdit(false);
    }
  };

  const handleUploadImageAsset = async () => {
    if (!selectedContent || !selectedImageFile) return;
    setActionError(null);
    setActionSuccess(null);
    setUploadingImage(true);

    try {
      const token = await ensureWorkspaceToken();
      if (!token) {
        throw new Error(
          'Connect Google Drive to upload photos and graphics.'
        );
      }

      const targetFolder =
        drivePreference?.designatedFolderId ||
        selectedContent.driveFolderId ||
        undefined;

      const uploaded = await uploadImageToDrive(
        token,
        selectedImageFile,
        targetFolder
      );

      const nextAssets = [...selectedContent.driveAssets, uploaded].slice(0, 20);
      await updateContentEntry(selectedContent.id, {
        driveAssets: nextAssets,
        driveFolderId: targetFolder || '',
      });

      // Immediately fetch authenticated preview URL
      try {
        const blobUrl = await fetchDriveImageBlobUrl(token, uploaded.fileId);
        setPreviewUrls((prev) => ({ ...prev, [uploaded.fileId]: blobUrl }));
      } catch {
        // Preview load failure is non-fatal since upload already succeeded
      }

      setSelectedImageFile(null);
      setActionSuccess(`Uploaded "${uploaded.name}" to Google Drive.`);
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Drive authorization expired or was revoked. Please reconnect and try uploading again.'
        );
      }
      setActionError(
        err instanceof Error ? err.message : 'Failed to upload image to Google Drive.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const isLocked =
    selectedContent?.status === 'Approved' ||
    selectedContent?.status === 'Published';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            My Content
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Create written copy in Google Docs, upload graphics to Google Drive, and track review status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCreateForm((v) => !v);
            setActionError(null);
            setActionSuccess(null);
          }}
          className="inline-flex min-h-[42px] items-center gap-1.5 self-start whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
        >
          {showCreateForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Close New Form</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Create Content</span>
            </>
          )}
        </button>
      </div>

      {/* Create New Content Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateContent}
          className="space-y-4 rounded-lg border border-[#D5DED6] bg-white p-6"
        >
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                New Content Entry
              </h2>
              <p className="text-xs text-[#5B665F]">
                Metadata is tracked in CAS Content Hub; full written captions are stored directly in Google Docs.
              </p>
            </div>
            {drivePreference?.designatedFolderName && (
              <span className="text-xs font-medium text-[#0F401D]">
                Drive Folder: {drivePreference.designatedFolderName}
              </span>
            )}
          </div>

          {actionError && (
            <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
              {actionError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#141D17]">
                Content Title
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., CAS Research Colloquium Highlights Caption"
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Content Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
              >
                {CAS_CONTENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#141D17]">
                Content Description or Brief
              </label>
              <textarea
                rows={2}
                value={newBrief}
                onChange={(e) => setNewBrief(e.target.value)}
                placeholder="Short overview of purpose, key message, or target Facebook post angle..."
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Assigned Date / Target Deadline
              </label>
              <input
                type="date"
                value={newTargetDate}
                onChange={(e) => setNewTargetDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-sm text-[#141D17]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Initial Written Content / Facebook Caption (Optional — creates Google Doc immediately)
            </label>
            <textarea
              rows={4}
              value={newInitialCopy}
              onChange={(e) => setNewInitialCopy(e.target.value)}
              placeholder="Write or paste your draft caption here to generate a linked Google Doc right away, or leave blank to create the Google Doc in the next step."
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingContent}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F401D] px-5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
            >
              {creatingContent ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FilePlus2 className="h-3.5 w-3.5" />
              )}
              <span>
                {newInitialCopy.trim()
                  ? 'Save Entry & Create Google Doc'
                  : 'Save Content Entry'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {CONTENT_FILTERS.map((f) => {
            const count =
              f.id === 'All'
                ? contents.length
                : contents.filter((c) => c.status === f.id).length;
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#0F401D] bg-[#0F401D] text-white'
                    : 'border-[#E4E2D8] bg-white text-[#424E46] hover:bg-[#F3F2EC]'
                }`}
              >
                {f.label}{' '}
                <span className="ml-1 font-mono tabular-nums opacity-80">
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#5B665F]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search my content..."
            className="w-full rounded-md border border-[#D5D4CB] bg-white py-2 pr-3 pl-9 text-xs text-[#141D17]"
          />
        </div>
      </div>

      {/* Main Split View: Content List + Workspace Detail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Content List */}
        <div className="space-y-2.5 lg:col-span-5">
          {filteredContents.length === 0 ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-8 text-center">
              <FileText className="mx-auto h-7 w-7 text-[#9B9E9F]" />
              <p className="mt-2 text-sm font-medium text-[#141D17]">
                No content matches this filter
              </p>
              <p className="mt-1 text-xs text-[#5B665F]">
                Create a new content entry or switch status filters to view your materials.
              </p>
            </div>
          ) : (
            filteredContents.map((entry) => {
              const active = entry.id === selectedId;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={`w-full rounded-lg border p-4 text-left transition-colors ${
                    active
                      ? 'border-[#0F401D] bg-[#F2F7F3]'
                      : 'border-[#E4E2D8] bg-white hover:border-[#B6C4B9]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#141D17]">
                      {entry.title}
                    </p>
                    <span
                      className={`shrink-0 text-[11px] font-semibold whitespace-nowrap ${
                        entry.status === 'Approved' || entry.status === 'Published'
                          ? 'text-[#0F401D]'
                          : entry.status === 'For Review'
                          ? 'text-[#9A6B06]'
                          : 'text-[#6B1422]'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-[#5B665F]">
                    {entry.category}
                    {entry.targetDate ? (
                      <>
                        {' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">
                          Target {entry.targetDate}
                        </span>
                      </>
                    ) : null}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px]">
                    <span
                      className={
                        entry.googleDocUrl
                          ? 'font-medium text-[#0F401D]'
                          : 'text-[#5B665F]'
                      }
                    >
                      {entry.googleDocUrl ? 'Google Doc Linked' : 'No Google Doc'}
                    </span>
                    <span className="text-[#C4C2B7]" aria-hidden="true">
                      |
                    </span>
                    <span className="font-mono tabular-nums text-[#424E46]">
                      {entry.driveAssets.length}{' '}
                      {entry.driveAssets.length === 1 ? 'Image' : 'Images'}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Column: Selected Content Workspace */}
        <div className="lg:col-span-7">
          {!selectedContent ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-[#D5D4CB] bg-white p-8 text-center">
              <FileText className="h-8 w-8 text-[#9B9E9F]" />
              <p className="mt-3 font-editorial text-lg font-semibold text-[#141D17]">
                Select a content entry
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#5B665F]">
                Choose an entry from the list to write and edit its caption in Google Docs, upload images to Google Drive, or submit it for review.
              </p>
            </div>
          ) : (
            <div className="space-y-6 rounded-lg border border-[#E4E2D8] bg-white p-6">
              {actionError && (
                <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
                  {actionError}
                </div>
              )}
              {actionSuccess && (
                <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-2.5 text-xs text-[#0F401D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{actionSuccess}</span>
                </div>
              )}

              {/* Content Metadata & Status */}
              <form
                onSubmit={(e) => handleSaveMetadata(e)}
                className="space-y-4 border-b border-[#ECEAE2] pb-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wide text-[#6B1422]">
                      Status: {selectedContent.status}
                    </p>
                    <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                      {selectedContent.title}
                    </h2>
                  </div>

                  {!isLocked && selectedContent.status === 'Draft' && (
                    <button
                      type="button"
                      disabled={savingMeta}
                      onClick={(e) => void handleSaveMetadata(e, 'For Review')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#C48F14] bg-[#FCF7E8] px-3.5 py-1.5 text-xs font-semibold text-[#6F4D02] hover:bg-[#F7ECC8]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Submit for Review</span>
                    </button>
                  )}
                </div>

                {isLocked && (
                  <p className="rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3 py-2 text-xs text-[#0F401D]">
                    This content entry is marked <strong>{selectedContent.status}</strong>. Metadata and status are locked by workflow policy.
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#141D17]">
                      Content Title
                    </label>
                    <input
                      type="text"
                      required
                      disabled={isLocked}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17] disabled:bg-[#FAF9F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141D17]">
                      Category
                    </label>
                    <select
                      disabled={isLocked}
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17] disabled:bg-[#FAF9F5]"
                    >
                      {CAS_CONTENT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#141D17]">
                      Brief / Notes
                    </label>
                    <textarea
                      rows={2}
                      disabled={isLocked}
                      value={editBrief}
                      onChange={(e) => setEditBrief(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17] disabled:bg-[#FAF9F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141D17]">
                      Target Date
                    </label>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={editTargetDate}
                      onChange={(e) => setEditTargetDate(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17] disabled:bg-[#FAF9F5]"
                    />
                  </div>
                </div>

                {!isLocked && (
                  <button
                    type="submit"
                    disabled={savingMeta}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                  >
                    {savingMeta && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Save Details</span>
                  </button>
                )}
              </form>

              {/* Google Docs Section */}
              <section className="space-y-3 border-b border-[#ECEAE2] pb-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                      Written Content (Google Docs)
                    </h3>
                    <p className="text-xs text-[#5B665F]">
                      Written captions and articles live directly inside Google Docs.
                    </p>
                  </div>

                  {!workspaceConnected && (
                    <GoogleSignInButton
                      onClick={() => void onConnectWorkspace()}
                      disabled={workspaceConnecting}
                      label={
                        workspaceConnecting
                          ? 'Connecting...'
                          : 'Authorize Google Docs'
                      }
                    />
                  )}
                </div>

                {selectedContent.googleDocUrl ? (
                  <div className="space-y-3 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText className="h-5 w-5 shrink-0 text-[#0F401D]" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#141D17]">
                            {selectedContent.googleDocTitle || selectedContent.title}
                          </p>
                          <p className="truncate font-mono text-[11px] text-[#5B665F]">
                            {selectedContent.googleDocId}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {toSafeHttpsUrl(selectedContent.googleDocUrl) && (
                          <a
                            href={toSafeHttpsUrl(selectedContent.googleDocUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
                          >
                            <span>Open in Google Docs</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyLink(
                              'doc',
                              selectedContent.googleDocUrl
                            )
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5] whitespace-nowrap"
                        >
                          {copiedKey === 'doc' ? (
                            <Check className="h-3.5 w-3.5 text-[#0F401D]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {copiedKey === 'doc'
                              ? 'Copied'
                              : 'Copy Document Link'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleOpenDocEditor()}
                          disabled={loadingDocEditor}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5] whitespace-nowrap"
                        >
                          {loadingDocEditor ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Edit3 className="h-3.5 w-3.5" />
                          )}
                          <span>Edit Document</span>
                        </button>
                      </div>
                    </div>

                    {isEditingDoc && (
                      <div className="space-y-3 rounded-md border border-[#D5D4CB] bg-white p-4">
                        <label className="block text-xs font-semibold text-[#141D17]">
                          Live Google Doc Text
                        </label>
                        <textarea
                          rows={8}
                          value={editedDocText}
                          onChange={(e) => setEditedDocText(e.target.value)}
                          className="w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm leading-relaxed text-[#141D17]"
                        />
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsEditingDoc(false)}
                            className="rounded-md border border-[#D5D4CB] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDocSaveOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14]"
                          >
                            <span>Save to Google Doc</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4">
                    <textarea
                      rows={5}
                      value={draftDocText}
                      onChange={(e) => setDraftDocText(e.target.value)}
                      placeholder="Write your caption, announcement copy, or script here before generating the Google Doc..."
                      className="w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-[#5B665F]">
                        Destination:{' '}
                        <strong>
                          {drivePreference?.designatedFolderName ||
                            'Authorized Google Drive Root'}
                        </strong>
                      </span>
                      <button
                        type="button"
                        disabled={creatingDoc}
                        onClick={() => void handleCreateLinkedGoogleDoc()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                      >
                        {creatingDoc ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FilePlus2 className="h-3.5 w-3.5" />
                        )}
                        <span>Create Google Doc</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Google Drive Photos & Graphics Section */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                      Photos &amp; Graphics (Google Drive)
                    </h3>
                    <p className="text-xs text-[#5B665F]">
                      Accepted formats: JPG, JPEG, PNG, WEBP (stored in{' '}
                      {drivePreference?.designatedFolderName ||
                        'Google Drive Root'}
                      ).
                    </p>
                  </div>
                  {drivePreference?.designatedFolderId && (
                    <a
                      href={`https://drive.google.com/drive/folders/${drivePreference.designatedFolderId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Open Folder</span>
                    </a>
                  )}
                </div>

                {!isLocked && (
                  <div className="flex flex-col gap-3 rounded-md border border-dashed border-[#D5D4CB] bg-[#FAF9F5] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={(e) =>
                        setSelectedImageFile(e.target.files?.[0] || null)
                      }
                      className="block w-full text-xs text-[#424E46] file:mr-3 file:rounded-md file:border file:border-[#E4E2D8] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium"
                    />
                    <button
                      type="button"
                      disabled={!selectedImageFile || uploadingImage}
                      onClick={() => void handleUploadImageAsset()}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-md bg-[#6B1422] px-4 py-2 text-xs font-medium text-white hover:bg-[#520F1A] disabled:opacity-50"
                    >
                      {uploadingImage ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>Upload Image</span>
                    </button>
                  </div>
                )}

                {selectedContent.driveAssets.length === 0 ? (
                  <p className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] px-4 py-5 text-center text-xs text-[#5B665F]">
                    No images uploaded to Google Drive for this content yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {selectedContent.driveAssets.map((asset) => {
                      const blobUrl = previewUrls[asset.fileId];
                      const isLoadingPreview = loadingPreviewIds[asset.fileId];
                      const safeUrl = toSafeHttpsUrl(asset.url);

                      return (
                        <div
                          key={asset.fileId}
                          className="overflow-hidden rounded-lg border border-[#E4E2D8] bg-white"
                        >
                          <div className="flex h-40 items-center justify-center bg-[#F3F2EC]">
                            {blobUrl ? (
                              <img
                                src={blobUrl}
                                alt={asset.name}
                                className="h-full w-full object-cover"
                              />
                            ) : isLoadingPreview ? (
                              <Loader2 className="h-5 w-5 animate-spin text-[#0F401D]" />
                            ) : (
                              <div className="px-4 text-center">
                                <ImageIcon className="mx-auto h-6 w-6 text-[#9B9E9F]" />
                                <p className="mt-1.5 text-[11px] text-[#5B665F]">
                                  {workspaceConnected
                                    ? 'Click Preview Image to load'
                                    : 'Connect Drive to preview thumbnail'}
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2.5 p-3.5">
                            <p className="truncate text-xs font-semibold text-[#141D17]">
                              {asset.name}
                            </p>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!previewUrls[asset.fileId]) {
                                    const token = await ensureWorkspaceToken();
                                    if (token) {
                                      try {
                                        const url =
                                          await fetchDriveImageBlobUrl(
                                            token,
                                            asset.fileId
                                          );
                                        setPreviewUrls((prev) => ({
                                          ...prev,
                                          [asset.fileId]: url,
                                        }));
                                      } catch (err: unknown) {
                                        if (
                                          err instanceof WorkspaceApiError &&
                                          err.isAuthExpired
                                        ) {
                                          onWorkspaceAuthExpired(
                                            'Google Drive authorization expired. Reconnect to preview images.'
                                          );
                                        }
                                      }
                                    }
                                  }
                                  setLightboxAsset(asset);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#141D17] hover:bg-[#FAF9F5]"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Preview Image</span>
                              </button>

                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-2.5 py-1 text-[11px] font-medium text-[#0F401D] hover:bg-[#E6ECE5]"
                                >
                                  <span>Open in Google Drive</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyLink(asset.fileId, asset.url)
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-[#E4E2D8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#424E46] hover:bg-[#FAF9F5]"
                              >
                                {copiedKey === asset.fileId ? (
                                  <Check className="h-3 w-3 text-[#0F401D]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                <span>
                                  {copiedKey === asset.fileId
                                    ? 'Copied'
                                    : 'Copy File Link'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation before modifying live Google Doc */}
      <ConfirmDialog
        open={confirmDocSaveOpen}
        title="Save changes to Google Doc?"
        description="This action updates the text content inside your existing Google Doc file."
        details={[
          `Document: ${selectedContent?.googleDocTitle || selectedContent?.title || ''}`,
          'Your changes will replace the document body text in Google Docs.',
        ]}
        confirmLabel="Update Google Doc"
        busy={savingDocEdit}
        onConfirm={() => void handleConfirmSaveDocEdit()}
        onCancel={() => setConfirmDocSaveOpen(false)}
      />

      {/* Image Lightbox Preview */}
      {lightboxAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-lg border border-[#E4E2D8] bg-white">
            <div className="flex items-center justify-between border-b border-[#E4E2D8] px-5 py-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#141D17]">
                  {lightboxAsset.name}
                </p>
                <p className="text-[11px] text-[#5B665F]">
                  {lightboxAsset.mimeType}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {toSafeHttpsUrl(lightboxAsset.url) && (
                  <a
                    href={toSafeHttpsUrl(lightboxAsset.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#F3F2EC]"
                  >
                    <span>Open in Drive</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxAsset(null)}
                  className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#F3F2EC]"
                  aria-label="Close image preview"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex max-h-[75vh] items-center justify-center bg-[#141D17] p-4">
              {previewUrls[lightboxAsset.fileId] ? (
                <img
                  src={previewUrls[lightboxAsset.fileId]}
                  alt={lightboxAsset.name}
                  className="max-h-[68vh] w-auto object-contain"
                />
              ) : (
                <div className="py-16 text-center text-xs text-[#FAF9F5]">
                  Connect Google Drive to render the image preview inside CAS Content Hub, or open it directly in Google Drive.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
