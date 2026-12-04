import React, { useEffect, useMemo, useState } from 'react';
import {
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
  Send,
  X,
} from 'lucide-react';
import { DriveFolderReminderModal } from '../components/DriveFolderReminderModal';
import { UserProfile } from '../services/firebaseClient';
import {
  CAS_CONTENT_CATEGORIES,
  ContentEntryDoc,
  ContentEntryStatus,
  createContentEntry,
  todayISODate,
  updateContentEntry,
  validateGoogleDriveFolderUrl,
} from '../services/memberFirestore';

interface MemberContentModuleProps {
  profile: UserProfile;
  contents: ContentEntryDoc[];
  initialSelectedContentId?: string | null;
  initialOpenCreateForm?: boolean;
  onClearInitialTriggers?: () => void;
  seriesLinkByContentId?: Record<
    string,
    { seriesName: string; episodeNumber: number; status: string }
  >;
  onOpenSeries?: () => void;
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

export const MemberContentModule: React.FC<MemberContentModuleProps> = ({
  profile,
  contents,
  initialSelectedContentId,
  initialOpenCreateForm,
  onClearInitialTriggers,
  seriesLinkByContentId,
  onOpenSeries,
}) => {
  const [filter, setFilter] = useState<ContentFilter>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedContentId || null
  );
  const [showCreateForm, setShowCreateForm] = useState(
    Boolean(initialOpenCreateForm)
  );

  // New content form state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>(
    CAS_CONTENT_CATEGORIES[0]
  );
  const [newBrief, setNewBrief] = useState('');
  const [newTargetDate, setNewTargetDate] = useState(todayISODate());
  const [newDocUrl, setNewDocUrl] = useState('');
  const [creatingContent, setCreatingContent] = useState(false);
  const [driveReminderOpen, setDriveReminderOpen] = useState(false);
  const [pendingCreatePayload, setPendingCreatePayload] = useState<{
    title: string;
    category: string;
    brief: string;
    targetDate: string;
    googleDocId: string;
    googleDocUrl: string;
    googleDocTitle: string;
  } | null>(null);

  // Selected content workspace state
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>(
    CAS_CONTENT_CATEGORIES[0]
  );
  const [editBrief, setEditBrief] = useState('');
  const [editTargetDate, setEditTargetDate] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  // Document link & Drive folder link state
  const [docUrlInput, setDocUrlInput] = useState('');
  const [docTitleInput, setDocTitleInput] = useState('');
  const [savingDocLink, setSavingDocLink] = useState(false);
  const [driveFolderUrlInput, setDriveFolderUrlInput] = useState('');
  const [savingDriveFolderLink, setSavingDriveFolderLink] = useState(false);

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
    setDocUrlInput(selectedContent.googleDocUrl || '');
    setDocTitleInput(selectedContent.googleDocTitle || '');
    setDriveFolderUrlInput(selectedContent.driveFolderUrl || '');
    setActionError(null);
    setActionSuccess(null);
  }, [selectedContent?.id, selectedContent?.driveFolderUrl]);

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

    setPendingCreatePayload({
      title: newTitle.trim(),
      category: newCategory,
      brief: newBrief,
      targetDate: newTargetDate,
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
      const created = await createContentEntry(profile, {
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
          ? 'Content entry and Google Drive folder link saved.'
          : 'Content entry saved.'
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

  const handleSaveDocLink = async (e: React.FormEvent) => {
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
      await updateContentEntry(selectedContent.id, {
        googleDocId: docCheck.docId,
        googleDocUrl: docCheck.url,
        googleDocTitle: docCheck.url
          ? docTitleInput.trim() || selectedContent.title
          : '',
      });
      setActionSuccess(
        docCheck.url
          ? 'Document reference link saved.'
          : 'Document reference link cleared.'
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update document link.'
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
      await updateContentEntry(selectedContent.id, {
        driveFolderId: folderCheck.folderId,
        driveFolderUrl: folderCheck.url,
      });
      setActionSuccess(
        folderCheck.url
          ? 'Google Drive folder link saved.'
          : 'Google Drive folder link cleared.'
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to update Google Drive folder link.'
      );
    } finally {
      setSavingDriveFolderLink(false);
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
            Create content entries, write brief and caption notes, attach external draft links, and submit for Team Head review.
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
          <div className="border-b border-[#ECEAE2] pb-3">
            <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
              New Content Entry
            </h2>
            <p className="text-xs text-[#5B665F]">
              Save your content metadata, brief notes, and optional document link directly in CAS Content Hub.
            </p>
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
                Content Brief or Draft Caption Notes
              </label>
              <textarea
                rows={3}
                value={newBrief}
                onChange={(e) => setNewBrief(e.target.value)}
                placeholder="Write your overview, key message, or draft caption notes..."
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
              <span>Save Content Entry</span>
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
                      {entry.googleDocUrl ? 'Document Linked' : 'No External Doc'}
                    </span>
                    <span className="text-[#C4C2B7]" aria-hidden="true">
                      |
                    </span>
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
                    <span className="text-[#C4C2B7]" aria-hidden="true">
                      |
                    </span>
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

        {/* Right Column: Selected Content Workspace */}
        <div className="lg:col-span-7">
          {!selectedContent ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-[#D5D4CB] bg-white p-8 text-center">
              <FileText className="h-8 w-8 text-[#9B9E9F]" />
              <p className="mt-3 font-editorial text-lg font-semibold text-[#141D17]">
                Select a content entry
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#5B665F]">
                Choose an entry from the list to update its brief and caption notes, link an external draft, or submit it for review.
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
                    This content entry is marked{' '}
                    <strong>{selectedContent.status}</strong>. Metadata and status are locked by workflow policy.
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
                      Brief / Caption Notes
                    </label>
                    <textarea
                      rows={3}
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
                    {savingMeta && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Save Details</span>
                  </button>
                )}
              </form>

              {/* Document Reference Link Section */}
              <section className="space-y-3 border-b border-[#ECEAE2] pb-6">
                <div>
                  <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                    Document Reference Link
                  </h3>
                  <p className="text-xs text-[#5B665F]">
                    Attach a shared Google Docs draft link for Team Head review.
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
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
                        >
                          <span>Open Document</span>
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
                          {copiedKey === 'doc' ? 'Copied' : 'Copy Link'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {!isLocked && (
                  <form
                    onSubmit={handleSaveDocLink}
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
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5] disabled:opacity-60"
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
                )}
              </section>

              {/* Google Drive Folder for Photos & Captured Materials */}
              <section className="space-y-3 border-b border-[#ECEAE2] pb-6">
                <div>
                  <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                    Google Drive Folder (Photos &amp; Materials)
                  </h3>
                  <p className="text-xs text-[#5B665F]">
                    Save the Google Drive folder link for photos and captured materials so the team can open or copy it to the group chat (GC).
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
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
                        >
                          <span>Open Drive Folder</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyLink(
                            'driveFolder',
                            selectedContent.driveFolderUrl || ''
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5] whitespace-nowrap"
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

                {!isLocked && (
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
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5] disabled:opacity-60"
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
                )}
              </section>

              {/* Attached Visual References */}
              <section className="space-y-3">
                <div>
                  <h3 className="font-editorial text-base font-semibold text-[#141D17]">
                    Attached Visual References ({selectedContent.driveAssets.length})
                  </h3>
                  <p className="text-xs text-[#5B665F]">
                    Saved visual asset links attached to this content record.
                  </p>
                </div>

                {selectedContent.driveAssets.length === 0 ? (
                  <p className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] px-4 py-5 text-center text-xs text-[#5B665F]">
                    No visual asset links attached to this content yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedContent.driveAssets.map((asset) => {
                      const safeUrl = toSafeHttpsUrl(asset.url);
                      return (
                        <div
                          key={asset.fileId}
                          className="space-y-2.5 rounded-lg border border-[#E4E2D8] bg-[#FAF9F5] p-3.5"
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
                                className="inline-flex items-center gap-1 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-2.5 py-1 text-[11px] font-medium text-[#0F401D] hover:bg-[#E6ECE5]"
                              >
                                <span>Open Link</span>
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
                                  : 'Copy Link'}
                              </span>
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
