import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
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
  ContentEntryStatus,
  MemberDrivePreference,
  todayISODate,
} from '../services/memberFirestore';
import {
  archiveOrRestoreContent,
  createHeadContentEntry,
  formatFirestoreTimestamp,
  HeadContentEntryDoc,
  ManagedUserProfile,
  updateHeadContentEntry,
} from '../services/teamHeadFirestore';

interface HeadContentModuleProps {
  profile: UserProfile;
  contents: HeadContentEntryDoc[];
  users: ManagedUserProfile[];
  categoryNames: string[];
  drivePreference: MemberDrivePreference | null;
  sharedDriveFolderId?: string;
  sharedDriveFolderName?: string;
  manualPublishReminder?: boolean;
  initialSelectedContentId?: string | null;
  initialOpenCreateForm?: boolean;
  onClearInitialTriggers?: () => void;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  getWorkspaceToken: () => string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onWorkspaceAuthExpired: (msg: string) => void;
}

const CONTENT_STATUSES: ContentEntryStatus[] = [
  'Draft',
  'For Review',
  'Approved',
  'Published',
];

function toSafeHttpsUrl(url: string): string {
  return url.startsWith('https://') ? url : '';
}

export const HeadContentModule: React.FC<HeadContentModuleProps> = ({
  profile,
  contents,
  users,
  categoryNames,
  drivePreference,
  sharedDriveFolderId,
  sharedDriveFolderName,
  manualPublishReminder = true,
  initialSelectedContentId,
  initialOpenCreateForm,
  onClearInitialTriggers,
  workspaceConnected,
  workspaceConnecting,
  getWorkspaceToken,
  onConnectWorkspace,
  onWorkspaceAuthExpired,
}) => {
  const activeContents = useMemo(
    () => contents.filter((c) => !c.archived),
    [contents]
  );

  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine'>('all');
  const [statusFilter, setStatusFilter] = useState<'All' | ContentEntryStatus>(
    'All'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [creatorFilter, setCreatorFilter] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedContentId || null
  );
  const [showCreateForm, setShowCreateForm] = useState(
    Boolean(initialOpenCreateForm)
  );

  // Create form state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState(
    categoryNames[0] || 'Academic Announcements'
  );
  const [newBrief, setNewBrief] = useState('');
  const [newTargetDate, setNewTargetDate] = useState(todayISODate());
  const [newAssignedUids, setNewAssignedUids] = useState<string[]>([
    profile.uid,
  ]);
  const [newInitialCopy, setNewInitialCopy] = useState('');
  const [creatingContent, setCreatingContent] = useState(false);

  // Selected content edit state
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editBrief, setEditBrief] = useState('');
  const [editTargetDate, setEditTargetDate] = useState('');
  const [editStatus, setEditStatus] = useState<ContentEntryStatus>('Draft');
  const [editAssignedUids, setEditAssignedUids] = useState<string[]>([]);
  const [savingMeta, setSavingMeta] = useState(false);

  // Google Docs state
  const [draftDocText, setDraftDocText] = useState('');
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [loadingDocEditor, setLoadingDocEditor] = useState(false);
  const [isEditingDoc, setIsEditingDoc] = useState(false);
  const [editedDocText, setEditedDocText] = useState('');
  const [confirmDocSaveOpen, setConfirmDocSaveOpen] = useState(false);
  const [savingDocEdit, setSavingDocEdit] = useState(false);

  // Drive upload & preview state
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [loadingPreviewIds, setLoadingPreviewIds] = useState<
    Record<string, boolean>
  >({});
  const [lightboxAsset, setLightboxAsset] =
    useState<DriveAssetReference | null>(null);

  // Archive confirm
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  // Feedback
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const effectiveFolderId =
    sharedDriveFolderId || drivePreference?.designatedFolderId || '';
  const effectiveFolderName =
    sharedDriveFolderName || drivePreference?.designatedFolderName || '';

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
    return activeContents.filter((item) => {
      if (scopeFilter === 'mine') {
        const isMine =
          item.ownerUid === profile.uid ||
          (item.assignedMemberUids || []).includes(profile.uid);
        if (!isMine) return false;
      }
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter)
        return false;
      if (creatorFilter !== 'All' && item.ownerUid !== creatorFilter)
        return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.ownerName.toLowerCase().includes(q) ||
          item.brief.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    activeContents,
    scopeFilter,
    statusFilter,
    categoryFilter,
    creatorFilter,
    searchTerm,
    profile.uid,
  ]);

  const selectedContent = useMemo(
    () => activeContents.find((c) => c.id === selectedId) || null,
    [activeContents, selectedId]
  );

  useEffect(() => {
    if (!selectedContent) return;
    setEditTitle(selectedContent.title);
    setEditCategory(selectedContent.category);
    setEditBrief(selectedContent.brief);
    setEditTargetDate(selectedContent.targetDate);
    setEditStatus(selectedContent.status);
    setEditAssignedUids(
      selectedContent.assignedMemberUids &&
        selectedContent.assignedMemberUids.length > 0
        ? selectedContent.assignedMemberUids
        : [selectedContent.ownerUid]
    );
    setDraftDocText('');
    setIsEditingDoc(false);
    setEditedDocText('');
    setSelectedImageFile(null);
    setActionError(null);
    setActionSuccess(null);
  }, [selectedContent?.id]);

  useEffect(() => {
    return () => {
      Object.values(previewUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previewUrls]);

  useEffect(() => {
    if (!selectedContent || !workspaceConnected) return;
    const token = getWorkspaceToken();
    if (!token) return;

    let cancelled = false;
    const toLoad = selectedContent.driveAssets.filter(
      (a) => !previewUrls[a.fileId] && !loadingPreviewIds[a.fileId]
    );
    if (toLoad.length === 0) return;

    toLoad.forEach(async (asset) => {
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
            'Google Drive authorization expired. Reconnect to view asset previews.'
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
  }, [
    selectedContent,
    workspaceConnected,
    getWorkspaceToken,
    previewUrls,
    loadingPreviewIds,
    onWorkspaceAuthExpired,
  ]);

  const ensureWorkspaceToken = async (): Promise<string | null> => {
    const existing = getWorkspaceToken();
    if (existing) return existing;
    return await onConnectWorkspace();
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      setActionError('Unable to copy link to clipboard.');
    }
  };

  const toggleUid = (
    uid: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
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
            'Google Docs authorization is required to generate the linked Google Doc.'
          );
        }
        const docRes = await createGoogleDocWithContent(token, {
          title: newTitle.trim(),
          writtenContent: newInitialCopy,
          folderId: effectiveFolderId || undefined,
        });
        docInfo = {
          googleDocId: docRes.documentId,
          googleDocUrl: docRes.documentUrl,
          googleDocTitle: docRes.title,
        };
      }

      const assignedUids =
        newAssignedUids.length > 0 ? newAssignedUids : [profile.uid];
      const assignedNames = users
        .filter((u) => assignedUids.includes(u.uid))
        .map((u) => u.fullName);

      const created = await createHeadContentEntry(profile, {
        title: newTitle,
        category: newCategory,
        brief: newBrief,
        targetDate: newTargetDate,
        assignedMemberUids: assignedUids,
        assignedMemberNames:
          assignedNames.length > 0 ? assignedNames : [profile.fullName],
        driveFolderId: effectiveFolderId,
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
          : 'Content entry created. Add a Google Doc and Drive graphics below.'
      );
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Docs session expired. Please reconnect and retry.'
        );
      }
      setActionError(
        err instanceof Error ? err.message : 'Unable to create content entry.'
      );
    } finally {
      setCreatingContent(false);
    }
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContent) return;
    setActionError(null);
    setActionSuccess(null);
    if (editTitle.trim().length < 2) {
      setActionError('Content Title must be at least 2 characters.');
      return;
    }

    const assignedUids =
      editAssignedUids.length > 0
        ? editAssignedUids
        : [selectedContent.ownerUid];
    const assignedNames = users
      .filter((u) => assignedUids.includes(u.uid))
      .map((u) => u.fullName);

    setSavingMeta(true);
    try {
      await updateHeadContentEntry(
        profile,
        selectedContent.id,
        {
          title: editTitle,
          category: editCategory,
          brief: editBrief,
          targetDate: editTargetDate,
          status: editStatus,
          assignedMemberUids: assignedUids,
          assignedMemberNames:
            assignedNames.length > 0
              ? assignedNames
              : [selectedContent.ownerName],
        },
        'Updated content metadata & assignment'
      );
      setActionSuccess('Content metadata, assignment, and status updated.');
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update content entry.'
      );
    } finally {
      setSavingMeta(false);
    }
  };

  const handleCreateGoogleDoc = async () => {
    if (!selectedContent) return;
    setActionError(null);
    setActionSuccess(null);
    setCreatingDoc(true);
    try {
      const token = await ensureWorkspaceToken();
      if (!token) {
        throw new Error('Authorize Google Docs first to create the document.');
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
          effectiveFolderId || selectedContent.driveFolderId || undefined,
      });

      await updateHeadContentEntry(
        profile,
        selectedContent.id,
        {
          googleDocId: docRes.documentId,
          googleDocUrl: docRes.documentUrl,
          googleDocTitle: docRes.title,
          driveFolderId: effectiveFolderId || selectedContent.driveFolderId,
        },
        'Linked Google Doc to content'
      );
      setDraftDocText('');
      setActionSuccess(`Created Google Doc "${docRes.title}".`);
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Docs session expired. Reconnect and try again.'
        );
      }
      setActionError(
        err instanceof Error ? err.message : 'Failed to create Google Doc.'
      );
    } finally {
      setCreatingDoc(false);
    }
  };

  const handleOpenDocEditor = async () => {
    if (!selectedContent?.googleDocId) return;
    setActionError(null);
    setLoadingDocEditor(true);
    try {
      const token = await ensureWorkspaceToken();
      if (!token) {
        throw new Error('Authorize Google Docs to load document text.');
      }
      const data = await readGoogleDocText(token, selectedContent.googleDocId);
      setEditedDocText(data.text);
      setIsEditingDoc(true);
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Docs session expired. Reconnect to edit.'
        );
      }
      setActionError(
        err instanceof Error ? err.message : 'Unable to read Google Doc.'
      );
    } finally {
      setLoadingDocEditor(false);
    }
  };

  const handleConfirmSaveDoc = async () => {
    if (!selectedContent?.googleDocId) return;
    setSavingDocEdit(true);
    setActionError(null);
    try {
      const token = await ensureWorkspaceToken();
      if (!token) throw new Error('Google Docs authorization required.');
      await updateGoogleDocText(
        token,
        selectedContent.googleDocId,
        editedDocText
      );
      setConfirmDocSaveOpen(false);
      setIsEditingDoc(false);
      setActionSuccess('Google Doc updated.');
    } catch (err: unknown) {
      setConfirmDocSaveOpen(false);
      setActionError(
        err instanceof Error ? err.message : 'Failed to update Google Doc.'
      );
    } finally {
      setSavingDocEdit(false);
    }
  };

  const handleUploadDriveImage = async () => {
    if (!selectedContent || !selectedImageFile) return;
    setActionError(null);
    setUploadingImage(true);
    try {
      const token = await ensureWorkspaceToken();
      if (!token) {
        throw new Error('Authorize Google Drive to upload image assets.');
      }

      const targetFolder =
        effectiveFolderId || selectedContent.driveFolderId || undefined;
      const uploaded = await uploadImageToDrive(
        token,
        selectedImageFile,
        targetFolder
      );
      const nextAssets = [...selectedContent.driveAssets, uploaded].slice(0, 20);
      await updateHeadContentEntry(
        profile,
        selectedContent.id,
        {
          driveAssets: nextAssets,
          driveFolderId: targetFolder || '',
        },
        'Uploaded Google Drive graphic'
      );
      try {
        const blobUrl = await fetchDriveImageBlobUrl(token, uploaded.fileId);
        setPreviewUrls((prev) => ({ ...prev, [uploaded.fileId]: blobUrl }));
      } catch {
        // Non-fatal
      }
      setSelectedImageFile(null);
      setActionSuccess(`Uploaded "${uploaded.name}" to Google Drive.`);
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Drive session expired. Reconnect and try uploading again.'
        );
      }
      setActionError(
        err instanceof Error ? err.message : 'Failed to upload Drive asset.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!selectedContent) return;
    setArchiving(true);
    try {
      await archiveOrRestoreContent(profile, selectedContent, true);
      setConfirmArchiveOpen(false);
      setSelectedId(null);
      setActionSuccess(
        'Content moved to Content Archive. Linked Google Docs and Drive files remain intact.'
      );
    } catch (err: unknown) {
      setConfirmArchiveOpen(false);
      setActionError(
        err instanceof Error ? err.message : 'Unable to archive content.'
      );
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Content Management
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Supervise all team content and create your own materials with Google Docs captions and Google Drive visuals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCreateForm((v) => !v);
            setActionError(null);
            setActionSuccess(null);
          }}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
        >
          {showCreateForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Create Content</span>
            </>
          )}
        </button>
      </div>

      {manualPublishReminder && (
        <div className="rounded-md border border-[#E7D8B0] bg-[#FCF7E8] px-4 py-2.5 text-xs text-[#6F4D02]">
          Manual Publishing Policy: Approved captions and graphics are posted manually to the official CAS Facebook page. Log actual publication links and engagement under Analytics &amp; Reports.
        </div>
      )}

      {/* Create Content Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateContent}
          className="space-y-4 rounded-lg border border-[#D5DED6] bg-white p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE2] pb-3">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Create Team or Personal Content
              </h2>
              <p className="text-xs text-[#5B665F]">
                Captions are stored in Google Docs; metadata and references stay in Firestore.
              </p>
            </div>
            {effectiveFolderName && (
              <span className="text-xs font-medium text-[#0F401D]">
                Drive Destination: {effectiveFolderName}
              </span>
            )}
          </div>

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
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
              >
                {categoryNames.map((cat) => (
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
                Description / Brief
              </label>
              <textarea
                rows={2}
                value={newBrief}
                onChange={(e) => setNewBrief(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Target Publication Date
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
              Assigned Member(s)
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-2.5">
              {users.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => toggleUid(u.uid, setNewAssignedUids)}
                  className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                    newAssignedUids.includes(u.uid)
                      ? 'border-[#0F401D] bg-[#0F401D] text-white'
                      : 'border-[#D5D4CB] bg-white text-[#424E46]'
                  }`}
                >
                  {u.fullName}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Initial Written Caption (Optional — creates Google Doc immediately)
            </label>
            <textarea
              rows={3}
              value={newInitialCopy}
              onChange={(e) => setNewInitialCopy(e.target.value)}
              placeholder="Write initial Facebook caption to create a Google Doc right away..."
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-md border border-[#D5D4CB] px-4 py-2 text-xs font-medium text-[#141D17]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingContent}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
            >
              {creatingContent ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FilePlus2 className="h-3.5 w-3.5" />
              )}
              <span>
                {newInitialCopy.trim()
                  ? 'Save & Create Google Doc'
                  : 'Save Content Entry'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="flex rounded-md border border-[#D5D4CB] bg-[#FAF9F5] p-0.5">
          <button
            type="button"
            onClick={() => setScopeFilter('all')}
            className={`flex-1 rounded px-2.5 py-1.5 text-xs font-medium ${
              scopeFilter === 'all'
                ? 'bg-[#0F401D] text-white'
                : 'text-[#424E46]'
            }`}
          >
            All Team
          </button>
          <button
            type="button"
            onClick={() => setScopeFilter('mine')}
            className={`flex-1 rounded px-2.5 py-1.5 text-xs font-medium ${
              scopeFilter === 'mine'
                ? 'bg-[#0F401D] text-white'
                : 'text-[#424E46]'
            }`}
          >
            My Content
          </button>
        </div>

        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#5B665F]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search content title, creator, or brief..."
            className="w-full rounded-md border border-[#D5D4CB] py-2 pr-3 pl-9 text-xs text-[#141D17]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'All' | ContentEntryStatus)
          }
          className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs text-[#141D17]"
        >
          <option value="All">All Statuses</option>
          {CONTENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs text-[#141D17]"
        >
          <option value="All">All Categories</option>
          {categoryNames.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={creatorFilter}
          onChange={(e) => setCreatorFilter(e.target.value)}
          className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs text-[#141D17]"
        >
          <option value="All">All Creators</option>
          {users.map((u) => (
            <option key={u.uid} value={u.uid}>
              {u.fullName}
            </option>
          ))}
        </select>
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Content List */}
        <div className="space-y-2.5 lg:col-span-5">
          {filteredContents.length === 0 ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-8 text-center">
              <FileText className="mx-auto h-7 w-7 text-[#9B9E9F]" />
              <p className="mt-2 text-sm font-medium text-[#141D17]">
                No content matches this filter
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
                        entry.status === 'Approved' ||
                        entry.status === 'Published'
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
                    Creator: <strong className="text-[#141D17]">{entry.ownerName}</strong> ·{' '}
                    {entry.category}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5B665F]">
                    Assigned:{' '}
                    {(entry.assignedMemberNames &&
                      entry.assignedMemberNames.join(', ')) ||
                      entry.ownerName}
                    {entry.targetDate ? ` · Target ${entry.targetDate}` : ''}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px]">
                    <span
                      className={
                        entry.googleDocUrl
                          ? 'font-medium text-[#0F401D]'
                          : 'text-[#5B665F]'
                      }
                    >
                      {entry.googleDocUrl ? 'Google Doc Linked' : 'No Google Doc'}
                    </span>
                    <span className="text-[#C4C2B7]">|</span>
                    <span className="font-mono tabular-nums text-[#424E46]">
                      {entry.driveAssets.length}{' '}
                      {entry.driveAssets.length === 1 ? 'Drive File' : 'Drive Files'}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Content Detail */}
        <div className="lg:col-span-7">
          {!selectedContent ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-[#D5D4CB] bg-white p-8 text-center">
              <FileText className="h-8 w-8 text-[#9B9E9F]" />
              <p className="mt-3 font-editorial text-lg font-semibold text-[#141D17]">
                Select a content entry
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#5B665F]">
                Inspect creator details, assign team members, edit the linked Google Doc, upload Drive graphics, or archive completed entries.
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

              {/* Metadata & Assignment Form */}
              <form
                onSubmit={handleSaveMetadata}
                className="space-y-4 border-b border-[#ECEAE2] pb-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-[#6B1422]">
                      Created by {selectedContent.ownerName} on{' '}
                      {formatFirestoreTimestamp(selectedContent.createdAt)}
                    </p>
                    <h2 className="mt-0.5 font-editorial text-xl font-semibold text-[#141D17]">
                      {selectedContent.title}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setConfirmArchiveOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs font-medium text-[#424E46] hover:bg-[#F3F2EC]"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>Archive</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#141D17]">
                      Content Title
                    </label>
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141D17]">
                      Category
                    </label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                    >
                      {Array.from(
                        new Set([...categoryNames, editCategory])
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-medium text-[#141D17]">
                      Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as ContentEntryStatus)
                      }
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                    >
                      {CONTENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#141D17]">
                      Target Publication Date
                    </label>
                    <input
                      type="date"
                      value={editTargetDate}
                      onChange={(e) => setEditTargetDate(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Brief / Notes
                  </label>
                  <textarea
                    rows={2}
                    value={editBrief}
                    onChange={(e) => setEditBrief(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Assigned Member(s)
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-2.5">
                    {users.map((u) => (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => toggleUid(u.uid, setEditAssignedUids)}
                        className={`rounded border px-2 py-1 text-[11px] font-medium ${
                          editAssignedUids.includes(u.uid)
                            ? 'border-[#0F401D] bg-[#0F401D] text-white'
                            : 'border-[#D5D4CB] bg-white text-[#424E46]'
                        }`}
                      >
                        {u.fullName}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingMeta}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {savingMeta && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Save Metadata &amp; Assignments</span>
                </button>
              </form>

              {/* Google Docs Section */}
              <section className="space-y-3 border-b border-[#ECEAE2] pb-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                      Written Copy (Google Docs)
                    </h3>
                    <p className="text-xs text-[#5B665F]">
                      Written captions live in Google Docs; Firestore holds only the document link and metadata.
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
                            {selectedContent.googleDocTitle ||
                              selectedContent.title}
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
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14]"
                          >
                            <span>Open in Google Docs</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy('doc', selectedContent.googleDocUrl)
                          }
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17]"
                        >
                          {copiedKey === 'doc' ? (
                            <Check className="h-3.5 w-3.5 text-[#0F401D]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {copiedKey === 'doc' ? 'Copied' : 'Copy Link'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleOpenDocEditor()}
                          disabled={loadingDocEditor}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-3 py-1.5 text-xs font-medium text-[#0F401D]"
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
                        <textarea
                          rows={7}
                          value={editedDocText}
                          onChange={(e) => setEditedDocText(e.target.value)}
                          className="w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsEditingDoc(false)}
                            className="rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs font-medium"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDocSaveOpen(true)}
                            className="rounded-md bg-[#0F401D] px-4 py-1.5 text-xs font-medium text-white"
                          >
                            Save to Google Doc
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4">
                    <textarea
                      rows={4}
                      value={draftDocText}
                      onChange={(e) => setDraftDocText(e.target.value)}
                      placeholder="Write caption copy here before creating the linked Google Doc..."
                      className="w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={creatingDoc}
                        onClick={() => void handleCreateGoogleDoc()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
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

              {/* Google Drive Assets Section */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                      Visual Assets (Google Drive)
                    </h3>
                    <p className="text-xs text-[#5B665F]">
                      JPG, JPEG, PNG, and WEBP uploads stored in Google Drive.
                    </p>
                  </div>
                  {(effectiveFolderId || selectedContent.driveFolderId) && (
                    <a
                      href={`https://drive.google.com/drive/folders/${
                        effectiveFolderId || selectedContent.driveFolderId
                      }`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Open Folder</span>
                    </a>
                  )}
                </div>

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
                    onClick={() => void handleUploadDriveImage()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-md bg-[#6B1422] px-4 py-2 text-xs font-medium text-white hover:bg-[#520F1A] disabled:opacity-50"
                  >
                    {uploadingImage ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>Upload to Drive</span>
                  </button>
                </div>

                {selectedContent.driveAssets.length === 0 ? (
                  <p className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] px-4 py-4 text-center text-xs text-[#5B665F]">
                    No Google Drive visual assets attached yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {selectedContent.driveAssets.map((asset) => {
                      const blobUrl = previewUrls[asset.fileId];
                      const isLoading = loadingPreviewIds[asset.fileId];
                      const safeUrl = toSafeHttpsUrl(asset.url);
                      return (
                        <div
                          key={asset.fileId}
                          className="overflow-hidden rounded-lg border border-[#E4E2D8] bg-white"
                        >
                          <div className="flex h-36 items-center justify-center bg-[#F3F2EC]">
                            {blobUrl ? (
                              <img
                                src={blobUrl}
                                alt={asset.name}
                                className="h-full w-full object-cover"
                              />
                            ) : isLoading ? (
                              <Loader2 className="h-5 w-5 animate-spin text-[#0F401D]" />
                            ) : (
                              <div className="flex flex-col items-center text-xs text-[#5B665F]">
                                <ImageIcon className="h-6 w-6 text-[#9B9E9F]" />
                                <span className="mt-1">
                                  {workspaceConnected
                                    ? 'Preview unavailable'
                                    : 'Connect Drive for preview'}
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="space-y-2 p-3">
                            <p className="truncate text-xs font-semibold text-[#141D17]">
                              {asset.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              {blobUrl && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxAsset(asset)}
                                  className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] px-2 py-1 text-[11px]"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>Preview</span>
                                </button>
                              )}
                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] px-2 py-1 text-[11px] text-[#0F401D]"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Drive</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopy(asset.fileId, asset.url)
                                }
                                className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] px-2 py-1 text-[11px]"
                              >
                                <Copy className="h-3 w-3" />
                                <span>
                                  {copiedKey === asset.fileId ? 'Copied' : 'Copy'}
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

      {/* Lightbox */}
      {lightboxAsset && previewUrls[lightboxAsset.fileId] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-lg bg-white p-3">
            <div className="mb-2 flex items-center justify-between gap-4 px-1">
              <p className="truncate text-xs font-semibold text-[#141D17]">
                {lightboxAsset.name}
              </p>
              <button
                type="button"
                onClick={() => setLightboxAsset(null)}
                className="rounded p-1 hover:bg-[#F3F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewUrls[lightboxAsset.fileId]}
              alt={lightboxAsset.name}
              className="max-h-[75vh] w-auto rounded object-contain"
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDocSaveOpen}
        title="Update Google Doc?"
        description="This saves your edited written copy directly into the linked Google Doc."
        confirmLabel="Save to Google Doc"
        busy={savingDocEdit}
        onConfirm={() => void handleConfirmSaveDoc()}
        onCancel={() => setConfirmDocSaveOpen(false)}
      />

      <ConfirmDialog
        open={confirmArchiveOpen}
        title="Archive this content entry?"
        description={`Move "${selectedContent?.title || ''}" to Content Archive? Linked Google Docs and Google Drive files will NOT be deleted.`}
        confirmLabel="Archive Content"
        busy={archiving}
        onConfirm={() => void handleConfirmArchive()}
        onCancel={() => setConfirmArchiveOpen(false)}
      />
    </div>
  );
};
