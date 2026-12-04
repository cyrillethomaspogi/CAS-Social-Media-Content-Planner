import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DriveFolderReminderModal } from '../components/DriveFolderReminderModal';
import { UserProfile } from '../services/firebaseClient';
import {
  ContentEntryStatus,
  todayISODate,
  validateGoogleDriveFolderUrl,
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
  manualPublishReminder?: boolean;
  initialSelectedContentId?: string | null;
  initialOpenCreateForm?: boolean;
  onClearInitialTriggers?: () => void;
  seriesLinkByContentId?: Record<
    string,
    { seriesName: string; episodeNumber: number; status: string }
  >;
  onOpenSeries?: () => void;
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

function validateOptionalGoogleDocUrl(raw: string): {
  valid: boolean;
  url: string;
  docId: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, url: '', docId: '' };
  }
  if (!trimmed.startsWith('https://docs.google.com/')) {
    return {
      valid: false,
      url: '',
      docId: '',
      error:
        'Document link must start with https://docs.google.com/ or be left blank.',
    };
  }
  const match = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return {
    valid: true,
    url: trimmed.slice(0, 2048),
    docId: match?.[1] ? match[1].slice(0, 256) : '',
  };
}

export const HeadContentModule: React.FC<HeadContentModuleProps> = ({
  profile,
  contents,
  users,
  categoryNames,
  manualPublishReminder = true,
  initialSelectedContentId,
  initialOpenCreateForm,
  onClearInitialTriggers,
  seriesLinkByContentId,
  onOpenSeries,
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
  const [newDocUrl, setNewDocUrl] = useState('');
  const [creatingContent, setCreatingContent] = useState(false);
  const [driveReminderOpen, setDriveReminderOpen] = useState(false);
  const [pendingCreatePayload, setPendingCreatePayload] = useState<{
    title: string;
    category: string;
    brief: string;
    targetDate: string;
    assignedMemberUids: string[];
    assignedMemberNames: string[];
    googleDocId: string;
    googleDocUrl: string;
    googleDocTitle: string;
  } | null>(null);

  // Selected content edit state
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editBrief, setEditBrief] = useState('');
  const [editTargetDate, setEditTargetDate] = useState('');
  const [editStatus, setEditStatus] = useState<ContentEntryStatus>('Draft');
  const [editAssignedUids, setEditAssignedUids] = useState<string[]>([]);
  const [savingMeta, setSavingMeta] = useState(false);

  // Document link & Drive folder link editor state
  const [docUrlInput, setDocUrlInput] = useState('');
  const [docTitleInput, setDocTitleInput] = useState('');
  const [savingDocLink, setSavingDocLink] = useState(false);
  const [driveFolderUrlInput, setDriveFolderUrlInput] = useState('');
  const [savingDriveFolderLink, setSavingDriveFolderLink] = useState(false);

  // Archive confirm
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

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
    setDocUrlInput(selectedContent.googleDocUrl || '');
    setDocTitleInput(selectedContent.googleDocTitle || '');
    setDriveFolderUrlInput(selectedContent.driveFolderUrl || '');
    setActionError(null);
    setActionSuccess(null);
  }, [selectedContent?.id, selectedContent?.driveFolderUrl]);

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

  const handleCreateContent = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    if (newTitle.trim().length < 2) {
      setActionError('Content Title must be at least 2 characters.');
      return;
    }

    const docCheck = validateOptionalGoogleDocUrl(newDocUrl);
    if (!docCheck.valid) {
      setActionError(docCheck.error || 'Invalid document URL.');
      return;
    }

    const assignedUids =
      newAssignedUids.length > 0 ? newAssignedUids : [profile.uid];
    const assignedNames = users
      .filter((u) => assignedUids.includes(u.uid))
      .map((u) => u.fullName);

    setPendingCreatePayload({
      title: newTitle.trim(),
      category: newCategory,
      brief: newBrief,
      targetDate: newTargetDate,
      assignedMemberUids: assignedUids,
      assignedMemberNames:
        assignedNames.length > 0 ? assignedNames : [profile.fullName],
      googleDocId: docCheck.docId,
      googleDocUrl: docCheck.url,
      googleDocTitle: docCheck.url ? newTitle.trim() : '',
    });
    setDriveReminderOpen(true);
  };

  const commitCreateContent = async (
    driveFolderUrl: string,
    driveFolderId: string
  ) => {
    if (!pendingCreatePayload) return;
    setCreatingContent(true);
    setActionError(null);
    try {
      const created = await createHeadContentEntry(profile, {
        ...pendingCreatePayload,
        driveFolderId,
        driveFolderUrl,
      });

      setNewTitle('');
      setNewBrief('');
      setNewDocUrl('');
      setNewTargetDate(todayISODate());
      setPendingCreatePayload(null);
      setDriveReminderOpen(false);
      setShowCreateForm(false);
      setSelectedId(created.id);
      setActionSuccess(
        driveFolderUrl
          ? 'Content entry and Google Drive folder link saved to Firestore.'
          : 'Content entry created and saved to Firestore.'
      );
    } catch (err: unknown) {
      setDriveReminderOpen(false);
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

  const handleSaveDocumentLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContent) return;
    setActionError(null);
    setActionSuccess(null);

    const docCheck = validateOptionalGoogleDocUrl(docUrlInput);
    if (!docCheck.valid) {
      setActionError(docCheck.error || 'Invalid document URL.');
      return;
    }

    setSavingDocLink(true);
    try {
      await updateHeadContentEntry(
        profile,
        selectedContent.id,
        {
          googleDocId: docCheck.docId,
          googleDocUrl: docCheck.url,
          googleDocTitle: docCheck.url
            ? docTitleInput.trim() || selectedContent.title
            : '',
        },
        docCheck.url ? 'Updated document reference link' : 'Cleared document reference link'
      );
      setActionSuccess(
        docCheck.url
          ? 'Document reference link saved.'
          : 'Document reference link cleared.'
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save document link.'
      );
    } finally {
      setSavingDocLink(false);
    }
  };

  const handleSaveDriveFolderLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContent) return;
    setActionError(null);
    setActionSuccess(null);

    const folderCheck = validateGoogleDriveFolderUrl(driveFolderUrlInput);
    if (!folderCheck.valid) {
      setActionError(folderCheck.error || 'Invalid Google Drive folder URL.');
      return;
    }

    setSavingDriveFolderLink(true);
    try {
      await updateHeadContentEntry(
        profile,
        selectedContent.id,
        {
          driveFolderId: folderCheck.folderId,
          driveFolderUrl: folderCheck.url,
        },
        folderCheck.url
          ? 'Updated Google Drive folder link'
          : 'Cleared Google Drive folder link'
      );
      setActionSuccess(
        folderCheck.url
          ? 'Google Drive folder link saved.'
          : 'Google Drive folder link cleared.'
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to save Google Drive folder link.'
      );
    } finally {
      setSavingDriveFolderLink(false);
    }
  };

  const handleRemoveAssetReference = async (fileId: string) => {
    if (!selectedContent) return;
    setActionError(null);
    try {
      const remaining = selectedContent.driveAssets.filter(
        (asset) => asset.fileId !== fileId
      );
      await updateHeadContentEntry(
        profile,
        selectedContent.id,
        { driveAssets: remaining },
        'Removed attached asset reference'
      );
      setActionSuccess('Asset reference removed from content entry.');
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to remove asset reference.'
      );
    }
  };

  const handleConfirmArchive = async () => {
    if (!selectedContent) return;
    setArchiving(true);
    try {
      await archiveOrRestoreContent(profile, selectedContent, true);
      setConfirmArchiveOpen(false);
      setSelectedId(null);
      setActionSuccess('Content moved to Content Archive.');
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
            Supervise all team content entries, coordinate assignments, manage briefs and draft links, and track approval stages.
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
          <div className="border-b border-[#ECEAE2] pb-3">
            <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
              Create Team or Personal Content
            </h2>
            <p className="text-xs text-[#5B665F]">
              Store content details, assignments, brief notes, and an optional external document link in Firestore.
            </p>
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
                Description / Caption Brief
              </label>
              <textarea
                rows={3}
                value={newBrief}
                onChange={(e) => setNewBrief(e.target.value)}
                placeholder="Write the content brief, key message, or draft caption notes..."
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
              External Document Link (Optional)
            </label>
            <input
              type="url"
              value={newDocUrl}
              onChange={(e) => setNewDocUrl(e.target.value)}
              placeholder="https://docs.google.com/document/d/..."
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
              <span>Save Content Entry</span>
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
                    Creator:{' '}
                    <strong className="text-[#141D17]">{entry.ownerName}</strong>{' '}
                    · {entry.category}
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
                      {entry.googleDocUrl ? 'Document Linked' : 'No External Doc'}
                    </span>
                    <span className="text-[#C4C2B7]">|</span>
                    <span
                      className={
                        entry.driveFolderUrl
                          ? 'font-medium text-[#0F401D]'
                          : 'text-[#5B665F]'
                      }
                    >
                      {entry.driveFolderUrl
                        ? 'Drive Folder Linked'
                        : 'No Drive Folder'}
                    </span>
                    <span className="text-[#C4C2B7]">|</span>
                    <span className="font-mono tabular-nums text-[#424E46]">
                      {entry.driveAssets.length}{' '}
                      {entry.driveAssets.length === 1
                        ? 'Attachment'
                        : 'Attachments'}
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
                Inspect creator details, assign team members, attach external document links, or archive completed entries.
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
                    {seriesLinkByContentId?.[selectedContent.id] && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#0F401D]">
                        <span className="inline-flex items-center gap-1.5 rounded border border-[#C7DEC9] bg-[#F2F7F3] px-2 py-0.5 font-medium">
                          <Layers className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Part of Series:{' '}
                            {seriesLinkByContentId[selectedContent.id].seriesName}{' '}
                            · Ep.{' '}
                            {
                              seriesLinkByContentId[selectedContent.id]
                                .episodeNumber
                            }
                          </span>
                        </span>
                        {onOpenSeries && (
                          <button
                            type="button"
                            onClick={onOpenSeries}
                            className="font-semibold text-[#0F401D] underline hover:text-[#0A2E14]"
                          >
                            Open Series Manager
                          </button>
                        )}
                      </div>
                    )}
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
                    Brief / Caption Notes
                  </label>
                  <textarea
                    rows={3}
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

              {/* Linked Document Reference */}
              <section className="space-y-3 border-b border-[#ECEAE2] pb-6">
                <div>
                  <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                    Document Reference Link
                  </h3>
                  <p className="text-xs text-[#5B665F]">
                    Attach or update a shared Google Docs draft URL for team reference.
                  </p>
                </div>

                {selectedContent.googleDocUrl && (
                  <div className="flex flex-col gap-3 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-5 w-5 shrink-0 text-[#0F401D]" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#141D17]">
                          {selectedContent.googleDocTitle ||
                            selectedContent.title}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[#5B665F]">
                          {selectedContent.googleDocUrl}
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
                          <span>Open Document</span>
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
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleSaveDocumentLink}
                  className="space-y-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-[#141D17]">
                        Document Label (Optional)
                      </label>
                      <input
                        type="text"
                        value={docTitleInput}
                        onChange={(e) => setDocTitleInput(e.target.value)}
                        placeholder={selectedContent.title}
                        className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#141D17]">
                        Google Docs URL
                      </label>
                      <input
                        type="url"
                        value={docUrlInput}
                        onChange={(e) => setDocUrlInput(e.target.value)}
                        placeholder="https://docs.google.com/document/d/..."
                        className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingDocLink}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5] disabled:opacity-60"
                    >
                      {savingDocLink ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      <span>Save Document Link</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Google Drive Folder for Photos & Captured Materials */}
              <section className="space-y-3 border-b border-[#ECEAE2] pb-6">
                <div>
                  <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                    Google Drive Folder (Photos &amp; Materials)
                  </h3>
                  <p className="text-xs text-[#5B665F]">
                    Attach or share the Google Drive folder URL for photos and captured event/content materials.
                  </p>
                </div>

                {selectedContent.driveFolderUrl && (
                  <div className="flex flex-col gap-3 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FolderOpen className="h-5 w-5 shrink-0 text-[#0F401D]" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#141D17]">
                          {selectedContent.title} — Media Folder
                        </p>
                        <p className="truncate font-mono text-[11px] text-[#5B665F]">
                          {selectedContent.driveFolderUrl}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {toSafeHttpsUrl(selectedContent.driveFolderUrl) && (
                        <a
                          href={toSafeHttpsUrl(selectedContent.driveFolderUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
                        >
                          <span>Open Drive Folder</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            'driveFolder',
                            selectedContent.driveFolderUrl || ''
                          )
                        }
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] whitespace-nowrap"
                      >
                        {copiedKey === 'driveFolder' ? (
                          <Check className="h-3.5 w-3.5 text-[#0F401D]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedKey === 'driveFolder'
                            ? 'Copied for GC!'
                            : 'Copy Link for GC'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleSaveDriveFolderLink}
                  className="space-y-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4"
                >
                  <div>
                    <label className="block text-[11px] font-medium text-[#141D17]">
                      Google Drive Folder URL
                    </label>
                    <input
                      type="url"
                      value={driveFolderUrlInput}
                      onChange={(e) => setDriveFolderUrlInput(e.target.value)}
                      placeholder="https://drive.google.com/drive/folders/..."
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingDriveFolderLink}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5] disabled:opacity-60"
                    >
                      {savingDriveFolderLink ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderOpen className="h-3.5 w-3.5" />
                      )}
                      <span>Save Folder Link</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Attached Visual Assets */}
              <section className="space-y-3">
                <div>
                  <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                    Attached Visual References ({selectedContent.driveAssets.length})
                  </h3>
                  <p className="text-xs text-[#5B665F]">
                    External asset links saved on this content record.
                  </p>
                </div>

                {selectedContent.driveAssets.length === 0 ? (
                  <p className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] px-4 py-4 text-center text-xs text-[#5B665F]">
                    No visual asset links attached to this content entry.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedContent.driveAssets.map((asset) => {
                      const safeUrl = toSafeHttpsUrl(asset.url);
                      return (
                        <div
                          key={asset.fileId}
                          className="space-y-2 rounded-lg border border-[#E4E2D8] bg-[#FAF9F5] p-3"
                        >
                          <div className="flex items-center gap-2">
                            <ImageIcon className="h-4 w-4 shrink-0 text-[#5B665F]" />
                            <p className="truncate text-xs font-semibold text-[#141D17]">
                              {asset.name}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F401D]"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Open</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(asset.fileId, asset.url)
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] bg-white px-2.5 py-1 text-[11px]"
                            >
                              <Copy className="h-3 w-3" />
                              <span>
                                {copiedKey === asset.fileId ? 'Copied' : 'Copy'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleRemoveAssetReference(asset.fileId)
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#E6C4C8] bg-white px-2.5 py-1 text-[11px] text-[#6B1422]"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Remove</span>
                            </button>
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

      <ConfirmDialog
        open={confirmArchiveOpen}
        title="Archive this content entry?"
        description={`Move "${selectedContent?.title || ''}" to Content Archive?`}
        confirmLabel="Archive Content"
        busy={archiving}
        onConfirm={() => void handleConfirmArchive()}
        onCancel={() => setConfirmArchiveOpen(false)}
      />

      <DriveFolderReminderModal
        open={driveReminderOpen}
        contentTitle={pendingCreatePayload?.title || newTitle}
        busy={creatingContent}
        onSaveLink={(url, folderId) => commitCreateContent(url, folderId)}
        onSkip={() => commitCreateContent('', '')}
        onCancel={() => {
          setDriveReminderOpen(false);
          setPendingCreatePayload(null);
        }}
      />
    </div>
  );
};
