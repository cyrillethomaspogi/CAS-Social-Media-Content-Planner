import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  MessageSquare,
  Plus,
  Search,
  ThumbsUp,
  X,
} from 'lucide-react';
import { ContentFormat, ContentIdea } from '../types';
import { useWorkspace } from '../store/useWorkspaceStore';

const FORMATS: ContentFormat[] = [
  'Photo Carousel',
  'Single Graphic',
  'Short-Form Video',
  'Event Reel',
  'Announcement Card',
  'Editorial Spotlight',
];

export const IdeasModule: React.FC = () => {
  const {
    ideas,
    categories,
    members,
    currentUser,
    addIdea,
    toggleIdeaVote,
    addIdeaComment,
    promoteIdeaToSchedule,
    setActiveModule,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'Open' | 'Shortlisted' | 'Scheduled'
  >('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [promoteTarget, setPromoteTarget] = useState<ContentIdea | null>(null);
  const [promoteDate, setPromoteDate] = useState('2026-12-12');
  const [promoteAssignee, setPromoteAssignee] = useState(members[0]?.id || '');
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  const [draft, setDraft] = useState({
    title: '',
    category: categories[0]?.name || 'Academic Announcements',
    proposedFormat: 'Photo Carousel' as ContentFormat,
    angle: '',
    targetAudience: 'CAS Students & Faculty',
  });

  const getMemberName = (id: string) =>
    members.find((m) => m.id === id)?.name || 'Team Member';

  const filteredIdeas = useMemo(() => {
    const q = query.toLowerCase().trim();
    return ideas.filter((idea) => {
      if (categoryFilter !== 'ALL' && idea.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && idea.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        idea.title.toLowerCase().includes(q) ||
        idea.angle.toLowerCase().includes(q) ||
        idea.category.toLowerCase().includes(q)
      );
    });
  }, [ideas, query, categoryFilter, statusFilter]);

  const handleSubmitIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim() || !draft.angle.trim()) return;
    addIdea({
      title: draft.title.trim(),
      category: draft.category,
      proposedFormat: draft.proposedFormat,
      angle: draft.angle.trim(),
      targetAudience: draft.targetAudience.trim(),
      authorId: currentUser.id,
      status: 'Open',
    });
    setDraft({ ...draft, title: '', angle: '' });
    setCreateOpen(false);
  };

  const handlePromote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteTarget) return;
    promoteIdeaToSchedule(promoteTarget.id, promoteDate, promoteAssignee);
    setPromoteTarget(null);
    setActiveModule('calendar');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E6E4DD] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#181A20] sm:text-3xl">
            Content Ideas &amp; Brainstorming
          </h1>
          <p className="mt-1 text-sm text-[#4A4E5A]">
            Contribute concepts for upcoming CAS Facebook Page features, endorse strong pitches, and promote ideas directly to production.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 self-start whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Contribute Idea</span>
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E6E4DD] bg-white p-4 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#686B74]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search content ideas, angles, or departments..."
            className="w-full rounded-md border border-[#D5D2CA] bg-[#FAF9F6] py-2 pl-9 pr-3 text-sm text-[#181A20] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter ideas by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[38px] rounded-md border border-[#D5D2CA] bg-white px-3 py-1.5 text-xs font-medium text-[#181A20]"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-md bg-[#F3F1EC] p-1">
            {(['ALL', 'Open', 'Shortlisted', 'Scheduled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-[#181A20] shadow-xs'
                    : 'text-[#686B74] hover:text-[#181A20]'
                }`}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Ideas Feed */}
      {filteredIdeas.length === 0 ? (
        <div className="rounded-lg border border-[#E6E4DD] bg-white p-12 text-center">
          <p className="text-sm font-medium text-[#181A20]">
            No matching ideas found
          </p>
          <p className="mt-1 text-xs text-[#686B74]">
            Try clearing your search filters or pitch a new CAS content idea.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filteredIdeas.map((idea) => {
            const hasVoted = idea.votes.includes(currentUser.id);
            return (
              <article
                key={idea.id}
                className="flex flex-col justify-between rounded-lg border border-[#E6E4DD] bg-white p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-[#686B74]">
                    <span>
                      {idea.category} · {idea.proposedFormat}
                    </span>
                    <span
                      className={`font-medium ${
                        idea.status === 'Scheduled'
                          ? 'text-[#1E6B43]'
                          : idea.status === 'Shortlisted'
                          ? 'text-[#0F401D]'
                          : 'text-[#4A4E5A]'
                      }`}
                    >
                      {idea.status}
                    </span>
                  </div>

                  <h2 className="mt-2 font-editorial text-xl font-semibold text-[#181A20]">
                    {idea.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#4A4E5A]">
                    {idea.angle}
                  </p>
                  <p className="mt-3 text-xs text-[#686B74]">
                    Audience: {idea.targetAudience} · Proposed by{' '}
                    <span className="font-medium text-[#181A20]">
                      {getMemberName(idea.authorId)}
                    </span>{' '}
                    · <span className="font-mono tabular-nums">{idea.createdAt}</span>
                  </p>
                </div>

                {/* Collaborative Comments */}
                <div className="mt-5 border-t border-[#ECEAE3] pt-4">
                  {idea.comments.length > 0 && (
                    <div className="mb-3 space-y-2">
                      {idea.comments.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-md bg-[#FAF9F6] px-3 py-2 text-xs text-[#4A4E5A]"
                        >
                          <span className="font-semibold text-[#181A20]">
                            {getMemberName(c.authorId)}:
                          </span>{' '}
                          {c.text}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleIdeaVote(idea.id)}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-medium transition-colors ${
                          hasVoted
                            ? 'border-[#0F401D] bg-[#E6ECE5] text-[#0F401D]'
                            : 'border-[#D5D2CA] bg-white text-[#4A4E5A] hover:bg-[#F3F1EC]'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span className="font-mono tabular-nums">
                          {idea.votes.length}
                        </span>
                      </button>

                      <span className="inline-flex items-center gap-1 text-xs text-[#686B74]">
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span className="font-mono tabular-nums">
                          {idea.comments.length}
                        </span>
                      </span>
                    </div>

                    {idea.status !== 'Scheduled' && (
                      <button
                        type="button"
                        onClick={() => setPromoteTarget(idea)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#D5D2CA] bg-white px-3 py-1 text-xs font-medium text-[#181A20] hover:border-[#0F401D] hover:text-[#0F401D] whitespace-nowrap"
                      >
                        <span>Promote to Schedule</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Quick Comment Input */}
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={commentInputs[idea.id] || ''}
                      onChange={(e) =>
                        setCommentInputs({
                          ...commentInputs,
                          [idea.id]: e.target.value,
                        })
                      }
                      placeholder="Add brainstorming note..."
                      className="flex-1 rounded-md border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#181A20] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = commentInputs[idea.id] || '';
                        if (!txt.trim()) return;
                        addIdeaComment(idea.id, txt);
                        setCommentInputs({ ...commentInputs, [idea.id]: '' });
                      }}
                      className="rounded-md border border-[#D5D2CA] bg-white px-3 py-1.5 text-xs font-medium text-[#181A20] hover:bg-[#F3F1EC] whitespace-nowrap"
                    >
                      Post Note
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* New Idea Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitIdea}
            className="w-full max-w-lg rounded-lg border border-[#E6E4DD] bg-white p-6 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-3">
              <h3 className="font-editorial text-lg font-semibold text-[#181A20]">
                Contribute New Content Idea
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-1.5 text-[#686B74] hover:bg-[#F3F1EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Working Title
                </label>
                <input
                  required
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="e.g., Chemistry Lab Open House Photo Story"
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Category
                  </label>
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft({ ...draft, category: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                  >
                    {categories
                      .filter((c) => c.active)
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Proposed Format
                  </label>
                  <select
                    value={draft.proposedFormat}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        proposedFormat: e.target.value as ContentFormat,
                      })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                  >
                    {FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Editorial Concept &amp; Angle
                </label>
                <textarea
                  required
                  rows={3}
                  value={draft.angle}
                  onChange={(e) => setDraft({ ...draft, angle: e.target.value })}
                  placeholder="Describe the story hook, key visuals, and departments involved..."
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Target Audience
                </label>
                <input
                  type="text"
                  value={draft.targetAudience}
                  onChange={(e) =>
                    setDraft({ ...draft, targetAudience: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20]"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md border border-[#D5D2CA] px-4 py-2 text-xs font-medium text-[#181A20] hover:bg-[#F3F1EC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
              >
                Save Idea
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Promote Idea to Schedule Modal */}
      {promoteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePromote}
            className="w-full max-w-md rounded-lg border border-[#E6E4DD] bg-white p-6 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-3">
              <h3 className="font-editorial text-lg font-semibold text-[#181A20]">
                Promote Idea to Production
              </h3>
              <button
                type="button"
                onClick={() => setPromoteTarget(null)}
                className="rounded-md p-1.5 text-[#686B74] hover:bg-[#F3F1EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#4A4E5A]">
              Promoting <strong className="text-[#181A20]">{promoteTarget.title}</strong> creates a linked Calendar activity, an assigned production Task, and a Content draft.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Target Date
                </label>
                <input
                  required
                  type="date"
                  value={promoteDate}
                  onChange={(e) => setPromoteDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 font-mono text-xs text-[#181A20]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Lead Producer
                </label>
                <select
                  value={promoteAssignee}
                  onChange={(e) => setPromoteAssignee(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.specialization})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPromoteTarget(null)}
                className="rounded-md border border-[#D5D2CA] px-4 py-2 text-xs font-medium text-[#181A20]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
              >
                Create Linked Schedule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
