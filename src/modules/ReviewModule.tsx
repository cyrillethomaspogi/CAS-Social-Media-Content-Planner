import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  Send,
} from 'lucide-react';
import { ContentStage } from '../types';
import { useWorkspace } from '../store/useWorkspaceStore';
import { ResilientImage } from '../components/ResilientImage';

export const ReviewModule: React.FC = () => {
  const {
    contents,
    members,
    currentRole,
    reviewContentDecision,
    submitContentForReview,
    setActiveModule,
  } = useWorkspace();

  const isTeamHead = currentRole === 'Team Head';

  const [filterStage, setFilterStage] = useState<
    'Submitted for Review' | 'Revision Requested' | 'Approved' | 'ALL'
  >('Submitted for Review');

  const queueItems = useMemo(() => {
    const reviewable: ContentStage[] = [
      'Submitted for Review',
      'Revision Requested',
      'Approved',
    ];
    return contents.filter((c) => {
      if (filterStage === 'ALL') return reviewable.includes(c.stage);
      return c.stage === filterStage;
    });
  }, [contents, filterStage]);

  const [selectedId, setSelectedId] = useState<string>(queueItems[0]?.id || '');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [resubmitNote, setResubmitNote] = useState('');

  const selected =
    queueItems.find((c) => c.id === selectedId) || queueItems[0] || null;

  const getMemberName = (id: string) =>
    members.find((m) => m.id === id)?.name || 'Team Member';

  const counts = {
    pending: contents.filter((c) => c.stage === 'Submitted for Review').length,
    revision: contents.filter((c) => c.stage === 'Revision Requested').length,
    approved: contents.filter((c) => c.stage === 'Approved').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Content Review &amp; Approval
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            {isTeamHead
              ? 'Inspect submitted captions and visuals, provide revision feedback, and approve deliverables for manual Facebook posting.'
              : 'Track review decisions on your submissions, read Team Head feedback, and resubmit revised deliverables.'}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F2F1EA] p-1 w-fit">
        {(
          [
            { id: 'Submitted for Review', label: `Pending Review (${counts.pending})` },
            { id: 'Revision Requested', label: `Revisions (${counts.revision})` },
            { id: 'Approved', label: `Approved (${counts.approved})` },
            { id: 'ALL', label: 'All Reviewable' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterStage(tab.id)}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              filterStage === tab.id
                ? 'bg-white text-[#0F401D] shadow-xs'
                : 'text-[#5B665F] hover:text-[#141D17]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Split Review Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-4">
          {queueItems.length === 0 ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-8 text-center text-xs text-[#5B665F]">
              No submissions in this review stage.
            </div>
          ) : (
            queueItems.map((item) => {
              const active = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`block w-full rounded-lg border p-4 text-left transition-colors ${
                    active
                      ? 'border-[#0F401D] bg-white'
                      : 'border-[#E4E2D8] bg-white hover:bg-[#FAF9F5]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#5B665F]">{item.format}</span>
                    <span
                      className={`font-medium ${
                        item.stage === 'Approved'
                          ? 'text-[#0F401D]'
                          : item.stage === 'Revision Requested'
                          ? 'text-[#6B1422]'
                          : 'text-[#9A6B06]'
                      }`}
                    >
                      {item.stage}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#141D17]">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-[#5B665F]">
                    By {getMemberName(item.ownerId)} ·{' '}
                    <span className="font-mono tabular-nums">
                      Target {item.targetPublishDate}
                    </span>
                  </p>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8">
          {!selected ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-12 text-center text-sm text-[#5B665F]">
              Select a submission from the queue to inspect copy, media, and review notes.
            </div>
          ) : (
            <div className="space-y-6 rounded-lg border border-[#E4E2D8] bg-white p-6">
              <div className="border-b border-[#ECEAE2] pb-4">
                <p className="text-xs font-medium text-[#0F401D]">
                  {selected.category} · {selected.format} · {selected.stage}
                </p>
                <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#141D17]">
                  {selected.title}
                </h2>
                <p className="mt-1 text-xs text-[#5B665F]">
                  Author: {getMemberName(selected.ownerId)} · Scheduled manual post:{' '}
                  <span className="font-mono tabular-nums text-[#141D17]">
                    {selected.targetPublishDate} {selected.targetPublishTime}
                  </span>
                </p>
              </div>

              {/* Deliverable Preview */}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                <div className="md:col-span-5">
                  <div className="aspect-[4/3] overflow-hidden rounded-md border border-[#E4E2D8] bg-[#FAF9F5]">
                    <ResilientImage
                      src={selected.visualAssetUrl}
                      alt={selected.title}
                      title={selected.format}
                    />
                  </div>
                  {selected.referenceLinks.length > 0 && (
                    <div className="mt-3 space-y-1">
                      <p className="text-[11px] font-semibold text-[#424E46]">
                        Reference Links
                      </p>
                      {selected.referenceLinks.map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-xs text-[#0F401D] hover:underline"
                        >
                          <span className="truncate">{url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-4 md:col-span-7">
                  <div>
                    <h3 className="text-xs font-semibold text-[#424E46]">
                      Caption Draft
                    </h3>
                    <div className="mt-1.5 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3.5 text-sm leading-relaxed text-[#141D17]">
                      {selected.caption}
                      {selected.hashtags && (
                        <p className="mt-2 text-xs font-medium text-[#0F401D]">
                          {selected.hashtags}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-[#424E46]">
                      Deliverable Notes
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B665F]">
                      {selected.deliverableNotes || 'No extra notes provided.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Review History Log */}
              <div className="border-t border-[#ECEAE2] pt-4">
                <h3 className="text-xs font-semibold text-[#141D17]">
                  Review &amp; Revision Thread
                </h3>
                {selected.reviewHistory.length === 0 ? (
                  <p className="mt-2 text-xs text-[#5B665F]">
                    No review remarks logged yet.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {selected.reviewHistory.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#141D17]">
                            {getMemberName(entry.authorId)} ({entry.role})
                          </span>
                          <span
                            className={`font-medium ${
                              entry.decision === 'Approved'
                                ? 'text-[#0F401D]'
                                : entry.decision === 'Revision Requested'
                                ? 'text-[#6B1422]'
                                : 'text-[#5B665F]'
                            }`}
                          >
                            {entry.decision} ·{' '}
                            <span className="font-mono tabular-nums">
                              {entry.createdAt.slice(0, 10)}
                            </span>
                          </span>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-[#424E46]">
                          {entry.text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Role-Specific Decision Controls */}
              {isTeamHead ? (
                <div className="border-t border-[#ECEAE2] pt-4">
                  <label className="block text-xs font-semibold text-[#141D17]">
                    Team Head Editorial Feedback
                  </label>
                  <textarea
                    rows={3}
                    value={feedbackNote}
                    onChange={(e) => setFeedbackNote(e.target.value)}
                    placeholder="Provide clear revision guidance or final manual posting notes..."
                    className="mt-1.5 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        reviewContentDecision(
                          selected.id,
                          'Revision Requested',
                          feedbackNote
                        );
                        setFeedbackNote('');
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-2 text-xs font-medium text-[#6B1422] hover:bg-[#F9E8EA] whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Request Revision</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        reviewContentDecision(
                          selected.id,
                          'Approved',
                          feedbackNote
                        );
                        setFeedbackNote('');
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Approve for Manual Posting</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="border-t border-[#ECEAE2] pt-4">
                  {selected.stage === 'Revision Requested' ? (
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-[#6B1422]">
                        Revisions requested by Team Head. Update copy/assets in Content Management or resubmit with notes below:
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={resubmitNote}
                          onChange={(e) => setResubmitNote(e.target.value)}
                          placeholder="Describe revisions completed..."
                          className="flex-1 rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                        />
                        <button
                          type="button"
                          onClick={() => setActiveModule('content')}
                          className="rounded-md border border-[#D5D4CB] px-3 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC] whitespace-nowrap"
                        >
                          Edit Material
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            submitContentForReview(selected.id, resubmitNote);
                            setResubmitNote('');
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Resubmit</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#5B665F]">
                      Approval authority is reserved for the Team Head. You will see feedback notes here once reviewed.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
