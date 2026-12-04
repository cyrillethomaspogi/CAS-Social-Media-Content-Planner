import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  FilePlus2,
  FileText,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  compressSeriesCoverImage,
  isStaffAdminProfile,
  UserProfile,
} from '../services/firebaseClient';
import {
  CalendarActivityDoc,
  CAS_CONTENT_CATEGORIES,
  ContentEntryDoc,
  todayISODate,
} from '../services/memberFirestore';
import {
  archiveOrRestoreContentSeries,
  computeSeriesProgress,
  ContentSeriesDoc,
  createContentSeries,
  createLinkedCalendarForSeriesEntry,
  createLinkedContentForSeriesEntry,
  createSeriesEntry,
  deleteContentSeries,
  deleteSeriesEntry,
  SERIES_ENTRY_STATUSES,
  SeriesEntryDoc,
  SeriesEntryStatus,
  updateContentSeries,
  updateSeriesEntry,
} from '../services/seriesAndVotingFirestore';
import {
  HeadCalendarActivityDoc,
  HeadContentEntryDoc,
  ManagedUserProfile,
} from '../services/teamHeadFirestore';

interface ContentSeriesModuleProps {
  profile: UserProfile;
  seriesList: ContentSeriesDoc[];
  seriesEntries: SeriesEntryDoc[];
  contents: (ContentEntryDoc | HeadContentEntryDoc)[];
  activities: (CalendarActivityDoc | HeadCalendarActivityDoc)[];
  users?: ManagedUserProfile[];
  categoryNames?: string[];
  onOpenContent?: (contentId: string) => void;
  onOpenCalendar?: () => void;
}

const MEMBER_ALLOWED_STATUSES: SeriesEntryStatus[] = [
  'Planned',
  'In Progress',
  'For Review',
];

const SERIES_STATUS_TEXT_CLASS: Record<SeriesEntryStatus, string> = {
  Planned: 'text-[#424E46]',
  'In Progress': 'text-[#6F4D02]',
  'For Review': 'text-[#6B1422]',
  Approved: 'text-[#0F401D]',
  Published: 'text-[#0F401D]',
  Cancelled: 'text-[#686B74]',
};

const SERIES_STATUS_SURFACE_CLASS: Record<SeriesEntryStatus, string> = {
  Planned: 'border-[#D5D4CB] bg-[#FAF9F5] text-[#424E46]',
  'In Progress': 'border-[#C48F14]/40 bg-[#FCF9EE] text-[#6F4D02]',
  'For Review': 'border-[#E6C4C8] bg-[#FDF4F4] text-[#6B1422]',
  Approved: 'border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]',
  Published: 'border-[#0F401D]/30 bg-[#E6ECE5] text-[#0F401D]',
  Cancelled: 'border-[#D5D4CB] bg-[#F3F2EC] text-[#5B665F]',
};

const SCHEDULE_SUGGESTIONS = [
  'Every Monday · 5:00 PM',
  'Every Wednesday & Friday',
  'Bi-weekly · Tuesdays',
  'Monthly Spotlight',
  'Event Week Daily',
];

const SeriesCoverVisual: React.FC<{
  src?: string;
  name: string;
  category: string;
  compact?: boolean;
}> = ({ src, name, category, compact = false }) => {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${name} series cover`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-[#0F401D] via-[#1B4D2B] to-[#3B1720] p-4 text-white">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-[#E6ECE5]/90">
          {category}
        </span>
        <Layers className="h-4 w-4 shrink-0 text-[#E7D8B0]" />
      </div>
      <div>
        <p
          className={`font-editorial font-semibold leading-snug text-white ${
            compact ? 'line-clamp-2 text-base' : 'line-clamp-2 text-lg'
          }`}
        >
          {name}
        </p>
      </div>
    </div>
  );
};

export const ContentSeriesModule: React.FC<ContentSeriesModuleProps> = ({
  profile,
  seriesList,
  seriesEntries,
  contents,
  activities,
  users = [],
  categoryNames = [...CAS_CONTENT_CATEGORIES],
  onOpenContent,
  onOpenCalendar,
}) => {
  const isAdmin = isStaffAdminProfile(profile);

  // List filters
  const [archiveTab, setArchiveTab] = useState<'active' | 'archived'>('active');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [seriesStatusFilter, setSeriesStatusFilter] = useState<
    'All' | 'Has Remaining' | 'Completed' | SeriesEntryStatus
  >('All');

  // Detail view selection & entry filters
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [entryStatusFilter, setEntryStatusFilter] = useState<
    'All' | SeriesEntryStatus
  >('All');
  const [entrySearch, setEntrySearch] = useState('');

  // Series Create/Edit Modal
  const [seriesModalOpen, setSeriesModalOpen] = useState(false);
  const [editingSeries, setEditingSeries] = useState<ContentSeriesDoc | null>(
    null
  );
  const [seriesName, setSeriesName] = useState('');
  const [seriesDescription, setSeriesDescription] = useState('');
  const [seriesCategory, setSeriesCategory] = useState(
    categoryNames[0] || CAS_CONTENT_CATEGORIES[0]
  );
  const [seriesSchedule, setSeriesSchedule] = useState(SCHEDULE_SUGGESTIONS[0]);
  const [seriesCoverImage, setSeriesCoverImage] = useState('');
  const [seriesCoverUrlInput, setSeriesCoverUrlInput] = useState('');
  const [seriesAssignedUids, setSeriesAssignedUids] = useState<string[]>([]);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [savingSeries, setSavingSeries] = useState(false);

  // Series Delete Confirm
  const [deleteSeriesTarget, setDeleteSeriesTarget] =
    useState<ContentSeriesDoc | null>(null);
  const [deletingSeries, setDeletingSeries] = useState(false);

  // Entry Create/Edit Modal
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<SeriesEntryDoc | null>(null);
  const [entryEpNum, setEntryEpNum] = useState(1);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryDescription, setEntryDescription] = useState('');
  const [entryStatus, setEntryStatus] = useState<SeriesEntryStatus>('Planned');
  const [entryTargetDate, setEntryTargetDate] = useState(todayISODate());
  const [entryAssignedUids, setEntryAssignedUids] = useState<string[]>([]);
  const [entryLinkedContentId, setEntryLinkedContentId] = useState('');
  const [entryLinkedCalendarId, setEntryLinkedCalendarId] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  // Entry Delete Confirm & quick link busy state
  const [deleteEntryTarget, setDeleteEntryTarget] =
    useState<SeriesEntryDoc | null>(null);
  const [deletingEntry, setDeletingEntry] = useState(false);
  const [busyEntryId, setBusyEntryId] = useState<string | null>(null);

  // Feedback
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const activeUsers = useMemo(
    () =>
      users.filter((u) => (u.accountStatus || 'Active') !== 'Suspended'),
    [users]
  );

  const entriesBySeries = useMemo(() => {
    const map = new Map<string, SeriesEntryDoc[]>();
    seriesEntries.forEach((entry) => {
      const list = map.get(entry.seriesId) || [];
      list.push(entry);
      map.set(entry.seriesId, list);
    });
    map.forEach((list) =>
      list.sort(
        (a, b) =>
          a.episodeNumber - b.episodeNumber ||
          a.targetDate.localeCompare(b.targetDate)
      )
    );
    return map;
  }, [seriesEntries]);

  const contentMap = useMemo(() => {
    const map = new Map<string, ContentEntryDoc | HeadContentEntryDoc>();
    contents.forEach((c) => map.set(c.id, c));
    return map;
  }, [contents]);

  const calendarMap = useMemo(() => {
    const map = new Map<string, CalendarActivityDoc | HeadCalendarActivityDoc>();
    activities.forEach((a) => map.set(a.id, a));
    return map;
  }, [activities]);

  const selectedSeries = useMemo(
    () => seriesList.find((s) => s.id === selectedSeriesId) || null,
    [seriesList, selectedSeriesId]
  );

  const allCategories = useMemo(() => {
    const set = new Set<string>(categoryNames);
    seriesList.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set);
  }, [categoryNames, seriesList]);

  const filteredSeries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return seriesList.filter((s) => {
      if (archiveTab === 'active' && s.archived) return false;
      if (archiveTab === 'archived' && !s.archived) return false;
      if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;

      const entries = entriesBySeries.get(s.id) || [];
      const progress = computeSeriesProgress(entries);

      if (seriesStatusFilter === 'Has Remaining' && progress.remaining === 0) {
        return false;
      }
      if (
        seriesStatusFilter === 'Completed' &&
        (progress.activeTotal === 0 || progress.remaining > 0)
      ) {
        return false;
      }
      if (
        SERIES_ENTRY_STATUSES.includes(
          seriesStatusFilter as SeriesEntryStatus
        ) &&
        !entries.some((e) => e.status === seriesStatusFilter)
      ) {
        return false;
      }

      if (q) {
        const matchesMeta =
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.postingSchedule.toLowerCase().includes(q) ||
          s.assignedMemberNames.some((n) => n.toLowerCase().includes(q));
        const matchesEntry = entries.some((e) =>
          e.title.toLowerCase().includes(q)
        );
        if (!matchesMeta && !matchesEntry) return false;
      }
      return true;
    });
  }, [
    archiveTab,
    categoryFilter,
    entriesBySeries,
    searchTerm,
    seriesList,
    seriesStatusFilter,
  ]);

  const overviewTotals = useMemo(() => {
    const activeSeries = seriesList.filter((s) => !s.archived);
    const activeIds = new Set(activeSeries.map((s) => s.id));
    const activeEntries = seriesEntries.filter((e) => activeIds.has(e.seriesId));
    const prog = computeSeriesProgress(activeEntries);
    return {
      activeSeriesCount: activeSeries.length,
      archivedSeriesCount: seriesList.length - activeSeries.length,
      completedEntries: prog.completed,
      remainingEntries: prog.remaining,
    };
  }, [seriesEntries, seriesList]);

  const canMemberManageSeries = (series: ContentSeriesDoc): boolean => {
    if (isAdmin) return true;
    if (series.archived) return false;
    return series.assignedMemberUids.includes(profile.uid);
  };

  const canManageEntry = (
    series: ContentSeriesDoc,
    entry: SeriesEntryDoc
  ): boolean => {
    if (isAdmin) return true;
    if (series.archived) return false;
    const assigned =
      entry.assignedMemberUids.includes(profile.uid) ||
      series.assignedMemberUids.includes(profile.uid);
    return assigned && MEMBER_ALLOWED_STATUSES.includes(entry.status);
  };

  const openCreateSeriesModal = () => {
    setEditingSeries(null);
    setSeriesName('');
    setSeriesDescription('');
    setSeriesCategory(allCategories[0] || CAS_CONTENT_CATEGORIES[0]);
    setSeriesSchedule(SCHEDULE_SUGGESTIONS[0]);
    setSeriesCoverImage('');
    setSeriesCoverUrlInput('');
    setSeriesAssignedUids([profile.uid]);
    setActionError(null);
    setSeriesModalOpen(true);
  };

  const openEditSeriesModal = (series: ContentSeriesDoc) => {
    setEditingSeries(series);
    setSeriesName(series.name);
    setSeriesDescription(series.description);
    setSeriesCategory(series.category);
    setSeriesSchedule(series.postingSchedule);
    setSeriesCoverImage(series.coverImage);
    setSeriesCoverUrlInput(
      series.coverImage.startsWith('https://') ? series.coverImage : ''
    );
    setSeriesAssignedUids(series.assignedMemberUids);
    setActionError(null);
    setSeriesModalOpen(true);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setActionError(null);
    try {
      const dataUrl = await compressSeriesCoverImage(file);
      setSeriesCoverImage(dataUrl);
      setSeriesCoverUrlInput('');
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to upload cover image.'
      );
    } finally {
      setUploadingCover(false);
    }
  };

  const toggleSeriesMember = (uid: string) => {
    setSeriesAssignedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleEntryMember = (uid: string) => {
    setEntryAssignedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSaveSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (seriesName.trim().length < 2) {
      setActionError('Series name must be at least 2 characters.');
      return;
    }
    if (!seriesSchedule.trim()) {
      setActionError('Please enter a posting schedule.');
      return;
    }

    const finalCover = seriesCoverUrlInput.trim()
      ? seriesCoverUrlInput.trim()
      : seriesCoverImage;
    if (
      finalCover &&
      !finalCover.startsWith('https://') &&
      !finalCover.startsWith('data:image/')
    ) {
      setActionError('Cover image URL must start with https:// or be uploaded.');
      return;
    }

    const memberNames = seriesAssignedUids.map(
      (uid) =>
        activeUsers.find((u) => u.uid === uid)?.fullName ||
        editingSeries?.assignedMemberNames[
          editingSeries.assignedMemberUids.indexOf(uid)
        ] ||
        profile.fullName
    );

    setSavingSeries(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      if (editingSeries) {
        await updateContentSeries(profile, editingSeries.id, {
          name: seriesName,
          description: seriesDescription,
          category: seriesCategory,
          coverImage: finalCover,
          assignedMemberUids: seriesAssignedUids,
          assignedMemberNames: memberNames,
          postingSchedule: seriesSchedule,
        });
        setActionSuccess(`Updated content series "${seriesName.trim()}".`);
      } else {
        const created = await createContentSeries(profile, {
          name: seriesName,
          description: seriesDescription,
          category: seriesCategory,
          coverImage: finalCover,
          assignedMemberUids: seriesAssignedUids,
          assignedMemberNames: memberNames,
          postingSchedule: seriesSchedule,
        });
        setSelectedSeriesId(created.id);
        setActionSuccess(`Created content series "${created.name}".`);
      }
      setSeriesModalOpen(false);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save content series.'
      );
    } finally {
      setSavingSeries(false);
    }
  };

  const handleToggleArchiveSeries = async (series: ContentSeriesDoc) => {
    if (!isAdmin) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await archiveOrRestoreContentSeries(profile, series, !series.archived);
      setActionSuccess(
        series.archived
          ? `Restored "${series.name}" to active series.`
          : `Archived "${series.name}".`
      );
      if (!series.archived && selectedSeriesId === series.id) {
        setArchiveTab('archived');
      }
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update series archive state.'
      );
    }
  };

  const handleConfirmDeleteSeries = async () => {
    if (!deleteSeriesTarget || !isAdmin) return;
    setDeletingSeries(true);
    setActionError(null);
    try {
      const targetEntries = entriesBySeries.get(deleteSeriesTarget.id) || [];
      await deleteContentSeries(profile, deleteSeriesTarget, targetEntries);
      if (selectedSeriesId === deleteSeriesTarget.id) {
        setSelectedSeriesId(null);
      }
      setActionSuccess(`Deleted content series "${deleteSeriesTarget.name}".`);
      setDeleteSeriesTarget(null);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete content series.'
      );
    } finally {
      setDeletingSeries(false);
    }
  };

  const openCreateEntryModal = (series: ContentSeriesDoc) => {
    const existing = entriesBySeries.get(series.id) || [];
    const nextEp =
      existing.reduce((max, item) => Math.max(max, item.episodeNumber), 0) + 1;
    setEditingEntry(null);
    setEntryEpNum(nextEp);
    setEntryTitle('');
    setEntryDescription('');
    setEntryStatus('Planned');
    setEntryTargetDate(todayISODate());
    setEntryAssignedUids(
      series.assignedMemberUids.length > 0
        ? series.assignedMemberUids
        : [profile.uid]
    );
    setEntryLinkedContentId('');
    setEntryLinkedCalendarId('');
    setEntryNotes('');
    setActionError(null);
    setEntryModalOpen(true);
  };

  const openEditEntryModal = (entry: SeriesEntryDoc) => {
    setEditingEntry(entry);
    setEntryEpNum(entry.episodeNumber);
    setEntryTitle(entry.title);
    setEntryDescription(entry.description);
    setEntryStatus(entry.status);
    setEntryTargetDate(entry.targetDate);
    setEntryAssignedUids(entry.assignedMemberUids);
    setEntryLinkedContentId(entry.linkedContentId);
    setEntryLinkedCalendarId(entry.linkedCalendarId);
    setEntryNotes(entry.notes);
    setActionError(null);
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeries) return;
    if (entryTitle.trim().length < 2) {
      setActionError('Episode or installment title must be at least 2 characters.');
      return;
    }

    const linkedContent = entryLinkedContentId
      ? contentMap.get(entryLinkedContentId)
      : undefined;
    const linkedCal = entryLinkedCalendarId
      ? calendarMap.get(entryLinkedCalendarId)
      : undefined;

    const memberNames = entryAssignedUids.map(
      (uid) =>
        activeUsers.find((u) => u.uid === uid)?.fullName ||
        selectedSeries.assignedMemberNames[
          selectedSeries.assignedMemberUids.indexOf(uid)
        ] ||
        editingEntry?.assignedMemberNames[
          editingEntry.assignedMemberUids.indexOf(uid)
        ] ||
        profile.fullName
    );

    setSavingEntry(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      if (editingEntry) {
        await updateSeriesEntry(
          profile,
          editingEntry,
          {
            episodeNumber: entryEpNum,
            title: entryTitle,
            description: entryDescription,
            status: entryStatus,
            targetDate: entryTargetDate,
            assignedMemberUids: entryAssignedUids,
            assignedMemberNames: memberNames,
            linkedContentId: entryLinkedContentId,
            linkedContentTitle:
              linkedContent?.title ||
              (entryLinkedContentId ? editingEntry.linkedContentTitle : ''),
            linkedCalendarId: entryLinkedCalendarId,
            linkedCalendarDate:
              linkedCal?.date ||
              (entryLinkedCalendarId ? editingEntry.linkedCalendarDate : ''),
            notes: entryNotes,
          },
          isAdmin
        );
        setActionSuccess(`Updated Ep. ${entryEpNum}: "${entryTitle.trim()}".`);
      } else {
        await createSeriesEntry(profile, {
          seriesId: selectedSeries.id,
          episodeNumber: entryEpNum,
          title: entryTitle,
          description: entryDescription,
          status: isAdmin
            ? entryStatus
            : MEMBER_ALLOWED_STATUSES.includes(entryStatus)
            ? entryStatus
            : 'Planned',
          targetDate: entryTargetDate,
          assignedMemberUids: isAdmin
            ? entryAssignedUids
            : Array.from(new Set([...entryAssignedUids, profile.uid])),
          assignedMemberNames: isAdmin
            ? memberNames
            : Array.from(new Set([...memberNames, profile.fullName])),
          linkedContentId: entryLinkedContentId,
          linkedContentTitle: linkedContent?.title || '',
          linkedCalendarId: entryLinkedCalendarId,
          linkedCalendarDate: linkedCal?.date || '',
          notes: entryNotes,
        });
        setActionSuccess(
          `Added Ep. ${entryEpNum}: "${entryTitle.trim()}" to ${selectedSeries.name}.`
        );
      }
      setEntryModalOpen(false);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save series entry.'
      );
    } finally {
      setSavingEntry(false);
    }
  };

  const handleQuickStatusChange = async (
    entry: SeriesEntryDoc,
    nextStatus: SeriesEntryStatus
  ) => {
    setBusyEntryId(entry.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await updateSeriesEntry(profile, entry, { status: nextStatus }, isAdmin);
      setActionSuccess(`Ep. ${entry.episodeNumber} marked as ${nextStatus}.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update entry status.'
      );
    } finally {
      setBusyEntryId(null);
    }
  };

  const handleCreateLinkedContent = async (
    series: ContentSeriesDoc,
    entry: SeriesEntryDoc
  ) => {
    setBusyEntryId(entry.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await createLinkedContentForSeriesEntry(profile, series, entry, isAdmin);
      setActionSuccess(
        `Created and linked a Content Management entry for Ep. ${entry.episodeNumber}.`
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to create linked content entry.'
      );
    } finally {
      setBusyEntryId(null);
    }
  };

  const handleCreateLinkedCalendar = async (
    series: ContentSeriesDoc,
    entry: SeriesEntryDoc
  ) => {
    setBusyEntryId(entry.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      const created = await createLinkedCalendarForSeriesEntry(
        profile,
        series,
        entry,
        isAdmin
      );
      setActionSuccess(
        `Scheduled Ep. ${entry.episodeNumber} on Content Calendar (${created.date}).`
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to schedule on Content Calendar.'
      );
    } finally {
      setBusyEntryId(null);
    }
  };

  const handleConfirmDeleteEntry = async () => {
    if (!deleteEntryTarget || !isAdmin) return;
    setDeletingEntry(true);
    setActionError(null);
    try {
      await deleteSeriesEntry(profile, deleteEntryTarget);
      setActionSuccess(`Removed Ep. ${deleteEntryTarget.episodeNumber}: "${deleteEntryTarget.title}".`);
      setDeleteEntryTarget(null);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete series entry.'
      );
    } finally {
      setDeletingEntry(false);
    }
  };

  const selectedSeriesEntries = useMemo(() => {
    if (!selectedSeries) return [];
    const list = entriesBySeries.get(selectedSeries.id) || [];
    const q = entrySearch.trim().toLowerCase();
    return list.filter((entry) => {
      if (entryStatusFilter !== 'All' && entry.status !== entryStatusFilter) {
        return false;
      }
      if (q) {
        return (
          entry.title.toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q) ||
          entry.notes.toLowerCase().includes(q) ||
          `ep ${entry.episodeNumber}`.includes(q)
        );
      }
      return true;
    });
  }, [entriesBySeries, entrySearch, entryStatusFilter, selectedSeries]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Content Series Manager
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Plan recurring CAS editorial series, track episode milestones, and connect installments directly to Content Management and Content Calendar.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateSeriesModal}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0A2E14]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Content Series</span>
          </button>
        )}
      </div>

      {actionError && (
        <div className="flex items-start justify-between gap-3 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="shrink-0 rounded p-0.5 hover:bg-[#FAE8E8]"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="flex items-start justify-between gap-3 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="shrink-0 rounded p-0.5 hover:bg-[#E6ECE5]"
            aria-label="Dismiss notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Series Detail View */}
      {selectedSeries ? (
        (() => {
          const allEntries = entriesBySeries.get(selectedSeries.id) || [];
          const progress = computeSeriesProgress(allEntries);
          const allowAddEntry = canMemberManageSeries(selectedSeries);

          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeriesId(null);
                    setEntrySearch('');
                    setEntryStatusFilter('All');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>All Content Series</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {allowAddEntry && (
                    <button
                      type="button"
                      onClick={() => openCreateEntryModal(selectedSeries)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Episode / Entry</span>
                    </button>
                  )}

                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditSeriesModal(selectedSeries)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit Series</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleArchiveSeries(selectedSeries)
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#424E46] hover:bg-[#F3F2EC]"
                      >
                        {selectedSeries.archived ? (
                          <>
                            <ArchiveRestore className="h-3.5 w-3.5" />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <Archive className="h-3.5 w-3.5" />
                            <span>Archive</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteSeriesTarget(selectedSeries)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2 text-xs font-medium text-[#6B1422] hover:bg-[#FAE8E8]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete Series</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Series Hero & Progress Split */}
              <section className="overflow-hidden rounded-lg border border-[#E4E2D8] bg-white">
                <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
                  <div className="relative min-h-[200px] lg:col-span-4">
                    <SeriesCoverVisual
                      src={selectedSeries.coverImage}
                      name={selectedSeries.name}
                      category={selectedSeries.category}
                    />
                  </div>
                  <div className="flex flex-col justify-between p-6 lg:col-span-8">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B665F]">
                        <span>{selectedSeries.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedSeries.postingSchedule}</span>
                        {selectedSeries.archived && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#6B1422]">
                              Archived Series
                            </span>
                          </>
                        )}
                      </div>
                      <h2 className="font-editorial mt-2 text-2xl font-semibold text-[#141D17]">
                        {selectedSeries.name}
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-[#424E46]">
                        {selectedSeries.description ||
                          'No series overview provided yet.'}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#424E46]">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-[#0F401D]" />
                          <span>
                            Assigned:{' '}
                            <strong className="text-[#141D17]">
                              {selectedSeries.assignedMemberNames.length > 0
                                ? selectedSeries.assignedMemberNames.join(', ')
                                : 'Unassigned'}
                            </strong>
                          </span>
                        </span>
                        <span>
                          Coordinator:{' '}
                          <strong className="text-[#141D17]">
                            {selectedSeries.createdByName}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Progress Strip */}
                    <div className="mt-6 border-t border-[#ECEAE2] pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#141D17]">
                          Series Completion Progress
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#0F401D]">
                          {progress.percent}% Published ({progress.completed} /{' '}
                          {progress.activeTotal} active)
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
                        <div
                          className="h-full rounded-full bg-[#0F401D] transition-[width] duration-300"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                        <div className="rounded-md bg-[#FAF9F5] px-3 py-2">
                          <p className="text-[11px] text-[#5B665F]">
                            Completed
                          </p>
                          <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#0F401D]">
                            {progress.completed}
                          </p>
                        </div>
                        <div className="rounded-md bg-[#FAF9F5] px-3 py-2">
                          <p className="text-[11px] text-[#5B665F]">
                            Remaining
                          </p>
                          <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#141D17]">
                            {progress.remaining}
                          </p>
                        </div>
                        <div className="rounded-md bg-[#FAF9F5] px-3 py-2">
                          <p className="text-[11px] text-[#5B665F]">
                            Approved Ready
                          </p>
                          <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#6F4D02]">
                            {progress.approved}
                          </p>
                        </div>
                        <div className="rounded-md bg-[#FAF9F5] px-3 py-2">
                          <p className="text-[11px] text-[#5B665F]">
                            Cancelled
                          </p>
                          <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#5B665F]">
                            {progress.cancelled}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Episodes / Entries Toolbar */}
              <div className="flex flex-col gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['All', ...SERIES_ENTRY_STATUSES] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEntryStatusFilter(st)}
                      className={`min-h-[34px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        entryStatusFilter === st
                          ? 'bg-[#0F401D] text-white'
                          : 'bg-[#FAF9F5] text-[#424E46] hover:bg-[#ECEBE3]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#5B665F]" />
                  <input
                    type="search"
                    value={entrySearch}
                    onChange={(e) => setEntrySearch(e.target.value)}
                    placeholder="Search episodes or notes..."
                    className="w-full rounded-md border border-[#D5D4CB] py-1.5 pr-3 pl-8 text-xs text-[#141D17] focus:border-[#0F401D] focus:outline-none"
                  />
                </div>
              </div>

              {/* Episodes / Entries List */}
              {selectedSeriesEntries.length === 0 ? (
                <div className="rounded-lg border border-[#E4E2D8] bg-white px-6 py-12 text-center">
                  <Layers className="mx-auto h-8 w-8 text-[#9B9E9F]" />
                  <h3 className="mt-3 text-sm font-semibold text-[#141D17]">
                    {allEntries.length === 0
                      ? 'No episodes or installments yet'
                      : 'No episodes match the selected filter'}
                  </h3>
                  <p className="mt-1 text-xs text-[#5B665F]">
                    {allEntries.length === 0
                      ? 'Add your first installment to start tracking progress and linking content.'
                      : 'Try clearing the status filter or search query.'}
                  </p>
                  {allowAddEntry && allEntries.length === 0 && (
                    <button
                      type="button"
                      onClick={() => openCreateEntryModal(selectedSeries)}
                      className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add First Episode</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedSeriesEntries.map((entry) => {
                    const editable = canManageEntry(selectedSeries, entry);
                    const linkedContent = entry.linkedContentId
                      ? contentMap.get(entry.linkedContentId)
                      : undefined;
                    const linkedCalendar = entry.linkedCalendarId
                      ? calendarMap.get(entry.linkedCalendarId)
                      : undefined;
                    const isBusy = busyEntryId === entry.id;
                    const statusOptions = isAdmin
                      ? SERIES_ENTRY_STATUSES
                      : MEMBER_ALLOWED_STATUSES;

                    return (
                      <article
                        key={entry.id}
                        className="rounded-lg border border-[#E4E2D8] bg-white p-5 transition-colors hover:border-[#C4C2B7]"
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B665F]">
                              <span className="font-mono font-semibold tabular-nums text-[#0F401D]">
                                Ep. {String(entry.episodeNumber).padStart(2, '0')}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold ${SERIES_STATUS_TEXT_CLASS[entry.status]}`}
                              >
                                {entry.status}
                              </span>
                              {entry.targetDate && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    Target {entry.targetDate}
                                  </span>
                                </>
                              )}
                              {entry.assignedMemberNames.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {entry.assignedMemberNames.join(', ')}
                                  </span>
                                </>
                              )}
                            </div>

                            <h3 className="font-editorial mt-1.5 text-lg font-semibold text-[#141D17]">
                              {entry.title}
                            </h3>

                            {entry.description && (
                              <p className="mt-1.5 text-xs leading-relaxed text-[#424E46]">
                                {entry.description}
                              </p>
                            )}

                            {entry.notes && (
                              <p className="mt-2 text-[11px] text-[#5B665F]">
                                Note: {entry.notes}
                              </p>
                            )}

                            {/* Connected Modules Strip */}
                            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                              {entry.linkedContentId ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenContent?.(entry.linkedContentId)
                                  }
                                  disabled={!onOpenContent}
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5] disabled:cursor-default"
                                >
                                  <FileText className="h-3.5 w-3.5 shrink-0" />
                                  <span className="max-w-[240px] truncate">
                                    Content:{' '}
                                    {linkedContent?.title ||
                                      entry.linkedContentTitle ||
                                      entry.linkedContentId}
                                  </span>
                                  {linkedContent && (
                                    <span className="font-mono text-[11px] text-[#424E46]">
                                      ({linkedContent.status})
                                    </span>
                                  )}
                                </button>
                              ) : editable ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleCreateLinkedContent(
                                      selectedSeries,
                                      entry
                                    )
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#141D17] hover:border-[#0F401D] hover:text-[#0F401D] disabled:opacity-60"
                                >
                                  <FilePlus2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>Create Content Entry</span>
                                </button>
                              ) : null}

                              {entry.linkedCalendarId ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenCalendar?.()}
                                  disabled={!onOpenCalendar}
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#C48F14]/40 bg-[#FCF9EE] px-3 py-1.5 text-xs font-medium text-[#6F4D02] hover:bg-[#FAF1D4] disabled:cursor-default"
                                >
                                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                                  <span>
                                    Calendar:{' '}
                                    {linkedCalendar?.date ||
                                      entry.linkedCalendarDate ||
                                      'Scheduled'}
                                  </span>
                                </button>
                              ) : editable ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleCreateLinkedCalendar(
                                      selectedSeries,
                                      entry
                                    )
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#141D17] hover:border-[#0F401D] hover:text-[#0F401D] disabled:opacity-60"
                                >
                                  <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
                                  <span>Schedule on Calendar</span>
                                </button>
                              ) : null}
                            </div>
                          </div>

                          {/* Right Controls */}
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {editable ? (
                              <select
                                aria-label={`Status for ${entry.title}`}
                                value={entry.status}
                                disabled={isBusy}
                                onChange={(e) =>
                                  void handleQuickStatusChange(
                                    entry,
                                    e.target.value as SeriesEntryStatus
                                  )
                                }
                                className={`min-h-[36px] rounded-md border px-2.5 py-1.5 text-xs font-medium ${SERIES_STATUS_SURFACE_CLASS[entry.status]}`}
                              >
                                {statusOptions.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span
                                className={`inline-flex min-h-[34px] items-center rounded-md border px-2.5 py-1 text-xs font-medium ${SERIES_STATUS_SURFACE_CLASS[entry.status]}`}
                              >
                                {entry.status}
                              </span>
                            )}

                            {editable && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openEditEntryModal(entry)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                            )}

                            {isAdmin && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setDeleteEntryTarget(entry)}
                                aria-label={`Delete ${entry.title}`}
                                className="inline-flex min-h-[36px] items-center justify-center rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-2.5 py-1.5 text-xs font-medium text-[#6B1422] hover:bg-[#FAE8E8]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()
      ) : (
        /* Series Directory View */
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-4">
              <p className="text-xs font-medium text-[#5B665F]">
                Active Series
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141D17]">
                {overviewTotals.activeSeriesCount}
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-4">
              <p className="text-xs font-medium text-[#5B665F]">
                Completed Entries
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F401D]">
                {overviewTotals.completedEntries}
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-4">
              <p className="text-xs font-medium text-[#5B665F]">
                Remaining Entries
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#6F4D02]">
                {overviewTotals.remainingEntries}
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E2D8] bg-white p-4">
              <p className="text-xs font-medium text-[#5B665F]">
                Archived Series
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#424E46]">
                {overviewTotals.archivedSeriesCount}
              </p>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-col gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-1">
                <button
                  type="button"
                  onClick={() => setArchiveTab('active')}
                  className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    archiveTab === 'active'
                      ? 'bg-[#0F401D] text-white'
                      : 'text-[#424E46] hover:text-[#141D17]'
                  }`}
                >
                  Active Series ({overviewTotals.activeSeriesCount})
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveTab('archived')}
                  className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    archiveTab === 'archived'
                      ? 'bg-[#0F401D] text-white'
                      : 'text-[#424E46] hover:text-[#141D17]'
                  }`}
                >
                  Archived ({overviewTotals.archivedSeriesCount})
                </button>
              </div>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-[36px] rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs text-[#141D17]"
              >
                <option value="All">All Categories</option>
                {allCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by series status"
                value={seriesStatusFilter}
                onChange={(e) =>
                  setSeriesStatusFilter(
                    e.target.value as
                      | 'All'
                      | 'Has Remaining'
                      | 'Completed'
                      | SeriesEntryStatus
                  )
                }
                className="min-h-[36px] rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs text-[#141D17]"
              >
                <option value="All">All Statuses</option>
                <option value="Has Remaining">Has Remaining Entries</option>
                <option value="Completed">All Entries Published</option>
                {SERIES_ENTRY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    Contains: {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#5B665F]" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search series, member, schedule..."
                className="w-full rounded-md border border-[#D5D4CB] py-1.5 pr-3 pl-8 text-xs text-[#141D17] focus:border-[#0F401D] focus:outline-none"
              />
            </div>
          </div>

          {/* Series Cards Grid */}
          {filteredSeries.length === 0 ? (
            <div className="rounded-lg border border-[#E4E2D8] bg-white px-6 py-14 text-center">
              <Layers className="mx-auto h-9 w-9 text-[#9B9E9F]" />
              <h2 className="font-editorial mt-3 text-lg font-semibold text-[#141D17]">
                {seriesList.length === 0
                  ? 'No CAS content series created yet'
                  : 'No content series match your filters'}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#5B665F]">
                {seriesList.length === 0
                  ? 'Create recurring campaigns like Dean’s List Spotlights, Research Shorts, or Event Recaps to organize multi-part installments.'
                  : 'Try adjusting your category, status, or search filter.'}
              </p>
              {isAdmin && seriesList.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateSeriesModal}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create First Series</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredSeries.map((series) => {
                const entries = entriesBySeries.get(series.id) || [];
                const progress = computeSeriesProgress(entries);
                const assignedToMe = series.assignedMemberUids.includes(
                  profile.uid
                );

                return (
                  <article
                    key={series.id}
                    className="flex flex-col overflow-hidden rounded-lg border border-[#E4E2D8] bg-white transition-colors hover:border-[#0F401D]/60"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSeriesId(series.id)}
                      className="group block aspect-[16/9] w-full overflow-hidden border-b border-[#ECEAE2] text-left focus-visible:outline-2 focus-visible:outline-[#0F401D]"
                    >
                      <SeriesCoverVisual
                        src={series.coverImage}
                        name={series.name}
                        category={series.category}
                        compact
                      />
                    </button>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5B665F]">
                          <span>{series.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{series.postingSchedule}</span>
                          {assignedToMe && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#0F401D]">
                                Assigned to you
                              </span>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedSeriesId(series.id)}
                          className="font-editorial mt-1.5 block text-left text-lg font-semibold text-[#141D17] hover:text-[#0F401D]"
                        >
                          {series.name}
                        </button>

                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#424E46]">
                          {series.description || 'Recurring CAS content series.'}
                        </p>
                      </div>

                      <div className="mt-4 space-y-3 border-t border-[#ECEAE2] pt-3.5">
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#5B665F]">
                              <strong className="font-mono tabular-nums text-[#0F401D]">
                                {progress.completed}
                              </strong>{' '}
                              completed ·{' '}
                              <strong className="font-mono tabular-nums text-[#141D17]">
                                {progress.remaining}
                              </strong>{' '}
                              remaining
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-[#0F401D]">
                              {progress.percent}%
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
                            <div
                              className="h-full rounded-full bg-[#0F401D]"
                              style={{ width: `${progress.percent}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#5B665F]">
                          <span className="truncate">
                            {series.assignedMemberNames.length > 0
                              ? series.assignedMemberNames.join(', ')
                              : 'No assigned members'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedSeriesId(series.id)}
                            className="shrink-0 font-semibold text-[#0F401D] hover:underline"
                          >
                            Open Series ({entries.length})
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Series Modal */}
      {seriesModalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="series-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#ECEAE2] pb-4">
              <div>
                <h2
                  id="series-modal-title"
                  className="font-editorial text-xl font-semibold text-[#141D17]"
                >
                  {editingSeries ? 'Edit Content Series' : 'Create Content Series'}
                </h2>
                <p className="mt-0.5 text-xs text-[#5B665F]">
                  Configure recurring content series details, posting cadence, cover visual, and team assignments.
                </p>
              </div>
              <button
                type="button"
                disabled={savingSeries}
                onClick={() => setSeriesModalOpen(false)}
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#FAF9F5]"
                aria-label="Close series modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSeries} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Series Name <span className="text-[#6B1422]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={160}
                    value={seriesName}
                    onChange={(e) => setSeriesName(e.target.value)}
                    placeholder="e.g., CAS Faces & Scholars Weekly"
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Category <span className="text-[#6B1422]">*</span>
                  </label>
                  <select
                    value={seriesCategory}
                    onChange={(e) => setSeriesCategory(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  >
                    {allCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Posting Schedule <span className="text-[#6B1422]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={seriesSchedule}
                    onChange={(e) => setSeriesSchedule(e.target.value)}
                    placeholder="e.g., Every Monday · 5:00 PM"
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {SCHEDULE_SUGGESTIONS.slice(0, 3).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSeriesSchedule(preset)}
                        className="rounded border border-[#D5D4CB] bg-white px-2 py-0.5 text-[11px] text-[#424E46] hover:border-[#0F401D]"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={seriesDescription}
                    onChange={(e) => setSeriesDescription(e.target.value)}
                    placeholder="Describe the goal, tone, and audience for this recurring series..."
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  />
                </div>

                {/* Cover Image */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Cover Image (Optional — Upload or HTTPS URL)
                  </label>
                  <div className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="aspect-[16/9] overflow-hidden rounded-md border border-[#E4E2D8] sm:col-span-5">
                      <SeriesCoverVisual
                        src={seriesCoverUrlInput.trim() || seriesCoverImage}
                        name={seriesName || 'CAS Content Series'}
                        category={seriesCategory}
                        compact
                      />
                    </div>
                    <div className="flex flex-col justify-between gap-2 sm:col-span-7">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]">
                          {uploadingCover ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3.5 w-3.5 text-[#0F401D]" />
                          )}
                          <span>Upload Cover Image</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => void handleCoverUpload(e)}
                            className="sr-only"
                          />
                        </label>
                        {(seriesCoverImage || seriesCoverUrlInput) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSeriesCoverImage('');
                              setSeriesCoverUrlInput('');
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-2.5 py-1.5 text-xs font-medium text-[#6B1422]"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Use Editorial Cover</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="url"
                        value={seriesCoverUrlInput}
                        onChange={(e) => {
                          setSeriesCoverUrlInput(e.target.value);
                          if (e.target.value.trim()) {
                            setSeriesCoverImage('');
                          }
                        }}
                        placeholder="Or paste https://... image URL"
                        className="w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-1.5 text-xs text-[#141D17]"
                      />
                    </div>
                  </div>
                </div>

                {/* Assigned Members */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Assigned Team Members ({seriesAssignedUids.length} selected)
                  </label>
                  <div className="mt-1.5 grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-2.5 sm:grid-cols-2">
                    {activeUsers.map((u) => {
                      const checked = seriesAssignedUids.includes(u.uid);
                      return (
                        <label
                          key={u.uid}
                          className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs ${
                            checked
                              ? 'bg-[#E6ECE5] font-medium text-[#0F401D]'
                              : 'text-[#424E46] hover:bg-white'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSeriesMember(u.uid)}
                            className="accent-[#0F401D]"
                          />
                          <span className="truncate">{u.fullName}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#ECEAE2] pt-4">
                <button
                  type="button"
                  disabled={savingSeries}
                  onClick={() => setSeriesModalOpen(false)}
                  className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSeries || uploadingCover}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {savingSeries && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>
                    {editingSeries ? 'Save Series Changes' : 'Create Series'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Series Entry Modal */}
      {entryModalOpen && selectedSeries && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="entry-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#ECEAE2] pb-4">
              <div>
                <h2
                  id="entry-modal-title"
                  className="font-editorial text-xl font-semibold text-[#141D17]"
                >
                  {editingEntry
                    ? `Edit Episode ${editingEntry.episodeNumber}`
                    : `Add Episode to ${selectedSeries.name}`}
                </h2>
                <p className="mt-0.5 text-xs text-[#5B665F]">
                  Track episode status and connect it to Content Management or Content Calendar.
                </p>
              </div>
              <button
                type="button"
                disabled={savingEntry}
                onClick={() => setEntryModalOpen(false)}
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#FAF9F5]"
                aria-label="Close entry modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Episode #
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    required
                    disabled={!isAdmin && Boolean(editingEntry)}
                    value={entryEpNum}
                    onChange={(e) => setEntryEpNum(Number(e.target.value) || 1)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 font-mono text-sm text-[#141D17] disabled:opacity-60"
                  />
                </div>

                <div className="sm:col-span-9">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Episode / Installment Title{' '}
                    <span className="text-[#6B1422]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={180}
                    value={entryTitle}
                    onChange={(e) => setEntryTitle(e.target.value)}
                    placeholder="e.g., Episode 1: Welcome Back CAS Freshmen"
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Status
                  </label>
                  <select
                    value={entryStatus}
                    onChange={(e) =>
                      setEntryStatus(e.target.value as SeriesEntryStatus)
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  >
                    {(isAdmin
                      ? SERIES_ENTRY_STATUSES
                      : MEMBER_ALLOWED_STATUSES
                    ).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Target Date
                  </label>
                  <input
                    type="date"
                    value={entryTargetDate}
                    onChange={(e) => setEntryTargetDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  />
                </div>

                <div className="sm:col-span-12">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Installment Brief / Description
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={entryDescription}
                    onChange={(e) => setEntryDescription(e.target.value)}
                    placeholder="Key talking points, deliverables, or guest highlights..."
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  />
                </div>

                {/* Connect to Content & Calendar */}
                <div className="sm:col-span-6">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#141D17]">
                    <Link2 className="h-3.5 w-3.5 text-[#0F401D]" />
                    <span>Link Content Management Entry</span>
                  </label>
                  <select
                    value={entryLinkedContentId}
                    onChange={(e) => setEntryLinkedContentId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#141D17]"
                  >
                    <option value="">None linked yet</option>
                    {contents
                      .filter((c) => !('archived' in c && c.archived))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} ({c.status})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="sm:col-span-6">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#141D17]">
                    <Calendar className="h-3.5 w-3.5 text-[#6F4D02]" />
                    <span>Link Content Calendar Activity</span>
                  </label>
                  <select
                    value={entryLinkedCalendarId}
                    onChange={(e) => setEntryLinkedCalendarId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#141D17]"
                  >
                    <option value="">None linked yet</option>
                    {activities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.date} · {a.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-12">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Production Notes
                  </label>
                  <input
                    type="text"
                    maxLength={1000}
                    value={entryNotes}
                    onChange={(e) => setEntryNotes(e.target.value)}
                    placeholder="Optional notes, asset status, or reminders..."
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17]"
                  />
                </div>

                {isAdmin && activeUsers.length > 0 && (
                  <div className="sm:col-span-12">
                    <label className="block text-xs font-medium text-[#141D17]">
                      Episode Assignees ({entryAssignedUids.length} selected)
                    </label>
                    <div className="mt-1.5 grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-2.5 sm:grid-cols-2">
                      {activeUsers.map((u) => {
                        const checked = entryAssignedUids.includes(u.uid);
                        return (
                          <label
                            key={u.uid}
                            className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs ${
                              checked
                                ? 'bg-[#E6ECE5] font-medium text-[#0F401D]'
                                : 'text-[#424E46] hover:bg-white'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleEntryMember(u.uid)}
                              className="accent-[#0F401D]"
                            />
                            <span className="truncate">{u.fullName}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#ECEAE2] pt-4">
                <button
                  type="button"
                  disabled={savingEntry}
                  onClick={() => setEntryModalOpen(false)}
                  className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {savingEntry && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>{editingEntry ? 'Save Episode' : 'Add Episode'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Series */}
      <ConfirmDialog
        open={Boolean(deleteSeriesTarget)}
        title="Delete Content Series?"
        description={
          deleteSeriesTarget
            ? `Deleting "${deleteSeriesTarget.name}" permanently removes this series and its episode checklist, while preserving any linked Content Management entries and Content Calendar events.`
            : ''
        }
        confirmLabel="Delete Series"
        destructive
        busy={deletingSeries}
        onConfirm={() => void handleConfirmDeleteSeries()}
        onCancel={() => setDeleteSeriesTarget(null)}
      />

      {/* Confirm Delete Entry */}
      <ConfirmDialog
        open={Boolean(deleteEntryTarget)}
        title="Delete Series Episode?"
        description={
          deleteEntryTarget
            ? `Remove "Ep. ${deleteEntryTarget.episodeNumber}: ${deleteEntryTarget.title}" from this series? Linked Content Management or Calendar records will remain intact.`
            : ''
        }
        confirmLabel="Delete Episode"
        destructive
        busy={deletingEntry}
        onConfirm={() => void handleConfirmDeleteEntry()}
        onCancel={() => setDeleteEntryTarget(null)}
      />
    </div>
  );
};
