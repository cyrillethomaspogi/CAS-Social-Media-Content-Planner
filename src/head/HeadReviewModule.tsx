import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageSquareWarning,
  RotateCcw,
} from 'lucide-react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { UserProfile } from '../services/firebaseClient';
import {
  fetchDriveImageBlobUrl,
  readGoogleDocText,
  WorkspaceApiError,
} from '../services/googleWorkspace';
import {
  formatFirestoreTimestamp,
  HeadContentEntryDoc,
  submitHeadContentReview,
} from '../services/teamHeadFirestore';

interface HeadReviewModuleProps {
  profile: UserProfile;
  contents: HeadContentEntryDoc[];
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  getWorkspaceToken: () => string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onWorkspaceAuthExpired: (msg: string) => void;
}

type ReviewQueueFilter = 'For Review' | 'Draft' | 'Approved' | 'All';

export const HeadReviewModule: React.FC<HeadReviewModuleProps> = ({
  profile,
  contents,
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

  const [queueFilter, setQueueFilter] =
    useState<ReviewQueueFilter>('For Review');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const [docPreviewText, setDocPreviewText] = useState<string | null>(null);
  const [loadingDocPreview, setLoadingDocPreview] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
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
    setDocPreviewText(null);
    setFeedback('');
    setNotice(null);
    setErrorMsg(null);
  }, [selectedContent?.id]);

  useEffect(() => {
    return () => {
      Object.values(previewUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [previewUrls]);

  useEffect(() => {
    if (!selectedContent || !workspaceConnected) return;
    const token = getWorkspaceToken();
    if (!token) return;

    let cancelled = false;
    selectedContent.driveAssets
      .filter((a) => !previewUrls[a.fileId])
      .forEach(async (asset) => {
        try {
          const url = await fetchDriveImageBlobUrl(token, asset.fileId);
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          setPreviewUrls((prev) => ({ ...prev, [asset.fileId]: url }));
        } catch {
          // Non-fatal preview skip
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedContent, workspaceConnected, getWorkspaceToken, previewUrls]);

  const handleLoadDocPreview = async () => {
    if (!selectedContent?.googleDocId) return;
    setErrorMsg(null);
    setLoadingDocPreview(true);
    try {
      let token = getWorkspaceToken();
      if (!token) token = await onConnectWorkspace();
      if (!token) {
        throw new Error(
          'Connect Google Docs to preview the written caption directly inside Review & Approval.'
        );
      }
      const data = await readGoogleDocText(token, selectedContent.googleDocId);
      setDocPreviewText(data.text || '(Document is currently empty)');
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Docs session expired. Reconnect to inspect document text.'
        );
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load Google Doc preview.'
      );
    } finally {
      setLoadingDocPreview(false);
    }
  };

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
          Inspect submitted Google Docs captions and Google Drive graphics, approve ready posts, or request revisions with clear feedback.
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
                Inspect the linked Google Doc caption, Drive graphics, and review history before approving or requesting revisions.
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
                  <p className="mt-3 rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3 text-xs leading-relaxed text-[#424E46]">
                    {selectedContent.brief}
                  </p>
                )}
              </div>

              {/* Google Doc Inspection */}
              <div className="space-y-3 border-b border-[#ECEAE2] pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#141D17]">
                    Linked Google Doc Caption
                  </h3>
                  {!workspaceConnected && (
                    <GoogleSignInButton
                      onClick={() => void onConnectWorkspace()}
                      disabled={workspaceConnecting}
                      label="Connect Google Docs"
                    />
                  )}
                </div>

                {selectedContent.googleDocUrl ? (
                  <div className="space-y-3 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F401D]">
                        {selectedContent.googleDocTitle ||
                          selectedContent.title}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={selectedContent.googleDocUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14]"
                        >
                          <span>Open in Google Docs</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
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
                        <button
                          type="button"
                          onClick={() => void handleLoadDocPreview()}
                          disabled={loadingDocPreview}
                          className="inline-flex items-center gap-1 rounded-md border border-[#0F401D] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F401D]"
                        >
                          {loadingDocPreview && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          <span>Read Caption Text</span>
                        </button>
                      </div>
                    </div>

                    {docPreviewText !== null && (
                      <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded border border-[#D5D4CB] bg-white p-3.5 text-xs leading-relaxed text-[#141D17]">
                        {docPreviewText}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#6B1422]">
                    No Google Doc has been linked to this content yet.
                  </p>
                )}
              </div>

              {/* Google Drive Assets Inspection */}
              <div className="space-y-3 border-b border-[#ECEAE2] pb-5">
                <h3 className="text-xs font-semibold text-[#141D17]">
                  Google Drive Visual Attachments ({selectedContent.driveAssets.length})
                </h3>
                {selectedContent.driveAssets.length === 0 ? (
                  <p className="text-xs text-[#5B665F]">
                    No Google Drive visual files attached.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedContent.driveAssets.map((asset) => (
                      <div
                        key={asset.fileId}
                        className="overflow-hidden rounded-md border border-[#E4E2D8]"
                      >
                        <div className="flex h-32 items-center justify-center bg-[#F3F2EC]">
                          {previewUrls[asset.fileId] ? (
                            <img
                              src={previewUrls[asset.fileId]}
                              alt={asset.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="h-5 w-5 text-[#9B9E9F]" />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 p-2.5 text-xs">
                          <span className="truncate font-medium">
                            {asset.name}
                          </span>
                          <a
                            href={asset.url}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 font-medium text-[#0F401D] hover:underline"
                          >
                            Open
                          </a>
                        </div>
                      </div>
                    ))}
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
