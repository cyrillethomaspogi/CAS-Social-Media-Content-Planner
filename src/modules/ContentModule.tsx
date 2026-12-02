import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { ContentFormat, ContentMaterial, ContentStage } from '../types';
import { useWorkspace } from '../store/useWorkspaceStore';
import { ResilientImage } from '../components/ResilientImage';

const FORMATS: ContentFormat[] = [
  'Photo Carousel',
  'Single Graphic',
  'Short-Form Video',
  'Event Reel',
  'Announcement Card',
  'Editorial Spotlight',
];

const ACTIVE_STAGES: ContentStage[] = [
  'Drafting',
  'In Production',
  'Submitted for Review',
  'Revision Requested',
  'Approved',
];

export const ContentModule: React.FC = () => {
  const {
    contents,
    categories,
    members,
    currentUser,
    settings,
    addContentMaterial,
    updateContentMaterial,
    submitContentForReview,
    recordManualFacebookPublish,
  } = useWorkspace();

  const [stageFilter, setStageFilter] = useState<'ALL' | ContentStage>('ALL');
  const [selectedId, setSelectedId] = useState<string>(
    contents.find((c) => c.stage !== 'Published (Manual)')?.id ||
      contents[0]?.id ||
      ''
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [publishModalTarget, setPublishModalTarget] =
    useState<ContentMaterial | null>(null);
  const [manualFbUrl, setManualFbUrl] = useState(
    'https://facebook.com/OfficialCASPage/posts/'
  );
  const [submissionNote, setSubmissionNote] = useState('');
  const [newRefLink, setNewRefLink] = useState('');

  const [draft, setDraft] = useState({
    title: '',
    category: categories[0]?.name || 'Academic Announcements',
    format: 'Photo Carousel' as ContentFormat,
    targetPublishDate: '2026-12-10',
    targetPublishTime: '17:00',
    caption: '',
    hashtags: '#CAS #ArtsAndSciences',
    deliverableNotes: '',
  });

  const activeItems = useMemo(() => {
    return contents.filter((c) => {
      if (stageFilter === 'ALL') return c.stage !== 'Published (Manual)';
      return c.stage === stageFilter;
    });
  }, [contents, stageFilter]);

  const selectedContent =
    contents.find((c) => c.id === selectedId) || activeItems[0] || null;

  const getMemberName = (id: string) =>
    members.find((m) => m.id === id)?.name || 'Team Member';

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    const id = addContentMaterial({
      title: draft.title.trim(),
      category: draft.category,
      format: draft.format,
      stage: 'Drafting',
      ownerId: currentUser.id,
      targetPublishDate: draft.targetPublishDate,
      targetPublishTime: draft.targetPublishTime,
      caption: draft.caption,
      hashtags: draft.hashtags,
      referenceLinks: [],
      deliverableNotes: draft.deliverableNotes,
    });
    setSelectedId(id);
    setDraft({ ...draft, title: '', caption: '', deliverableNotes: '' });
    setCreateOpen(false);
  };

  const handleManualPublishConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishModalTarget || !manualFbUrl.trim()) return;
    recordManualFacebookPublish(publishModalTarget.id, manualFbUrl.trim());
    setPublishModalTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E6E4DD] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#181A20] sm:text-3xl">
            Content Management
          </h1>
          <p className="mt-1 text-sm text-[#4A4E5A]">
            Develop captions, attach visual assets and references, submit deliverables for review, and log manual Facebook posts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 self-start whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Content Material</span>
        </button>
      </div>

      {/* Manual Facebook Publishing Policy Notice */}
      {settings.manualPublishReminder && (
        <div className="rounded-lg border border-[#E6E4DD] bg-[#F5F3EE] px-4 py-3 text-xs text-[#4A4E5A]">
          <strong className="font-semibold text-[#181A20]">
            Manual Facebook Publishing Workflow:
          </strong>{' '}
          CAS Content Hub organizes schedules and approvals only. Once content is Approved, publish it manually on{' '}
          <span className="font-medium text-[#181A20]">{settings.pageName}</span>{' '}
          and record the live Facebook URL below to archive it.
        </div>
      )}

      {/* Stage Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F3F1EC] p-1 w-fit">
        <button
          type="button"
          onClick={() => setStageFilter('ALL')}
          className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
            stageFilter === 'ALL'
              ? 'bg-white text-[#181A20] shadow-xs'
              : 'text-[#686B74] hover:text-[#181A20]'
          }`}
        >
          Active Pipeline
        </button>
        {ACTIVE_STAGES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStageFilter(st)}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              stageFilter === st
                ? 'bg-white text-[#181A20] shadow-xs'
                : 'text-[#686B74] hover:text-[#181A20]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Split Master-Detail Content Studio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left List (4 cols) */}
        <div className="space-y-2.5 lg:col-span-4">
          {activeItems.length === 0 ? (
            <div className="rounded-lg border border-[#E6E4DD] bg-white p-8 text-center text-xs text-[#686B74]">
              No content materials in this stage.
            </div>
          ) : (
            activeItems.map((item) => {
              const isSelected = selectedContent?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`block w-full rounded-lg border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#0F401D] bg-white'
                      : 'border-[#E6E4DD] bg-white hover:bg-[#FAF9F6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#686B74]">
                    <span>{item.format}</span>
                    <span
                      className={`font-medium ${
                        item.stage === 'Approved'
                          ? 'text-[#1E6B43]'
                          : item.stage === 'Revision Requested'
                          ? 'text-[#B91C1C]'
                          : item.stage === 'Submitted for Review'
                          ? 'text-[#B45309]'
                          : 'text-[#4A4E5A]'
                      }`}
                    >
                      {item.stage}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#181A20]">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-[#686B74]">
                    <span className="font-mono tabular-nums">
                      {item.targetPublishDate}
                    </span>{' '}
                    · {getMemberName(item.ownerId)}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Right Workspace Editor (8 cols) */}
        <div className="lg:col-span-8">
          {!selectedContent ? (
            <div className="rounded-lg border border-[#E6E4DD] bg-white p-12 text-center text-sm text-[#686B74]">
              Select a content item from the left to edit captions, visual references, and submission details.
            </div>
          ) : (
            <div className="rounded-lg border border-[#E6E4DD] bg-white p-6 space-y-6">
              <div className="flex flex-col gap-3 border-b border-[#ECEAE3] pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-[#0F401D]">
                    {selectedContent.category} · {selectedContent.format} ·{' '}
                    {selectedContent.stage}
                  </p>
                  <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#181A20]">
                    {selectedContent.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#686B74]">
                    Lead: {getMemberName(selectedContent.ownerId)} · Target Manual Post:{' '}
                    <span className="font-mono tabular-nums text-[#181A20]">
                      {selectedContent.targetPublishDate}{' '}
                      {selectedContent.targetPublishTime}
                    </span>
                  </p>
                </div>

                {selectedContent.stage === 'Approved' && (
                  <button
                    type="button"
                    onClick={() => setPublishModalTarget(selectedContent)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#1E6B43] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#175434] whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Log Manual Facebook Post</span>
                  </button>
                )}
              </div>

              {/* Visual Asset & Caption Editor */}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                <div className="md:col-span-5">
                  <div className="aspect-[4/3] overflow-hidden rounded-md border border-[#E6E4DD] bg-[#FAF9F6]">
                    <ResilientImage
                      src={selectedContent.visualAssetUrl}
                      alt={selectedContent.title}
                      title={selectedContent.format}
                    />
                  </div>
                  <div className="mt-3">
                    <label className="block text-xs font-medium text-[#181A20]">
                      Production Stage
                    </label>
                    <select
                      value={selectedContent.stage}
                      onChange={(e) =>
                        updateContentMaterial(selectedContent.id, {
                          stage: e.target.value as ContentStage,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-xs font-medium text-[#181A20]"
                    >
                      {ACTIVE_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-4 md:col-span-7">
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-[#181A20]">
                        Facebook Caption Copy
                      </label>
                      <span className="font-mono text-[11px] tabular-nums text-[#686B74]">
                        {selectedContent.caption.length} chars
                      </span>
                    </div>
                    <textarea
                      rows={5}
                      value={selectedContent.caption}
                      onChange={(e) =>
                        updateContentMaterial(selectedContent.id, {
                          caption: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-[#FAF9F6] px-3 py-2 text-sm leading-relaxed text-[#181A20] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#181A20]">
                      Hashtags
                    </label>
                    <input
                      type="text"
                      value={selectedContent.hashtags}
                      onChange={(e) =>
                        updateContentMaterial(selectedContent.id, {
                          hashtags: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-xs text-[#2B4162]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#181A20]">
                      Production &amp; Deliverable Notes
                    </label>
                    <input
                      type="text"
                      value={selectedContent.deliverableNotes}
                      onChange={(e) =>
                        updateContentMaterial(selectedContent.id, {
                          deliverableNotes: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-xs text-[#4A4E5A]"
                    />
                  </div>
                </div>
              </div>

              {/* Supporting Reference Links */}
              <div className="border-t border-[#ECEAE3] pt-4">
                <h3 className="text-xs font-semibold text-[#181A20]">
                  Supporting Reference Files &amp; Links
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {selectedContent.referenceLinks.length === 0 ? (
                    <span className="text-xs text-[#686B74]">
                      No reference links attached yet.
                    </span>
                  ) : (
                    selectedContent.referenceLinks.map((url, i) => (
                      <a
                        key={i}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#FAF9F6] px-2.5 py-1 text-xs text-[#2B4162] hover:underline"
                      >
                        <Link2 className="h-3 w-3" />
                        <span className="max-w-[220px] truncate">{url}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))
                  )}
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    type="url"
                    value={newRefLink}
                    onChange={(e) => setNewRefLink(e.target.value)}
                    placeholder="Attach Google Drive / Canva / CAS reference URL..."
                    className="flex-1 rounded-md border border-[#D5D2CA] px-3 py-1.5 text-xs text-[#181A20]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newRefLink.trim()) return;
                      updateContentMaterial(selectedContent.id, {
                        referenceLinks: [
                          ...selectedContent.referenceLinks,
                          newRefLink.trim(),
                        ],
                      });
                      setNewRefLink('');
                    }}
                    className="rounded-md border border-[#D5D2CA] px-3 py-1.5 text-xs font-medium text-[#181A20] hover:bg-[#F3F1EC] whitespace-nowrap"
                  >
                    Attach Link
                  </button>
                </div>
              </div>

              {/* Submit Deliverable for Review */}
              {selectedContent.stage !== 'Submitted for Review' &&
                selectedContent.stage !== 'Approved' &&
                selectedContent.stage !== 'Published (Manual)' && (
                  <div className="border-t border-[#ECEAE3] pt-4">
                    <h3 className="text-xs font-semibold text-[#181A20]">
                      Submit Deliverable for Team Head Review
                    </h3>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={submissionNote}
                        onChange={(e) => setSubmissionNote(e.target.value)}
                        placeholder="Add handoff note for Team Head..."
                        className="flex-1 rounded-md border border-[#D5D2CA] px-3 py-2 text-xs text-[#181A20]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          submitContentForReview(
                            selectedContent.id,
                            submissionNote
                          );
                          setSubmissionNote('');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Submit for Review</span>
                      </button>
                    </div>
                  </div>
                )}
            </div>
          )}
        </div>
      </div>

      {/* Create Content Material Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-lg border border-[#E6E4DD] bg-white p-6 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-3">
              <h3 className="font-editorial text-lg font-semibold text-[#181A20]">
                New Content Material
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
                  Content Title
                </label>
                <input
                  required
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="e.g., Psychology Department Lecture Series"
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
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Format
                  </label>
                  <select
                    value={draft.format}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        format: e.target.value as ContentFormat,
                      })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                  >
                    {FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Target Publish Date
                  </label>
                  <input
                    type="date"
                    value={draft.targetPublishDate}
                    onChange={(e) =>
                      setDraft({ ...draft, targetPublishDate: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 font-mono text-xs text-[#181A20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Target Time
                  </label>
                  <input
                    type="time"
                    value={draft.targetPublishTime}
                    onChange={(e) =>
                      setDraft({ ...draft, targetPublishTime: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 font-mono text-xs text-[#181A20]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Initial Caption Draft
                </label>
                <textarea
                  rows={3}
                  value={draft.caption}
                  onChange={(e) =>
                    setDraft({ ...draft, caption: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20]"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md border border-[#D5D2CA] px-4 py-2 text-xs font-medium text-[#181A20]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
              >
                Create Material
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Manual Facebook Publish Modal */}
      {publishModalTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleManualPublishConfirm}
            className="w-full max-w-md rounded-lg border border-[#E6E4DD] bg-white p-6 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-3">
              <h3 className="font-editorial text-lg font-semibold text-[#181A20]">
                Record Manual Facebook Post
              </h3>
              <button
                type="button"
                onClick={() => setPublishModalTarget(null)}
                className="rounded-md p-1.5 text-[#686B74] hover:bg-[#F3F1EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#4A4E5A]">
              After publishing{' '}
              <strong className="text-[#181A20]">
                {publishModalTarget.title}
              </strong>{' '}
              manually on Facebook, paste the live post permalink below to move it into the Content Archive.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-medium text-[#181A20]">
                Published Facebook Post URL
              </label>
              <input
                required
                type="url"
                value={manualFbUrl}
                onChange={(e) => setManualFbUrl(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-xs text-[#181A20]"
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPublishModalTarget(null)}
                className="rounded-md border border-[#D5D2CA] px-4 py-2 text-xs font-medium text-[#181A20]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#1E6B43] px-4 py-2 text-xs font-medium text-white hover:bg-[#175434]"
              >
                Archive Published Post
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
