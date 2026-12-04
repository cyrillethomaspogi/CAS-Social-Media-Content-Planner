import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  Loader2,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { isStaffAdminProfile, UserProfile } from '../services/firebaseClient';
import {
  announcePollWinner,
  archiveContentPoll,
  closeContentPoll,
  ContentPollDoc,
  createContentPoll,
  deleteContentPoll,
  derivePollDisplayState,
  formatPollTimestamp,
  PollDisplayState,
  PollSelectionMode,
  PollVoteDoc,
  submitPollVote,
  toDatetimeLocalValue,
  updateContentPoll,
} from '../services/seriesAndVotingFirestore';
import { extractTimestampMillis } from '../services/teamHeadFirestore';

interface ContentVotingModuleProps {
  profile: UserProfile;
  polls: ContentPollDoc[];
  pollVotes: PollVoteDoc[];
}

interface DraftOptionRow {
  id: string;
  label: string;
  description: string;
}

const POLL_STATE_SURFACE: Record<PollDisplayState, string> = {
  Open: 'border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]',
  Upcoming: 'border-[#C48F14]/40 bg-[#FCF9EE] text-[#6F4D02]',
  Closed: 'border-[#E6C4C8] bg-[#FDF4F4] text-[#6B1422]',
  Archived: 'border-[#D5D4CB] bg-[#F3F2EC] text-[#5B665F]',
};

function defaultDeadlineLocal(hoursAhead = 48): string {
  const d = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function defaultStartLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatTimeRemaining(deadlineTs: unknown, nowMs: number): string {
  const ms = extractTimestampMillis(deadlineTs);
  if (!ms) return '';
  const diff = ms - nowMs;
  if (diff <= 0) return 'Deadline passed';
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

export const ContentVotingModule: React.FC<ContentVotingModuleProps> = ({
  profile,
  polls,
  pollVotes,
}) => {
  const isAdmin = isStaffAdminProfile(profile);

  // Live clock tick so polls automatically transition between Upcoming -> Open -> Closed
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Navigation & Filters
  const [viewTab, setViewTab] = useState<'active' | 'history'>('active');
  const [activeStateFilter, setActiveStateFilter] = useState<
    'all' | 'Open' | 'Upcoming'
  >('all');
  const [historyStateFilter, setHistoryStateFilter] = useState<
    'all' | 'Closed' | 'Archived'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Draft selections per poll before user clicks Submit/Update Vote
  const [draftSelections, setDraftSelections] = useState<
    Record<string, string[]>
  >({});
  const [votingBusyPollId, setVotingBusyPollId] = useState<string | null>(null);
  const [pollFeedback, setPollFeedback] = useState<
    Record<string, { type: 'success' | 'error'; message: string }>
  >({});

  // Global module banner
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Create / Edit Poll Modal
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [editingPoll, setEditingPoll] = useState<ContentPollDoc | null>(null);
  const [pollTitle, setPollTitle] = useState('');
  const [pollDescription, setPollDescription] = useState('');
  const [pollOptions, setPollOptions] = useState<DraftOptionRow[]>([]);
  const [pollSelectionMode, setPollSelectionMode] =
    useState<PollSelectionMode>('single');
  const [pollMaxSelections, setPollMaxSelections] = useState<number>(2);
  const [pollStartImmediately, setPollStartImmediately] = useState(true);
  const [pollOpensAtInput, setPollOpensAtInput] = useState('');
  const [pollDeadlineInput, setPollDeadlineInput] = useState('');
  const [pollFormError, setPollFormError] = useState<string | null>(null);
  const [pollFormBusy, setPollFormBusy] = useState(false);

  // Announce Winner Modal
  const [winnerModalPoll, setWinnerModalPoll] =
    useState<ContentPollDoc | null>(null);
  const [winnerOptionId, setWinnerOptionId] = useState('');
  const [winnerNoteInput, setWinnerNoteInput] = useState('');
  const [winnerFormError, setWinnerFormError] = useState<string | null>(null);
  const [winnerFormBusy, setWinnerFormBusy] = useState(false);

  // Confirm Dialogs
  const [confirmClosePoll, setConfirmClosePoll] =
    useState<ContentPollDoc | null>(null);
  const [confirmDeletePoll, setConfirmDeletePoll] =
    useState<ContentPollDoc | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Group votes by pollId
  const votesByPollId = useMemo(() => {
    const map = new Map<string, PollVoteDoc[]>();
    pollVotes.forEach((v) => {
      const list = map.get(v.pollId) || [];
      list.push(v);
      map.set(v.pollId, list);
    });
    return map;
  }, [pollVotes]);

  const pollSummaries = useMemo(() => {
    let openCount = 0;
    let upcomingCount = 0;
    let historyCount = 0;
    let myVotesCount = 0;

    polls.forEach((poll) => {
      const state = derivePollDisplayState(poll, nowMs);
      if (state === 'Open') openCount += 1;
      else if (state === 'Upcoming') upcomingCount += 1;
      else historyCount += 1;

      const votes = votesByPollId.get(poll.id) || [];
      if (votes.some((v) => v.voterUid === profile.uid)) {
        myVotesCount += 1;
      }
    });

    return { openCount, upcomingCount, historyCount, myVotesCount };
  }, [polls, votesByPollId, profile.uid, nowMs]);

  const filteredPolls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return polls
      .map((poll) => ({
        poll,
        state: derivePollDisplayState(poll, nowMs),
      }))
      .filter(({ poll, state }) => {
        if (viewTab === 'active') {
          if (state !== 'Open' && state !== 'Upcoming') return false;
          if (activeStateFilter !== 'all' && state !== activeStateFilter) {
            return false;
          }
        } else {
          if (state !== 'Closed' && state !== 'Archived') return false;
          if (historyStateFilter !== 'all' && state !== historyStateFilter) {
            return false;
          }
        }
        if (!q) return true;
        const matchOption = poll.options.some(
          (o) =>
            o.label.toLowerCase().includes(q) ||
            (o.description || '').toLowerCase().includes(q)
        );
        return (
          poll.title.toLowerCase().includes(q) ||
          poll.description.toLowerCase().includes(q) ||
          poll.createdByName.toLowerCase().includes(q) ||
          matchOption
        );
      })
      .sort((a, b) => {
        // Put Open ahead of Upcoming; Closed ahead of Archived
        const rank: Record<PollDisplayState, number> = {
          Open: 0,
          Upcoming: 1,
          Closed: 2,
          Archived: 3,
        };
        if (rank[a.state] !== rank[b.state]) {
          return rank[a.state] - rank[b.state];
        }
        if (a.state === 'Open' && b.state === 'Open') {
          return (
            extractTimestampMillis(a.poll.deadlineAt) -
            extractTimestampMillis(b.poll.deadlineAt)
          );
        }
        return (
          extractTimestampMillis(b.poll.createdAt) -
          extractTimestampMillis(a.poll.createdAt)
        );
      });
  }, [
    polls,
    nowMs,
    viewTab,
    activeStateFilter,
    historyStateFilter,
    searchQuery,
  ]);

  const openCreatePollModal = () => {
    setEditingPoll(null);
    setPollTitle('');
    setPollDescription('');
    setPollOptions([
      { id: 'opt_1', label: '', description: '' },
      { id: 'opt_2', label: '', description: '' },
      { id: 'opt_3', label: '', description: '' },
    ]);
    setPollSelectionMode('single');
    setPollMaxSelections(2);
    setPollStartImmediately(true);
    setPollOpensAtInput(defaultStartLocal());
    setPollDeadlineInput(defaultDeadlineLocal(48));
    setPollFormError(null);
    setPollModalOpen(true);
  };

  const openEditPollModal = (poll: ContentPollDoc) => {
    setEditingPoll(poll);
    setPollTitle(poll.title);
    setPollDescription(poll.description || '');
    setPollOptions(
      poll.options.map((opt) => ({
        id: opt.id,
        label: opt.label,
        description: opt.description || '',
      }))
    );
    setPollSelectionMode(poll.selectionMode);
    setPollMaxSelections(Math.max(2, poll.maxSelections || 2));
    const opensMs = extractTimestampMillis(poll.opensAt);
    const isFutureStart = opensMs > Date.now() + 60000;
    setPollStartImmediately(!isFutureStart);
    setPollOpensAtInput(
      toDatetimeLocalValue(poll.opensAt) || defaultStartLocal()
    );
    setPollDeadlineInput(
      toDatetimeLocalValue(poll.deadlineAt) || defaultDeadlineLocal(48)
    );
    setPollFormError(null);
    setPollModalOpen(true);
  };

  const addDraftOptionRow = () => {
    if (pollOptions.length >= 12) return;
    setPollOptions((prev) => [
      ...prev,
      {
        id: `opt_${prev.length + 1}_${Date.now().toString(36)}`,
        label: '',
        description: '',
      },
    ]);
  };

  const removeDraftOptionRow = (index: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSavePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    setPollFormError(null);

    if (pollTitle.trim().length < 3) {
      setPollFormError('Please enter a poll title of at least 3 characters.');
      return;
    }

    const nonEmptyOptions = pollOptions.filter(
      (opt) => opt.label.trim().length > 0
    );
    if (nonEmptyOptions.length < 2) {
      setPollFormError('Please provide at least two non-empty voting options.');
      return;
    }

    const deadlineDate = new Date(pollDeadlineInput);
    if (Number.isNaN(deadlineDate.getTime())) {
      setPollFormError('Please enter a valid voting deadline.');
      return;
    }

    let opensAtDate: Date;
    if (pollStartImmediately) {
      opensAtDate = editingPoll
        ? new Date(
            Math.min(
              extractTimestampMillis(editingPoll.opensAt) || Date.now() - 2000,
              Date.now() - 2000
            )
          )
        : new Date(Date.now() - 2000);
    } else {
      opensAtDate = new Date(pollOpensAtInput);
      if (Number.isNaN(opensAtDate.getTime())) {
        setPollFormError('Please enter a valid poll opening time.');
        return;
      }
    }

    if (deadlineDate.getTime() <= opensAtDate.getTime()) {
      setPollFormError('Voting deadline must be after the poll start time.');
      return;
    }

    if (deadlineDate.getTime() <= Date.now() && !editingPoll) {
      setPollFormError('For a new poll, the voting deadline must be in the future.');
      return;
    }

    const clampedMax =
      pollSelectionMode === 'single'
        ? 1
        : Math.min(nonEmptyOptions.length, Math.max(2, pollMaxSelections));

    setPollFormBusy(true);
    try {
      if (editingPoll) {
        await updateContentPoll(profile, editingPoll, {
          title: pollTitle,
          description: pollDescription,
          options: nonEmptyOptions,
          selectionMode: pollSelectionMode,
          maxSelections: clampedMax,
          opensAtDate,
          deadlineDate,
        });
        setBannerSuccess(`Updated poll "${pollTitle.trim()}".`);
      } else {
        await createContentPoll(profile, {
          title: pollTitle,
          description: pollDescription,
          options: nonEmptyOptions,
          selectionMode: pollSelectionMode,
          maxSelections: clampedMax,
          opensAtDate: pollStartImmediately ? null : opensAtDate,
          deadlineDate,
        });
        setBannerSuccess(`Published voting poll "${pollTitle.trim()}".`);
        setViewTab('active');
      }
      setPollModalOpen(false);
    } catch (err) {
      setPollFormError(
        err instanceof Error ? err.message : 'Unable to save poll.'
      );
    } finally {
      setPollFormBusy(false);
    }
  };

  const togglePollSelection = (
    poll: ContentPollDoc,
    optionId: string,
    currentCommitted: string[]
  ) => {
    const state = derivePollDisplayState(poll, nowMs);
    if (state !== 'Open') return;

    setPollFeedback((prev) => {
      if (!prev[poll.id]) return prev;
      const next = { ...prev };
      delete next[poll.id];
      return next;
    });

    setDraftSelections((prev) => {
      const existing = prev[poll.id] ?? currentCommitted;
      if (poll.selectionMode === 'single') {
        return { ...prev, [poll.id]: [optionId] };
      }

      if (existing.includes(optionId)) {
        return {
          ...prev,
          [poll.id]: existing.filter((id) => id !== optionId),
        };
      }

      if (existing.length >= poll.maxSelections) {
        setPollFeedback((fb) => ({
          ...fb,
          [poll.id]: {
            type: 'error',
            message: `You can select at most ${poll.maxSelections} options for this poll.`,
          },
        }));
        return prev;
      }

      return {
        ...prev,
        [poll.id]: [...existing, optionId],
      };
    });
  };

  const handleSubmitVote = async (
    poll: ContentPollDoc,
    selectedIds: string[],
    hadVotedBefore: boolean
  ) => {
    setBannerError(null);
    setVotingBusyPollId(poll.id);
    setPollFeedback((prev) => {
      const next = { ...prev };
      delete next[poll.id];
      return next;
    });

    try {
      await submitPollVote(profile, poll, selectedIds);
      setDraftSelections((prev) => {
        const next = { ...prev };
        delete next[poll.id];
        return next;
      });
      setPollFeedback((prev) => ({
        ...prev,
        [poll.id]: {
          type: 'success',
          message: hadVotedBefore
            ? 'Your updated vote has been recorded.'
            : 'Your vote has been recorded.',
        },
      }));
    } catch (err) {
      setPollFeedback((prev) => ({
        ...prev,
        [poll.id]: {
          type: 'error',
          message:
            err instanceof Error ? err.message : 'Unable to record your vote.',
        },
      }));
    } finally {
      setVotingBusyPollId(null);
    }
  };

  const openAnnounceWinnerModal = (poll: ContentPollDoc) => {
    const votes = votesByPollId.get(poll.id) || [];
    const counts = new Map<string, number>();
    votes.forEach((v) => {
      v.selectedOptionIds.forEach((optId) => {
        counts.set(optId, (counts.get(optId) || 0) + 1);
      });
    });

    const sortedOptions = [...poll.options].sort(
      (a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0)
    );
    setWinnerModalPoll(poll);
    setWinnerOptionId(
      poll.winningOptionId || sortedOptions[0]?.id || poll.options[0]?.id || ''
    );
    setWinnerNoteInput(poll.winnerNote || '');
    setWinnerFormError(null);
  };

  const handleAnnounceWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!winnerModalPoll) return;
    if (!winnerOptionId) {
      setWinnerFormError('Please choose the winning option.');
      return;
    }

    setWinnerFormBusy(true);
    setWinnerFormError(null);
    try {
      await announcePollWinner(
        profile,
        winnerModalPoll,
        winnerOptionId,
        winnerNoteInput
      );
      setBannerSuccess(
        `Announced winning option for "${winnerModalPoll.title}".`
      );
      setWinnerModalPoll(null);
    } catch (err) {
      setWinnerFormError(
        err instanceof Error ? err.message : 'Unable to announce winner.'
      );
    } finally {
      setWinnerFormBusy(false);
    }
  };

  const handleClosePollConfirm = async () => {
    if (!confirmClosePoll) return;
    setConfirmBusy(true);
    setBannerError(null);
    try {
      await closeContentPoll(profile, confirmClosePoll);
      setBannerSuccess(`Closed voting for "${confirmClosePoll.title}".`);
      setConfirmClosePoll(null);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to close poll.'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleArchiveToggle = async (
    poll: ContentPollDoc,
    archived: boolean
  ) => {
    setBannerError(null);
    try {
      await archiveContentPoll(profile, poll, archived);
      setBannerSuccess(
        archived
          ? `Archived "${poll.title}" into Poll History.`
          : `Restored "${poll.title}" to Closed history.`
      );
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed updating poll archive state.'
      );
    }
  };

  const handleDeletePollConfirm = async () => {
    if (!confirmDeletePoll) return;
    setConfirmBusy(true);
    setBannerError(null);
    try {
      const associatedVotes = votesByPollId.get(confirmDeletePoll.id) || [];
      await deleteContentPoll(profile, confirmDeletePoll, associatedVotes);
      setBannerSuccess(`Deleted poll "${confirmDeletePoll.title}".`);
      setConfirmDeletePoll(null);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to delete poll.'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E2D8] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6B1422]">
            Team Ideas &amp; Concept Polls
          </p>
          <h1 className="font-editorial mt-1 text-2xl font-semibold tracking-tight text-[#141D17] sm:text-3xl">
            Content Voting
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#424E46]">
            Vote on proposed CAS content ideas, event themes, and campaign
            concepts before production begins.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreatePollModal}
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0A2E14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F401D]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Create Poll</span>
          </button>
        )}
      </div>

      {/* Feedback Banners */}
      {bannerError && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            aria-label="Dismiss error"
            className="rounded p-1 hover:bg-[#F9E5E7]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {bannerSuccess && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{bannerSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerSuccess(null)}
            aria-label="Dismiss message"
            className="rounded p-1 hover:bg-[#E6ECE5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-md border border-[#E4E2D8] bg-white px-4 py-3.5">
          <p className="text-[11px] font-medium text-[#5B665F]">Open Polls</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F401D]">
            {pollSummaries.openCount}
          </p>
        </div>
        <div className="rounded-md border border-[#E4E2D8] bg-white px-4 py-3.5">
          <p className="text-[11px] font-medium text-[#5B665F]">Upcoming</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#6F4D02]">
            {pollSummaries.upcomingCount}
          </p>
        </div>
        <div className="rounded-md border border-[#E4E2D8] bg-white px-4 py-3.5">
          <p className="text-[11px] font-medium text-[#5B665F]">Poll History</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141D17]">
            {pollSummaries.historyCount}
          </p>
        </div>
        <div className="rounded-md border border-[#E4E2D8] bg-white px-4 py-3.5">
          <p className="text-[11px] font-medium text-[#5B665F]">Your Votes Cast</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#6B1422]">
            {pollSummaries.myVotesCount}
          </p>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col gap-3 rounded-md border border-[#E4E2D8] bg-white p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewTab('active')}
            className={`inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-md border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              viewTab === 'active'
                ? 'border-[#0F401D] bg-[#E6ECE5] text-[#0F401D]'
                : 'border-[#E4E2D8] bg-[#FAF9F5] text-[#424E46] hover:bg-[#F3F2EC]'
            }`}
          >
            <Vote className="h-3.5 w-3.5 shrink-0" />
            <span>Active &amp; Upcoming</span>
            <span className="font-mono text-[11px] tabular-nums">
              ({pollSummaries.openCount + pollSummaries.upcomingCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewTab('history')}
            className={`inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-md border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              viewTab === 'history'
                ? 'border-[#0F401D] bg-[#E6ECE5] text-[#0F401D]'
                : 'border-[#E4E2D8] bg-[#FAF9F5] text-[#424E46] hover:bg-[#F3F2EC]'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>Poll History</span>
            <span className="font-mono text-[11px] tabular-nums">
              ({pollSummaries.historyCount})
            </span>
          </button>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B665F]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search polls or options..."
              aria-label="Search polls"
              className="w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] py-2 pl-9 pr-3 text-xs text-[#141D17] placeholder:text-[#7B847E] focus:border-[#0F401D] focus:bg-white focus:outline-none"
            />
          </div>

          {viewTab === 'active' ? (
            <select
              value={activeStateFilter}
              onChange={(e) =>
                setActiveStateFilter(
                  e.target.value as 'all' | 'Open' | 'Upcoming'
                )
              }
              aria-label="Filter active polls by state"
              className="rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17] focus:border-[#0F401D] focus:outline-none"
            >
              <option value="all">All Active States</option>
              <option value="Open">Open for Voting</option>
              <option value="Upcoming">Upcoming</option>
            </select>
          ) : (
            <select
              value={historyStateFilter}
              onChange={(e) =>
                setHistoryStateFilter(
                  e.target.value as 'all' | 'Closed' | 'Archived'
                )
              }
              aria-label="Filter poll history by state"
              className="rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17] focus:border-[#0F401D] focus:outline-none"
            >
              <option value="all">Closed &amp; Archived</option>
              <option value="Closed">Closed Only</option>
              <option value="Archived">Archived Only</option>
            </select>
          )}
        </div>
      </div>

      {/* Polls List */}
      {filteredPolls.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#D5D4CB] bg-white px-6 py-12 text-center">
          <Vote className="mx-auto h-8 w-8 text-[#5B665F]" />
          <h2 className="font-editorial mt-3 text-lg font-semibold text-[#141D17]">
            {polls.length === 0
              ? 'No content polls created yet'
              : viewTab === 'active'
              ? 'No open or upcoming polls match your filters'
              : 'No closed or archived polls in history'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#5B665F]">
            {viewTab === 'active'
              ? isAdmin
                ? 'Launch a poll so team members can vote on upcoming campaign concepts, themes, and video ideas.'
                : 'Check back soon or review completed decisions in Poll History.'
              : 'Polls automatically move to Poll History once they close or pass their voting deadline.'}
          </p>
          {isAdmin && polls.length === 0 && (
            <button
              type="button"
              onClick={openCreatePollModal}
              className="mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2E14]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create First Poll</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {filteredPolls.map(({ poll, state }) => {
            const votes = votesByPollId.get(poll.id) || [];
            const myVote = votes.find((v) => v.voterUid === profile.uid);
            const committedIds = myVote?.selectedOptionIds || [];
            const currentSelection = draftSelections[poll.id] ?? committedIds;
            const totalBallots = votes.length;

            const optionVoteCounts = new Map<string, number>();
            let totalOptionSelections = 0;
            votes.forEach((v) => {
              v.selectedOptionIds.forEach((optId) => {
                optionVoteCounts.set(
                  optId,
                  (optionVoteCounts.get(optId) || 0) + 1
                );
                totalOptionSelections += 1;
              });
            });

            const maxVoteCount = poll.options.reduce(
              (best, opt) => Math.max(best, optionVoteCounts.get(opt.id) || 0),
              0
            );

            const isVotingOpen = state === 'Open';
            const canAnnounceWinner =
              isAdmin || poll.createdByUid === profile.uid;
            const feedback = pollFeedback[poll.id];
            const selectionHasChanged =
              currentSelection.length !== committedIds.length ||
              currentSelection.some((id) => !committedIds.includes(id));

            return (
              <article
                key={poll.id}
                className="rounded-md border border-[#E4E2D8] bg-white p-5 sm:p-6"
              >
                {/* Poll Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ECEAE2] pb-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold ${POLL_STATE_SURFACE[state]}`}
                      >
                        {state === 'Open' && <Vote className="h-3 w-3" />}
                        {state === 'Upcoming' && <Clock className="h-3 w-3" />}
                        {state === 'Closed' && <Lock className="h-3 w-3" />}
                        {state === 'Archived' && (
                          <Archive className="h-3 w-3" />
                        )}
                        <span>{state}</span>
                      </span>

                      <span className="text-[11px] font-medium text-[#5B665F]">
                        {poll.selectionMode === 'single'
                          ? 'Single choice · Vote for 1 option'
                          : `Multiple choice · Select up to ${poll.maxSelections} options`}
                      </span>

                      {myVote && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F401D]">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>You voted</span>
                        </span>
                      )}
                    </div>

                    <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                      {poll.title}
                    </h2>

                    {poll.description && (
                      <p className="max-w-3xl text-sm leading-relaxed text-[#424E46]">
                        {poll.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[#5B665F]">
                      <span>Created by {poll.createdByName}</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Users className="h-3.5 w-3.5" />
                        {totalBallots}{' '}
                        {totalBallots === 1 ? 'voter' : 'voters'}
                      </span>
                      {state === 'Upcoming' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#6F4D02]">
                          <Clock className="h-3.5 w-3.5" />
                          Opens {formatPollTimestamp(poll.opensAt)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          Deadline: {formatPollTimestamp(poll.deadlineAt)}
                          {isVotingOpen && (
                            <span className="ml-1 font-mono font-semibold tabular-nums text-[#0F401D]">
                              ({formatTimeRemaining(poll.deadlineAt, nowMs)})
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Staff Admin Actions */}
                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2">
                      {state !== 'Archived' && (
                        <button
                          type="button"
                          onClick={() => openEditPollModal(poll)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                      )}

                      {canAnnounceWinner && state !== 'Upcoming' && (
                        <button
                          type="button"
                          onClick={() => openAnnounceWinnerModal(poll)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#C48F14]/50 bg-[#FCF9EE] px-2.5 py-1.5 text-xs font-semibold text-[#6F4D02] hover:bg-[#F7EFC9]"
                        >
                          <Award className="h-3.5 w-3.5" />
                          <span>
                            {poll.winningOptionId
                              ? 'Update Winner'
                              : 'Announce Winner'}
                          </span>
                        </button>
                      )}

                      {(state === 'Open' || state === 'Upcoming') && (
                        <button
                          type="button"
                          onClick={() => setConfirmClosePoll(poll)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-2.5 py-1.5 text-xs font-medium text-[#6B1422] hover:bg-[#F9E5E7]"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>Close Poll</span>
                        </button>
                      )}

                      {state === 'Closed' && (
                        <button
                          type="button"
                          onClick={() => void handleArchiveToggle(poll, true)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#424E46] hover:bg-[#FAF9F5]"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Archive</span>
                        </button>
                      )}

                      {state === 'Archived' && (
                        <button
                          type="button"
                          onClick={() => void handleArchiveToggle(poll, false)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3]"
                        >
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          <span>Restore to Closed</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setConfirmDeletePoll(poll)}
                        aria-label={`Delete poll ${poll.title}`}
                        className="inline-flex min-h-[34px] items-center justify-center rounded-md border border-[#E6C4C8] bg-white px-2.5 py-1.5 text-xs text-[#6B1422] hover:bg-[#FDF4F4]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Winner Announcement Banner */}
                {poll.winningOptionId && (
                  <div className="mt-4 rounded-md border border-[#C48F14]/50 bg-[#FCF9EE] px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#6F4D02]">
                        <Sparkles className="h-4 w-4 shrink-0" />
                        <span>
                          Winning Concept: {poll.winningOptionLabel}
                        </span>
                      </div>
                      {poll.winnerAnnouncedByName && (
                        <span className="text-[11px] text-[#6F4D02]/80">
                          Announced by {poll.winnerAnnouncedByName}
                        </span>
                      )}
                    </div>
                    {poll.winnerNote && (
                      <p className="mt-1 text-xs leading-relaxed text-[#424E46]">
                        {poll.winnerNote}
                      </p>
                    )}
                  </div>
                )}

                {/* Voting Options + Live Results */}
                <div className="mt-4 space-y-2.5">
                  {poll.options.map((option) => {
                    const voteCount = optionVoteCounts.get(option.id) || 0;
                    const percentOfVoters =
                      totalBallots > 0
                        ? Math.round((voteCount / totalBallots) * 100)
                        : 0;
                    const isChecked = currentSelection.includes(option.id);
                    const isCommittedChoice = committedIds.includes(option.id);
                    const isWinner = poll.winningOptionId === option.id;
                    const isLeader =
                      state !== 'Upcoming' &&
                      maxVoteCount > 0 &&
                      voteCount === maxVoteCount &&
                      !poll.winningOptionId;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={!isVotingOpen}
                        onClick={() =>
                          togglePollSelection(poll, option.id, committedIds)
                        }
                        aria-pressed={isChecked}
                        className={`group relative block w-full overflow-hidden rounded-md border p-3.5 text-left transition-colors ${
                          isWinner
                            ? 'border-[#C48F14] bg-[#FCF9EE]'
                            : isChecked
                            ? 'border-[#0F401D] bg-[#F2F7F3]'
                            : isVotingOpen
                            ? 'border-[#E4E2D8] bg-[#FAF9F5] hover:border-[#0F401D]/60 hover:bg-white'
                            : 'border-[#E4E2D8] bg-[#FAF9F5]'
                        } ${!isVotingOpen ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        {/* Background percentage fill */}
                        {state !== 'Upcoming' && (
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-300 ${
                              isWinner
                                ? 'bg-[#C48F14]/15'
                                : isChecked
                                ? 'bg-[#0F401D]/10'
                                : 'bg-[#ECEAE2]/70'
                            }`}
                            style={{ width: `${percentOfVoters}%` }}
                          />
                        )}

                        <div className="relative flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            {/* Radio / Checkbox visual */}
                            <span
                              aria-hidden="true"
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border ${
                                poll.selectionMode === 'single'
                                  ? 'rounded-full'
                                  : 'rounded'
                              } ${
                                isChecked
                                  ? 'border-[#0F401D] bg-[#0F401D] text-white'
                                  : 'border-[#9BA29C] bg-white'
                              }`}
                            >
                              {isChecked && <Check className="h-3 w-3" />}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-[#141D17]">
                                  {option.label}
                                </span>
                                {isWinner && (
                                  <span className="inline-flex items-center gap-1 rounded border border-[#C48F14]/50 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#6F4D02]">
                                    <Award className="h-3 w-3" />
                                    Winner
                                  </span>
                                )}
                                {isLeader && (
                                  <span className="text-[11px] font-semibold text-[#0F401D]">
                                    Leading
                                  </span>
                                )}
                                {isCommittedChoice && (
                                  <span className="text-[11px] font-medium text-[#0F401D]">
                                    Your vote
                                  </span>
                                )}
                              </div>
                              {option.description && (
                                <p className="mt-0.5 text-xs text-[#424E46]">
                                  {option.description}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Count & Percentage */}
                          <div className="shrink-0 text-right font-mono tabular-nums">
                            <span className="text-sm font-semibold text-[#141D17]">
                              {percentOfVoters}%
                            </span>
                            <span className="ml-2 text-xs text-[#5B665F]">
                              {voteCount} {voteCount === 1 ? 'vote' : 'votes'}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Footer Action Row */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE2] pt-3.5">
                  <div className="text-xs">
                    {feedback ? (
                      <span
                        className={
                          feedback.type === 'error'
                            ? 'font-medium text-[#6B1422]'
                            : 'font-medium text-[#0F401D]'
                        }
                      >
                        {feedback.message}
                      </span>
                    ) : state === 'Upcoming' ? (
                      <span className="text-[#6F4D02]">
                        Voting opens on {formatPollTimestamp(poll.opensAt)}.
                      </span>
                    ) : state === 'Open' ? (
                      <span className="text-[#5B665F]">
                        {poll.selectionMode === 'single'
                          ? `${currentSelection.length} / 1 option selected`
                          : `${currentSelection.length} / ${poll.maxSelections} max selections used`}
                        {myVote ? ' · You may update your vote before the deadline.' : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[#5B665F]">
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          Voting closed — results are locked (
                          {totalOptionSelections} total{' '}
                          {totalOptionSelections === 1
                            ? 'selection'
                            : 'selections'}
                          ).
                        </span>
                      </span>
                    )}
                  </div>

                  {isVotingOpen && (
                    <button
                      type="button"
                      disabled={
                        votingBusyPollId === poll.id ||
                        currentSelection.length === 0 ||
                        (Boolean(myVote) && !selectionHasChanged)
                      }
                      onClick={() =>
                        void handleSubmitVote(
                          poll,
                          currentSelection,
                          Boolean(myVote)
                        )
                      }
                      className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0A2E14] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {votingBusyPollId === poll.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {myVote
                          ? selectionHasChanged
                            ? 'Update Vote'
                            : 'Vote Saved'
                          : 'Submit Vote'}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Poll Modal */}
      {pollModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="poll-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#ECEAE2] pb-4">
              <div>
                <h2
                  id="poll-modal-title"
                  className="font-editorial text-xl font-semibold text-[#141D17]"
                >
                  {editingPoll ? 'Edit Content Poll' : 'Create Content Poll'}
                </h2>
                <p className="mt-1 text-xs text-[#5B665F]">
                  Configure voting rules, multiple-choice limits, and automatic
                  deadline closure.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPollModalOpen(false)}
                aria-label="Close poll dialog"
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#F3F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePoll(e)} className="mt-4 space-y-4">
              {pollFormError && (
                <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3 py-2 text-xs text-[#6B1422]">
                  {pollFormError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#141D17]">
                  Poll Title <span className="text-[#6B1422]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={pollTitle}
                  onChange={(e) => setPollTitle(e.target.value)}
                  placeholder="e.g., Choose Our Intramurals Week Video Series Theme"
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17] focus:border-[#0F401D] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141D17]">
                  Context &amp; Campaign Brief
                </label>
                <textarea
                  rows={2}
                  value={pollDescription}
                  onChange={(e) => setPollDescription(e.target.value)}
                  placeholder="Explain the goal, target audience, or criteria team members should consider..."
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17] focus:border-[#0F401D] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Voting Mode & Per-User Limit */}
              <div className="grid gap-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#141D17]">
                    Selection Mode
                  </label>
                  <select
                    value={pollSelectionMode}
                    onChange={(e) =>
                      setPollSelectionMode(e.target.value as PollSelectionMode)
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17] focus:border-[#0F401D] focus:outline-none"
                  >
                    <option value="single">
                      Single Option (1 vote per member)
                    </option>
                    <option value="multiple">
                      Multiple Options (up to configured limit)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141D17]">
                    Max Selections Per Member
                  </label>
                  <input
                    type="number"
                    min={pollSelectionMode === 'single' ? 1 : 2}
                    max={Math.max(2, pollOptions.length)}
                    disabled={pollSelectionMode === 'single'}
                    value={
                      pollSelectionMode === 'single' ? 1 : pollMaxSelections
                    }
                    onChange={(e) =>
                      setPollMaxSelections(
                        Math.max(2, Number(e.target.value) || 2)
                      )
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 font-mono text-xs tabular-nums text-[#141D17] disabled:bg-[#F3F2EC] disabled:text-[#5B665F]"
                  />
                </div>
              </div>

              {/* Voting Options */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#141D17]">
                    Voting Options ({pollOptions.length}/12){' '}
                    <span className="text-[#6B1422]">*</span>
                  </label>
                  {pollOptions.length < 12 && (
                    <button
                      type="button"
                      onClick={addDraftOptionRow}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F401D] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Option</span>
                    </button>
                  )}
                </div>

                <div className="mt-2 space-y-2.5">
                  {pollOptions.map((opt, idx) => (
                    <div
                      key={opt.id}
                      className="flex items-start gap-2 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-2.5"
                    >
                      <span className="mt-2 font-mono text-xs font-semibold tabular-nums text-[#5B665F]">
                        {idx + 1}.
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <input
                          type="text"
                          required={idx < 2}
                          value={opt.label}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPollOptions((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, label: val } : row
                              )
                            );
                          }}
                          placeholder={`Option ${idx + 1} title`}
                          className="w-full rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs text-[#141D17] focus:border-[#0F401D] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={opt.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPollOptions((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, description: val } : row
                              )
                            );
                          }}
                          placeholder="Optional short pitch or format details"
                          className="w-full rounded-md border border-[#E4E2D8] bg-white px-2.5 py-1 text-[11px] text-[#424E46] focus:border-[#0F401D] focus:outline-none"
                        />
                      </div>
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removeDraftOptionRow(idx)}
                          aria-label={`Remove option ${idx + 1}`}
                          className="mt-1 rounded p-1 text-[#6B1422] hover:bg-[#FDF4F4]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Schedule: Start & Deadline */}
              <div className="grid gap-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3.5 sm:grid-cols-2">
                <div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#141D17]">
                    <input
                      type="checkbox"
                      checked={pollStartImmediately}
                      onChange={(e) =>
                        setPollStartImmediately(e.target.checked)
                      }
                      className="h-3.5 w-3.5 accent-[#0F401D]"
                    />
                    <span>Open voting immediately</span>
                  </label>

                  {!pollStartImmediately && (
                    <div className="mt-2">
                      <label className="block text-[11px] font-medium text-[#5B665F]">
                        Scheduled Opening (Upcoming until then)
                      </label>
                      <input
                        type="datetime-local"
                        value={pollOpensAtInput}
                        onChange={(e) => setPollOpensAtInput(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs text-[#141D17]"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141D17]">
                    Voting Deadline <span className="text-[#6B1422]">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={pollDeadlineInput}
                    onChange={(e) => setPollDeadlineInput(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs text-[#141D17]"
                  />
                  <p className="mt-1 text-[11px] text-[#5B665F]">
                    Voting closes and locks automatically at this time.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#ECEAE2] pt-4">
                <button
                  type="button"
                  onClick={() => setPollModalOpen(false)}
                  disabled={pollFormBusy}
                  className="whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pollFormBusy}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {pollFormBusy && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>{editingPoll ? 'Save Changes' : 'Publish Poll'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Announce Winner Modal */}
      {winnerModalPoll && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="winner-modal-title"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#ECEAE2] pb-4">
              <div>
                <h2
                  id="winner-modal-title"
                  className="font-editorial text-xl font-semibold text-[#141D17]"
                >
                  Announce Winning Option
                </h2>
                <p className="mt-1 text-xs text-[#5B665F]">
                  {winnerModalPoll.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWinnerModalPoll(null)}
                aria-label="Close announce winner dialog"
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#F3F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleAnnounceWinner(e)}
              className="mt-4 space-y-4"
            >
              {winnerFormError && (
                <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3 py-2 text-xs text-[#6B1422]">
                  {winnerFormError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#141D17]">
                  Select Winning Option
                </label>
                <div className="mt-2 space-y-2">
                  {winnerModalPoll.options.map((opt) => {
                    const votes = votesByPollId.get(winnerModalPoll.id) || [];
                    const count = votes.filter((v) =>
                      v.selectedOptionIds.includes(opt.id)
                    ).length;
                    return (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-xs ${
                          winnerOptionId === opt.id
                            ? 'border-[#C48F14] bg-[#FCF9EE]'
                            : 'border-[#E4E2D8] bg-[#FAF9F5]'
                        }`}
                      >
                        <span className="flex items-center gap-2 font-semibold text-[#141D17]">
                          <input
                            type="radio"
                            name="winning-option"
                            checked={winnerOptionId === opt.id}
                            onChange={() => setWinnerOptionId(opt.id)}
                            className="accent-[#6F4D02]"
                          />
                          <span>{opt.label}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[#5B665F]">
                          {count} {count === 1 ? 'vote' : 'votes'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141D17]">
                  Announcement Note (optional)
                </label>
                <textarea
                  rows={2}
                  value={winnerNoteInput}
                  onChange={(e) => setWinnerNoteInput(e.target.value)}
                  placeholder="Share next production steps or kick-off timeline with the team..."
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#141D17] focus:border-[#0F401D] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#ECEAE2] pt-4">
                <button
                  type="button"
                  onClick={() => setWinnerModalPoll(null)}
                  disabled={winnerFormBusy}
                  className="whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={winnerFormBusy}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {winnerFormBusy && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Confirm Winner</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Close Poll */}
      <ConfirmDialog
        open={Boolean(confirmClosePoll)}
        title="Close voting now?"
        description={`Closing "${confirmClosePoll?.title || ''}" immediately locks all ballots and moves the poll to Poll History.`}
        confirmLabel="Close Poll"
        busy={confirmBusy}
        onConfirm={() => void handleClosePollConfirm()}
        onCancel={() => setConfirmClosePoll(null)}
      />

      {/* Confirm Delete Poll */}
      <ConfirmDialog
        open={Boolean(confirmDeletePoll)}
        title="Delete voting poll?"
        description={`Delete "${confirmDeletePoll?.title || ''}" and all submitted votes? This cannot be undone.`}
        confirmLabel="Delete Poll"
        destructive
        busy={confirmBusy}
        onConfirm={() => void handleDeletePollConfirm()}
        onCancel={() => setConfirmDeletePoll(null)}
      />
    </div>
  );
};
