import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRightCircle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Lightbulb,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { UserProfile } from '../services/firebaseClient';
import {
  createContentIdea,
  IdeaStatus,
  todayISODate,
} from '../services/memberFirestore';
import {
  convertIdeaAsTeamHead,
  deleteIdeaDoc,
  HeadIdeaDoc,
  IdeaDiscussionNote,
  ManagedUserProfile,
  updateHeadIdea,
} from '../services/teamHeadFirestore';

interface HeadIdeasModuleProps {
  profile: UserProfile;
  ideas: HeadIdeaDoc[];
  users: ManagedUserProfile[];
  categoryNames: string[];
  sharedDriveFolderId?: string;
  initialOpenSubmit?: boolean;
  onClearInitialSubmit?: () => void;
  onIdeaConverted: (contentId: string) => void;
}

const IDEA_STATUSES: IdeaStatus[] = [
  'New Idea',
  'For Discussion',
  'Shortlisted',
  'Approved for Planning',
  'Converted to Content',
  'Archived',
];

export const HeadIdeasModule: React.FC<HeadIdeasModuleProps> = ({
  profile,
  ideas,
  users,
  categoryNames,
  sharedDriveFolderId,
  initialOpenSubmit,
  onClearInitialSubmit,
  onIdeaConverted,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | IdeaStatus>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(
    Boolean(initialOpenSubmit)
  );
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(null);

  // Create form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [suggestedCategory, setSuggestedCategory] = useState(
    categoryNames[0] || 'Academic Announcements'
  );
  const [referenceLink, setReferenceLink] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit / Discussion / Convert state
  const [editingMode, setEditingMode] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editReference, setEditReference] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [assignUids, setAssignUids] = useState<string[]>([]);

  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HeadIdeaDoc | null>(null);

  useEffect(() => {
    if (initialOpenSubmit) {
      setShowCreateForm(true);
      onClearInitialSubmit?.();
    }
  }, [initialOpenSubmit, onClearInitialSubmit]);

  const filteredIdeas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return ideas.filter((idea) => {
      if (statusFilter === 'All') {
        if (idea.status === 'Archived') return false;
      } else if (idea.status !== statusFilter) {
        return false;
      }
      if (q) {
        return (
          idea.title.toLowerCase().includes(q) ||
          idea.description.toLowerCase().includes(q) ||
          idea.authorName.toLowerCase().includes(q) ||
          idea.suggestedCategory.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [ideas, statusFilter, searchTerm]);

  const selectedIdea = useMemo(
    () => ideas.find((i) => i.id === selectedIdeaId) || null,
    [ideas, selectedIdeaId]
  );

  useEffect(() => {
    if (!selectedIdea) return;
    setEditingMode(false);
    setEditTitle(selectedIdea.title);
    setEditDescription(selectedIdea.description);
    setEditCategory(selectedIdea.suggestedCategory);
    setEditReference(selectedIdea.referenceLink);
    setAssignUids([selectedIdea.authorUid]);
    setNoteInput('');
  }, [selectedIdea?.id]);

  const handleCreateIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (title.trim().length < 2 || description.trim().length < 2) {
      setErrorMsg('Please provide both an idea title and a description.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createContentIdea(profile, {
        title,
        description,
        suggestedCategory,
        referenceLink,
        dateSubmitted: todayISODate(),
      });
      setTitle('');
      setDescription('');
      setReferenceLink('');
      setShowCreateForm(false);
      setSelectedIdeaId(created.id);
      setSuccessMsg('Idea submitted to the CAS Content Ideas board.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit idea.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIdea) return;
    setBusyAction(true);
    setErrorMsg(null);
    try {
      await updateHeadIdea(
        profile,
        selectedIdea.id,
        {
          title: editTitle,
          description: editDescription,
          suggestedCategory: editCategory,
          referenceLink: editReference,
        },
        'Edited content idea'
      );
      setEditingMode(false);
      setSuccessMsg('Idea updated.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update idea.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleStatusChange = async (idea: HeadIdeaDoc, nextStatus: IdeaStatus) => {
    setBusyAction(true);
    setErrorMsg(null);
    try {
      await updateHeadIdea(
        profile,
        idea.id,
        { status: nextStatus },
        `Updated idea status to ${nextStatus}`
      );
      setSuccessMsg(`Idea moved to "${nextStatus}".`);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update idea status.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddDiscussionNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIdea || !noteInput.trim()) return;
    setBusyAction(true);
    setErrorMsg(null);
    const nextNote: IdeaDiscussionNote = {
      id: `note_${Date.now()}`,
      authorUid: profile.uid,
      authorName: profile.fullName,
      text: noteInput.trim().slice(0, 1000),
      createdAt: new Date().toISOString(),
    };
    const nextNotes = [...(selectedIdea.discussionNotes || []), nextNote].slice(
      -40
    );
    try {
      await updateHeadIdea(
        profile,
        selectedIdea.id,
        { discussionNotes: nextNotes },
        'Added idea discussion note'
      );
      setNoteInput('');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to add discussion note.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleConvert = async () => {
    if (!selectedIdea) return;
    setBusyAction(true);
    setErrorMsg(null);
    try {
      const assignedNames = users
        .filter((u) => assignUids.includes(u.uid))
        .map((u) => u.fullName);
      const contentId = await convertIdeaAsTeamHead(profile, selectedIdea, {
        driveFolderId: sharedDriveFolderId || '',
        assignedMemberUids:
          assignUids.length > 0 ? assignUids : [selectedIdea.authorUid],
        assignedMemberNames:
          assignedNames.length > 0 ? assignedNames : [selectedIdea.authorName],
      });
      onIdeaConverted(contentId);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to convert idea into content.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteIdea = async () => {
    if (!deleteTarget) return;
    setBusyAction(true);
    try {
      await deleteIdeaDoc(profile, deleteTarget);
      if (selectedIdeaId === deleteTarget.id) setSelectedIdeaId(null);
      setDeleteTarget(null);
      setSuccessMsg('Idea permanently deleted.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete idea.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Content Ideas Management
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Review, shortlist, discuss, and convert CAS content ideas into planned content without auto-generating Google Docs prematurely.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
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
              <span>Submit Idea</span>
            </>
          )}
        </button>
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

      {/* Submit Idea Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateIdea}
          className="space-y-4 rounded-lg border border-[#D5DED6] bg-white p-6"
        >
          <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
            New Content Idea
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Idea Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Suggested Category
              </label>
              <select
                value={suggestedCategory}
                onChange={(e) => setSuggestedCategory(e.target.value)}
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

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Description &amp; Concept
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Reference Link (Optional)
            </label>
            <input
              type="url"
              value={referenceLink}
              onChange={(e) => setReferenceLink(e.target.value)}
              placeholder="https://..."
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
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
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Idea</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...IDEA_STATUSES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                statusFilter === st
                  ? 'border-[#0F401D] bg-[#0F401D] text-white'
                  : 'border-[#E4E2D8] bg-white text-[#424E46] hover:bg-[#F3F2EC]'
              }`}
            >
              {st === 'All' ? 'Active Ideas' : st}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#5B665F]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search ideas or authors..."
            className="w-full rounded-md border border-[#D5D4CB] bg-white py-2 pr-3 pl-9 text-xs text-[#141D17]"
          />
        </div>
      </div>

      {/* Split Panel: Ideas List + Detail/Discussion */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-5">
          {filteredIdeas.length === 0 ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-8 text-center">
              <Lightbulb className="mx-auto h-7 w-7 text-[#9B9E9F]" />
              <p className="mt-2 text-sm font-medium text-[#141D17]">
                No ideas in this view
              </p>
            </div>
          ) : (
            filteredIdeas.map((idea) => {
              const active = idea.id === selectedIdeaId;
              return (
                <button
                  key={idea.id}
                  type="button"
                  onClick={() => setSelectedIdeaId(idea.id)}
                  className={`w-full rounded-lg border p-4 text-left transition-colors ${
                    active
                      ? 'border-[#0F401D] bg-[#F2F7F3]'
                      : 'border-[#E4E2D8] bg-white hover:border-[#B6C4B9]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#141D17]">
                      {idea.title}
                    </p>
                    <span className="shrink-0 text-[11px] font-semibold text-[#0F401D]">
                      {idea.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-[#424E46]">
                    {idea.description}
                  </p>
                  <p className="mt-2 text-[11px] text-[#5B665F]">
                    By {idea.authorName} · {idea.suggestedCategory} ·{' '}
                    <span className="font-mono tabular-nums">
                      {idea.dateSubmitted}
                    </span>
                  </p>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7">
          {!selectedIdea ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center rounded-lg border border-dashed border-[#D5D4CB] bg-white p-8 text-center">
              <Lightbulb className="h-8 w-8 text-[#9B9E9F]" />
              <p className="mt-3 font-editorial text-lg font-semibold text-[#141D17]">
                Select an idea to manage
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#5B665F]">
                Shortlist, add internal discussion notes, change status, archive, or convert approved ideas into planned content.
              </p>
            </div>
          ) : (
            <div className="space-y-5 rounded-lg border border-[#E4E2D8] bg-white p-6">
              {editingMode ? (
                <form onSubmit={handleSaveEdit} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                      Edit Idea
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditingMode(false)}
                      className="text-xs text-[#5B665F] hover:text-[#141D17]"
                    >
                      Cancel
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
                  />
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    {categoryNames.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={3}
                    required
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                  />
                  <input
                    type="url"
                    value={editReference}
                    onChange={(e) => setEditReference(e.target.value)}
                    placeholder="Reference URL"
                    className="w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                  />
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
                  >
                    Save Idea Changes
                  </button>
                </form>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEAE2] pb-4">
                    <div>
                      <p className="text-[11px] font-semibold text-[#6B1422]">
                        {selectedIdea.suggestedCategory} · Submitted{' '}
                        {selectedIdea.dateSubmitted} by {selectedIdea.authorName}
                      </p>
                      <h2 className="mt-1 font-editorial text-xl font-semibold text-[#141D17]">
                        {selectedIdea.title}
                      </h2>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingMode(true)}
                        className="rounded-md border border-[#D5D4CB] p-1.5 text-[#424E46] hover:bg-[#F3F2EC]"
                        title="Edit Idea"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleStatusChange(
                            selectedIdea,
                            selectedIdea.status === 'Archived'
                              ? 'New Idea'
                              : 'Archived'
                          )
                        }
                        className="rounded-md border border-[#D5D4CB] p-1.5 text-[#424E46] hover:bg-[#F3F2EC]"
                        title={
                          selectedIdea.status === 'Archived'
                            ? 'Restore Idea'
                            : 'Archive Idea'
                        }
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(selectedIdea)}
                        className="rounded-md border border-[#E6C4C8] p-1.5 text-[#6B1422] hover:bg-[#FDF4F4]"
                        title="Delete Idea"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-[#424E46]">
                    {selectedIdea.description}
                  </p>

                  {selectedIdea.referenceLink &&
                    selectedIdea.referenceLink.startsWith('https://') && (
                      <a
                        href={selectedIdea.referenceLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
                      >
                        <span>Open Reference Link</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                  {/* Workflow Status Controls */}
                  <div className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#141D17]">
                        Idea Status
                      </span>
                      <select
                        value={selectedIdea.status}
                        disabled={
                          busyAction ||
                          selectedIdea.status === 'Converted to Content'
                        }
                        onChange={(e) =>
                          void handleStatusChange(
                            selectedIdea,
                            e.target.value as IdeaStatus
                          )
                        }
                        className="rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17]"
                      >
                        {IDEA_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedIdea.status !== 'Converted to Content' && (
                      <div className="space-y-2 border-t border-[#E4E2D8] pt-3">
                        <p className="text-[11px] font-medium text-[#424E46]">
                          Convert directly into Content (preserves original author {selectedIdea.authorName}):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {users.map((u) => (
                            <button
                              key={u.uid}
                              type="button"
                              onClick={() =>
                                setAssignUids((prev) =>
                                  prev.includes(u.uid)
                                    ? prev.filter((id) => id !== u.uid)
                                    : [...prev, u.uid]
                                )
                              }
                              className={`rounded border px-2 py-1 text-[11px] font-medium ${
                                assignUids.includes(u.uid)
                                  ? 'border-[#0F401D] bg-[#0F401D] text-white'
                                  : 'border-[#D5D4CB] bg-white text-[#424E46]'
                              }`}
                            >
                              {u.fullName}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleConvert()}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                        >
                          <ArrowRightCircle className="h-3.5 w-3.5" />
                          <span>Convert to Planned Content</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Internal Discussion Notes */}
                  <div className="space-y-3 border-t border-[#ECEAE2] pt-4">
                    <div className="flex items-center gap-1.5">
                      <MessageSquare className="h-4 w-4 text-[#0F401D]" />
                      <h3 className="text-xs font-semibold text-[#141D17]">
                        Internal Discussion Notes
                      </h3>
                    </div>

                    {(selectedIdea.discussionNotes || []).length === 0 ? (
                      <p className="text-xs text-[#5B665F]">
                        No discussion notes yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {(selectedIdea.discussionNotes || []).map((n) => (
                          <div
                            key={n.id}
                            className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] px-3 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#141D17]">
                                {n.authorName}
                              </span>
                              <span className="font-mono text-[10px] text-[#5B665F]">
                                {new Date(n.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="mt-1 text-[#424E46]">{n.text}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={handleAddDiscussionNote}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Add a planning note or feedback..."
                        className="flex-1 rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs text-[#141D17]"
                      />
                      <button
                        type="submit"
                        disabled={busyAction || !noteInput.trim()}
                        className="rounded-md border border-[#0F401D] bg-white px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3] disabled:opacity-50"
                      >
                        Add Note
                      </button>
                    </form>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete content idea permanently?"
        description={`Delete "${deleteTarget?.title || ''}"? Consider archiving instead if you want to retain idea history.`}
        confirmLabel="Delete Idea"
        destructive
        busy={busyAction}
        onConfirm={() => void handleDeleteIdea()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
