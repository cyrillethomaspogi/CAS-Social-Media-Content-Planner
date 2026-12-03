import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  MessageSquareWarning,
  RotateCcw,
} from 'lucide-react';
import { UserProfile } from '../services/firebaseClient';
import {
  formatFirestoreTimestamp,
  HeadContentEntryDoc,
  submitHeadContentReview,
} from '../services/teamHeadFirestore';

interface HeadReviewModuleProps {
  profile: UserProfile;
  contents: HeadContentEntryDoc[];
}

type ReviewQueueFilter = 'For Review' | 'Draft' | 'Approved' | 'All';

function toSafeHttpsUrl(url: string): string {
  return url.startsWith('https://') ? url : '';
}

export const HeadReviewModule: React.FC<HeadReviewModuleProps> = ({
  profile,
  contents,
}) => {
  const activeContents = useMemo(
    () => contents.filter((c) => !c.archived),
    [contents]
  );

  const [queueFilter, setQueueFilter] =
    useState<ReviewQueueFilter>('For Review');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const queueItems = useMemo(() => {
    if (queueFilter === 'All') return activeContents;
    return activeContents.filter((c) => c.status === queueFilter);
  }, [activeContents, queueFilter]);

  const selectedContent = useMemo(
    () => activeContents.find((c) => c.id === selectedId) || null,
    [activeContents, selectedId]
  );

  useEffect(() => {
    setFeedback('');
    setNotice(null);
    setErrorMsg(null);
  }, [selectedContent?.id]);

  const handleDecision = async (
    decision: 'Approved' | 'Revision Requested' | 'Returned to Creator'
  ) => {
    if (!selectedContent) return;
    if (decision !== 'Approved' && !feedback.trim()) {
      setErrorMsg(
        'Please include review notes or revision feedback before returning content to the creator.'
      );
      return;
    }

    setErrorMsg(null);
    setNotice(null);
    setSubmittingDecision(true);
    try {
      await submitHeadContentReview(
        profile,
        selectedContent,
        decision,
        feedback
      );
      setFeedback('');
      setNotice(
        decision === 'Approved'
          ? `"${selectedContent.title}" is now Approved and the creator has been notified. Ready for manual Facebook posting.`
          : `Decision "${decision}" recorded and sent to ${selectedContent.ownerName}.`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to record review decision.'
      );
    } finally {
      setSubmittingDecision(false);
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

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E4E2D8] pb-5">
        <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
          Review and Approval
        </h1>
        <p className="mt-1 text-sm text-[#424E46]">
          Inspect submitted content briefs, linked document drafts, and asset references, approve ready posts, or request revisions with clear feedback.
        </p>
      </div>

      {/* Manual Facebook Publishing Disclaimer */}
      <div className="rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
        <strong>Editorial Gate:</strong> Approving content marks it ready for manual posting on the official CAS Facebook Page. CAS Content Hub never auto-publishes to Facebook.
      </div>

      {/* Queue Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'For Review', label: 'Awaiting Review' },
            { id: 'Draft', label: 'Draft / Revision' },
            { id: 'Approved', label: 'Approved' },
            { id: 'All', label: 'All Active Content' },
          ] as const
        ).map((tab) => {
          const count =
            tab.id === 'All'
              ? activeContents.length
              : activeContents.filter((c) => c.status === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setQueueFilter(tab.id)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                queueFilter === tab.id
                  ? 'border-[#0F401D] bg-[#0F401D] text-white'
                  : 'border-[#E4E2D8] bg-white text-[#424E46] hover:bg-[#F3F2EC]'
              }`}
            >
              {tab.label}{' '}
              <span className="ml-1 font-mono tabular-nums opacity-85">
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Queue List */}
        <div className="space-y-2.5 lg:col-span-5">
          {queueItems.length === 0 ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-8 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#0F401D]/60" />
              <p className="mt-2 text-sm font-medium text-[#141D17]">
                No items in this review queue
              </p>
            </div>
          ) : (
            queueItems.map((item) => {
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full rounded-lg border p-4 text-left transition-colors ${
                    active
                      ? 'border-[#0F401D] bg-[#F2F7F3]'
                      : 'border-[#E4E2D8] bg-white hover:border-[#B6C4B9]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#141D17]">
                      {item.title}
                    </p>
                    <span className="shrink-0 text-[11px] font-semibold text-[#6B1422]">
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#5B665F]">
                    Creator: <strong className="text-[#141D17]">{item.ownerName}</strong> ·{' '}
                    {item.category}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-[#5B665F]">
                    Updated {formatFirestoreTimestamp(item.updatedAt)}
                    {item.targetDate ? ` · Target ${item.targetDate}` : ''}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Review Workspace */}
        <div className="lg:col-span-7">
          {!selectedContent ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-[#D5D4CB] bg-white p-8 text-center">
              <FileText className="h-8 w-8 text-[#9B9E9F]" />
              <p className="mt-3 font-editorial text-lg font-semibold text-[#141D17]">
                Select a submission to review
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#5B665F]">
                Inspect the content brief, linked document URL, attached asset references, and review history before approving or requesting revisions.
              </p>
            </div>
          ) : (
            <div className="space-y-6 rounded-lg border border-[#E4E2D8] bg-white p-6">
              {errorMsg && (
                <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
                  {errorMsg}
                </div>
              )}
              {notice && (
                <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-2.5 text-xs text-[#0F401D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}

              <div className="border-b border-[#ECEAE2] pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#6B1422]">
                    {selectedContent.category} · Current Status:{' '}
                    {selectedContent.status}
                  </span>
                  <span className="font-mono text-[11px] text-[#5B665F]">
                    Updated {formatFirestoreTimestamp(selectedContent.updatedAt)}
                  </span>
                </div>
                <h2 className="mt-1 font-editorial text-xl font-semibold text-[#141D17]">
                  {selectedContent.title}
                </h2>
                <p className="mt-1 text-xs text-[#424E46]">
                  Submitted by <strong>{selectedContent.ownerName}</strong>
                  {selectedContent.targetDate
                    ? ` · Target Date: ${selectedContent.targetDate}`
                    : ''}
                </p>
                {selectedContent.brief && (
                  <p className="mt-3 whitespace-pre-wrap rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3 text-xs leading-relaxed text-[#424E46]">
                    {selectedContent.brief}
                  </p>
                )}
              </div>

              {/* Linked Document Inspection */}
              <div className="space-y-3 border-b border-[#ECEAE2] pb-5">
                <h3 className="text-xs font-semibold text-[#141D17]">
                  Linked Document Draft
                </h3>

                {selectedContent.googleDocUrl ? (
                  <div className="space-y-3 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F401D]">
                        {selectedContent.googleDocTitle ||
                          selectedContent.title}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {toSafeHttpsUrl(selectedContent.googleDocUrl) && (
                          <a
                            href={toSafeHttpsUrl(selectedContent.googleDocUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14]"
                          >
                            <span>Open Document</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              selectedContent.id,
                              selectedContent.googleDocUrl
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141D17]"
                        >
                          {copiedId === selectedContent.id ? (
                            <Check className="h-3 w-3 text-[#0F401D]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {copiedId === selectedContent.id
                              ? 'Copied'
                              : 'Copy Link'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#5B665F]">
                    No external document link attached to this submission.
                  </p>
                )}
              </div>

              {/* Linked Google Drive Folder */}
              <div className="space-y-3 border-b border-[#ECEAE2] pb-5">
                <h3 className="text-xs font-semibold text-[#141D17]">
                  Google Drive Media Folder
                </h3>
                {selectedContent.driveFolderUrl ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] p-4">
                    <div className="flex min-w-0 items-center gap-2">
                      <FolderOpen className="h-4 w-4 shrink-0 text-[#0F401D]" />
                      <span className="truncate font-mono text-[11px] text-[#0F401D]">
                        {selectedContent.driveFolderUrl}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {toSafeHttpsUrl(selectedContent.driveFolderUrl) && (
                        <a
                          href={toSafeHttpsUrl(selectedContent.driveFolderUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14]"
                        >
                          <span>Open Folder</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            `drive_${selectedContent.id}`,
                            selectedContent.driveFolderUrl || ''
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141D17]"
                      >
                        {copiedId === `drive_${selectedContent.id}` ? (
                          <Check className="h-3 w-3 text-[#0F401D]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>
                          {copiedId === `drive_${selectedContent.id}`
                            ? 'Copied for GC!'
                            : 'Copy Link for GC'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#5B665F]">
                    No Google Drive folder link attached to this submission.
                  </p>
                )}
              </div>

              {/* Attached Visual Assets Inspection */}
              <div className="space-y-3 border-b border-[#ECEAE2] pb-5">
                <h3 className="text-xs font-semibold text-[#141D17]">
                  Visual Attachments ({selectedContent.driveAssets.length})
                </h3>
                {selectedContent.driveAssets.length === 0 ? (
                  <p className="text-xs text-[#5B665F]">
                    No external visual links attached.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedContent.driveAssets.map((asset) => {
                      const safeAssetUrl = toSafeHttpsUrl(asset.url);
                      return (
                        <div
                          key={asset.fileId}
                          className="flex items-center justify-between gap-2 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <ImageIcon className="h-4 w-4 shrink-0 text-[#5B665F]" />
                            <span className="truncate font-medium text-[#141D17]">
                              {asset.name}
                            </span>
                          </div>
                          {safeAssetUrl && (
                            <a
                              href={safeAssetUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 font-medium text-[#0F401D] hover:underline"
                            >
                              <span>Open</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Decision & Feedback Form */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-[#141D17]">
                  Team Head Review Notes / Revision Feedback
                </label>
                <textarea
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Write approval notes or specific revision instructions for the creator..."
                  className="w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={submittingDecision}
                    onClick={() => void handleDecision('Approved')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Approve Content</span>
                  </button>

                  <button
                    type="button"
                    disabled={submittingDecision}
                    onClick={() => void handleDecision('Revision Requested')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#C48F14] bg-[#FCF7E8] px-4 py-2 text-xs font-medium text-[#6F4D02] hover:bg-[#F7ECC8] disabled:opacity-60"
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5" />
                    <span>Request Revision</span>
                  </button>

                  <button
                    type="button"
                    disabled={submittingDecision}
                    onClick={() => void handleDecision('Returned to Creator')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-2 text-xs font-medium text-[#6B1422] hover:bg-[#F9E6E8] disabled:opacity-60"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Return to Creator</span>
                  </button>
                </div>
              </div>

              {/* Review History */}
              {(selectedContent.reviewHistory || []).length > 0 && (
                <div className="space-y-2 border-t border-[#ECEAE2] pt-4">
                  <h3 className="text-xs font-semibold text-[#141D17]">
                    Review History
                  </h3>
                  <div className="space-y-2">
                    {[...(selectedContent.reviewHistory || [])]
                      .reverse()
                      .map((rev) => (
                        <div
                          key={rev.id}
                          className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#141D17]">
                              {rev.decision} · {rev.reviewerName}
                            </span>
                            <span className="font-mono text-[10px] text-[#5B665F]">
                              {new Date(rev.timestamp).toLocaleString()}
                            </span>
                          </div>
                          {rev.feedback && (
                            <p className="mt-1 text-[#424E46]">
                              {rev.feedback}
                            </p>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
