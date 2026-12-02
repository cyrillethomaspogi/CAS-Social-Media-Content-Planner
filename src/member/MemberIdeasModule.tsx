import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Lightbulb,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { UserProfile } from '../services/firebaseClient';
import {
  CAS_CONTENT_CATEGORIES,
  ContentIdeaDoc,
  convertApprovedIdeaToContent,
  createContentIdea,
  IdeaStatus,
  MemberDrivePreference,
  todayISODate,
  updateOwnIdea,
} from '../services/memberFirestore';

interface MemberIdeasModuleProps {
  profile: UserProfile;
  ideas: ContentIdeaDoc[];
  drivePreference: MemberDrivePreference | null;
  initialOpenSubmitForm?: boolean;
  onClearInitialSubmit?: () => void;
  onIdeaConverted: (contentId: string) => void;
}

type IdeaFilter = 'All' | IdeaStatus;

const IDEA_FILTERS: IdeaFilter[] = [
  'All',
  'New Idea',
  'For Discussion',
  'Shortlisted',
  'Approved for Planning',
  'Converted to Content',
  'Archived',
];

function safeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '';
}

export const MemberIdeasModule: React.FC<MemberIdeasModuleProps> = ({
  profile,
  ideas,
  drivePreference,
  initialOpenSubmitForm,
  onClearInitialSubmit,
  onIdeaConverted,
}) => {
  const [filter, setFilter] = useState<IdeaFilter>('All');
  const [onlyMine, setOnlyMine] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(Boolean(initialOpenSubmitForm));

  // Submit form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [suggestedCategory, setSuggestedCategory] = useState<string>(
    CAS_CONTENT_CATEGORIES[0]
  );
  const [referenceLink, setReferenceLink] = useState('');
  const [dateSubmitted, setDateSubmitted] = useState(todayISODate());
  const [submitting, setSubmitting] = useState(false);

  // Edit own idea state
  const [editingIdeaId, setEditingIdeaId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState<string>(
    CAS_CONTENT_CATEGORIES[0]
  );
  const [editLink, setEditLink] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Conversion state
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialOpenSubmitForm) {
      setShowForm(true);
      onClearInitialSubmit?.();
    }
  }, [initialOpenSubmitForm, onClearInitialSubmit]);

  const filteredIdeas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return ideas.filter((idea) => {
      if (filter !== 'All' && idea.status !== filter) return false;
      if (onlyMine && idea.authorUid !== profile.uid) return false;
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
  }, [ideas, filter, onlyMine, searchTerm, profile.uid]);

  const handleSubmitIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (title.trim().length < 2) {
      setErrorMsg('Idea Title must be at least 2 characters.');
      return;
    }
    if (description.trim().length < 2) {
      setErrorMsg('Please include a clear description of your idea.');
      return;
    }
    if (referenceLink.trim() && !safeExternalUrl(referenceLink)) {
      setErrorMsg(
        'Reference Link must start with https:// or http:// (or leave blank).'
      );
      return;
    }

    setSubmitting(true);
    try {
      await createContentIdea(profile, {
        title,
        description,
        suggestedCategory,
        referenceLink,
        dateSubmitted,
      });
      setTitle('');
      setDescription('');
      setReferenceLink('');
      setDateSubmitted(todayISODate());
      setShowForm(false);
      setSuccessMsg(
        'Content idea submitted to the CAS Social Media Team board.'
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit content idea.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (idea: ContentIdeaDoc) => {
    setEditingIdeaId(idea.id);
    setEditTitle(idea.title);
    setEditDesc(idea.description);
    setEditCategory(idea.suggestedCategory);
    setEditLink(idea.referenceLink);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent, ideaId: string) => {
    e.preventDefault();
    setErrorMsg(null);
    if (editLink.trim() && !safeExternalUrl(editLink)) {
      setErrorMsg('Reference Link must start with https:// or http://.');
      return;
    }

    setSavingEdit(true);
    try {
      await updateOwnIdea(ideaId, {
        title: editTitle,
        description: editDesc,
        suggestedCategory: editCategory,
        referenceLink: editLink,
      });
      setEditingIdeaId(null);
      setSuccessMsg('Idea details updated.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update idea.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConvertIdea = async (idea: ContentIdeaDoc) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setConvertingId(idea.id);
    try {
      const contentId = await convertApprovedIdeaToContent(idea, profile, {
        targetDate: todayISODate(),
        driveFolderId: drivePreference?.designatedFolderId,
      });
      onIdeaConverted(contentId);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to convert approved idea into content.'
      );
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Content Ideas
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Pitch creative concepts to the CAS team. Ideas live here until approved for planning and converted into full content.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowForm((v) => !v);
            setErrorMsg(null);
            setSuccessMsg(null);
          }}
          className="inline-flex min-h-[42px] items-center gap-1.5 self-start whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
        >
          {showForm ? (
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
      {showForm && (
        <form
          onSubmit={handleSubmitIdea}
          className="space-y-4 rounded-lg border border-[#D5DED6] bg-white p-6"
        >
          <div className="border-b border-[#ECEAE2] pb-3">
            <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
              Pitch a Content Idea
            </h2>
            <p className="text-xs text-[#5B665F]">
              Submitted ideas are stored on the shared CAS Ideas Board (Google Docs &amp; Drive files are created only once approved and converted to content).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#141D17]">
                Idea Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Day-in-the-Life Feature of BACOMM Broadcast Studio"
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Suggested Content Category
              </label>
              <select
                value={suggestedCategory}
                onChange={(e) => setSuggestedCategory(e.target.value)}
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

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Idea Description
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the concept, angle, visuals or interviews needed, and why it fits the CAS Facebook Page..."
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Optional Reference Link
              </label>
              <input
                type="url"
                value={referenceLink}
                onChange={(e) => setReferenceLink(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Date Submitted
              </label>
              <input
                type="date"
                required
                value={dateSubmitted}
                onChange={(e) => setDateSubmitted(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-sm text-[#141D17]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F401D] px-5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Lightbulb className="h-3.5 w-3.5" />
              )}
              <span>Submit Idea</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {IDEA_FILTERS.map((status) => {
            const active = filter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setFilter(status)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#0F401D] bg-[#0F401D] text-white'
                    : 'border-[#E4E2D8] bg-white text-[#424E46] hover:bg-[#F3F2EC]'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#424E46]">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => setOnlyMine(e.target.checked)}
              className="h-4 w-4 rounded border-[#D5D4CB] accent-[#0F401D]"
            />
            <span>My Ideas Only</span>
          </label>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#5B665F]" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ideas..."
              className="w-full rounded-md border border-[#D5D4CB] bg-white py-2 pr-3 pl-9 text-xs text-[#141D17]"
            />
          </div>
        </div>
      </div>

      {/* Shared Ideas List */}
      {filteredIdeas.length === 0 ? (
        <div className="rounded-lg border border-[#E4E2D8] bg-white p-10 text-center">
          <Lightbulb className="mx-auto h-7 w-7 text-[#9B9E9F]" />
          <p className="mt-2 text-sm font-medium text-[#141D17]">
            No ideas match your current view
          </p>
          <p className="mt-1 text-xs text-[#5B665F]">
            Submit a new content idea to start collaborating with the CAS Social Media Team.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredIdeas.map((idea) => {
            const isAuthor = idea.authorUid === profile.uid;
            const isEditing = editingIdeaId === idea.id;
            const safeLink = safeExternalUrl(idea.referenceLink);
            const canConvert = idea.status === 'Approved for Planning';

            return (
              <article
                key={idea.id}
                className="flex flex-col justify-between rounded-lg border border-[#E4E2D8] bg-white p-5"
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => void handleSaveEdit(e, idea.id)}
                    className="space-y-3"
                  >
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-md border border-[#D5D4CB] px-3 py-1.5 text-sm font-medium text-[#141D17]"
                    />
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs text-[#141D17]"
                    >
                      {CAS_CONTENT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={3}
                      required
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs text-[#141D17]"
                    />
                    <input
                      type="url"
                      value={editLink}
                      onChange={(e) => setEditLink(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs text-[#141D17]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingIdeaId(null)}
                        className="rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs font-medium text-[#141D17]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="rounded-md bg-[#0F401D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14]"
                      >
                        {savingEdit ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-[11px] font-medium text-[#5B665F]">
                          {idea.suggestedCategory}
                        </span>
                        <span
                          className={`shrink-0 text-xs font-semibold whitespace-nowrap ${
                            idea.status === 'Approved for Planning' ||
                            idea.status === 'Converted to Content'
                              ? 'text-[#0F401D]'
                              : idea.status === 'Shortlisted'
                              ? 'text-[#9A6B06]'
                              : idea.status === 'Archived'
                              ? 'text-[#5B665F]'
                              : 'text-[#6B1422]'
                          }`}
                        >
                          {idea.status}
                        </span>
                      </div>

                      <h3 className="mt-1.5 font-editorial text-lg font-semibold text-[#141D17]">
                        {idea.title}
                      </h3>

                      <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-[#424E46]">
                        {idea.description}
                      </p>

                      {safeLink && (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
                        >
                          <span>Reference Link</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE2] pt-3.5">
                      <div className="text-[11px] text-[#5B665F]">
                        <span>By {idea.authorName}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">
                          {idea.dateSubmitted}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isAuthor && idea.status !== 'Converted to Content' && (
                          <button
                            type="button"
                            onClick={() => startEdit(idea)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5]"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                        )}

                        {canConvert && (
                          <button
                            type="button"
                            disabled={convertingId === idea.id}
                            onClick={() => void handleConvertIdea(idea)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                          >
                            {convertingId === idea.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <ArrowRightCircle className="h-3.5 w-3.5" />
                            )}
                            <span>Convert to Content</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
