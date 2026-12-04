import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  formatFirestoreErrorMessage,
  handleFirestoreError,
  OperationType,
  UserProfile,
} from './firebaseClient';
import {
  CalendarActivityKind,
  createCalendarActivityDoc,
  createContentEntry,
  todayISODate,
} from './memberFirestore';
import {
  createHeadCalendarActivity,
  createHeadContentEntry,
  extractTimestampMillis,
  recordActivityLog,
} from './teamHeadFirestore';

// ==========================================
// 1. Content Series Manager Types & Services
// ==========================================

export const SERIES_ENTRY_STATUSES = [
  'Planned',
  'In Progress',
  'For Review',
  'Approved',
  'Published',
  'Cancelled',
] as const;

export type SeriesEntryStatus = (typeof SERIES_ENTRY_STATUSES)[number];

export interface ContentSeriesDoc {
  id: string;
  name: string;
  description: string;
  category: string;
  coverImage: string;
  assignedMemberUids: string[];
  assignedMemberNames: string[];
  postingSchedule: string;
  archived: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SeriesEntryDoc {
  id: string;
  seriesId: string;
  episodeNumber: number;
  title: string;
  description: string;
  status: SeriesEntryStatus;
  targetDate: string;
  assignedMemberUids: string[];
  assignedMemberNames: string[];
  linkedContentId: string;
  linkedContentTitle: string;
  linkedCalendarId: string;
  linkedCalendarDate: string;
  notes: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SeriesProgressSummary {
  total: number;
  activeTotal: number;
  completed: number;
  approved: number;
  remaining: number;
  cancelled: number;
  percent: number;
}

function genDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function computeSeriesProgress(
  entries: SeriesEntryDoc[]
): SeriesProgressSummary {
  const total = entries.length;
  let completed = 0;
  let approved = 0;
  let cancelled = 0;

  entries.forEach((entry) => {
    if (entry.status === 'Published') {
      completed += 1;
    } else if (entry.status === 'Cancelled') {
      cancelled += 1;
    } else if (entry.status === 'Approved') {
      approved += 1;
    }
  });

  const activeTotal = Math.max(0, total - cancelled);
  const remaining = Math.max(0, activeTotal - completed);
  const percent =
    activeTotal > 0 ? Math.round((completed / activeTotal) * 100) : 0;

  return {
    total,
    activeTotal,
    completed,
    approved,
    remaining,
    cancelled,
    percent,
  };
}

export function subscribeContentSeries(
  onData: (series: ContentSeriesDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = 'content_series';
  return onSnapshot(
    query(collection(db, path)),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as ContentSeriesDoc),
        id: d.id,
      }));
      items.sort(
        (a, b) =>
          extractTimestampMillis(b.updatedAt) -
            extractTimestampMillis(a.updatedAt) ||
          a.name.localeCompare(b.name)
      );
      onData(items);
    },
    (error) => {
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path,
          })
        )
      );
    }
  );
}

export function subscribeSeriesEntries(
  onData: (entries: SeriesEntryDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = 'series_entries';
  return onSnapshot(
    query(collection(db, path)),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as SeriesEntryDoc),
        id: d.id,
      }));
      items.sort(
        (a, b) =>
          a.episodeNumber - b.episodeNumber ||
          a.targetDate.localeCompare(b.targetDate)
      );
      onData(items);
    },
    (error) => {
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path,
          })
        )
      );
    }
  );
}

export async function createContentSeries(
  actor: UserProfile,
  input: {
    name: string;
    description: string;
    category: string;
    coverImage: string;
    assignedMemberUids: string[];
    assignedMemberNames: string[];
    postingSchedule: string;
  }
): Promise<ContentSeriesDoc> {
  const id = genDocId('ser');
  const path = `content_series/${id}`;
  const payload = {
    id,
    name: input.name.trim().slice(0, 160),
    description: input.description.trim().slice(0, 2000),
    category: input.category.trim().slice(0, 80),
    coverImage: input.coverImage.trim().slice(0, 65000),
    assignedMemberUids: input.assignedMemberUids.slice(0, 25),
    assignedMemberNames: input.assignedMemberNames.slice(0, 25),
    postingSchedule: input.postingSchedule.trim().slice(0, 120),
    archived: false,
    createdByUid: actor.uid,
    createdByName: actor.fullName.slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'content_series', id), payload);
    await recordActivityLog(actor, {
      action: 'Created content series',
      targetType: 'series',
      targetId: id,
      targetTitle: payload.name,
      details: `${payload.category} · ${payload.postingSchedule}`,
    }).catch(() => undefined);
    return payload as ContentSeriesDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path, actor.role);
  }
}

export async function updateContentSeries(
  actor: UserProfile,
  seriesId: string,
  patch: Partial<{
    name: string;
    description: string;
    category: string;
    coverImage: string;
    assignedMemberUids: string[];
    assignedMemberNames: string[];
    postingSchedule: string;
    archived: boolean;
  }>
): Promise<void> {
  const path = `content_series/${seriesId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined)
    cleanPatch.name = patch.name.trim().slice(0, 160);
  if (patch.description !== undefined)
    cleanPatch.description = patch.description.trim().slice(0, 2000);
  if (patch.category !== undefined)
    cleanPatch.category = patch.category.trim().slice(0, 80);
  if (patch.coverImage !== undefined)
    cleanPatch.coverImage = patch.coverImage.trim().slice(0, 65000);
  if (patch.assignedMemberUids !== undefined)
    cleanPatch.assignedMemberUids = patch.assignedMemberUids.slice(0, 25);
  if (patch.assignedMemberNames !== undefined)
    cleanPatch.assignedMemberNames = patch.assignedMemberNames.slice(0, 25);
  if (patch.postingSchedule !== undefined)
    cleanPatch.postingSchedule = patch.postingSchedule.trim().slice(0, 120);
  if (patch.archived !== undefined) cleanPatch.archived = patch.archived;

  try {
    await updateDoc(doc(db, 'content_series', seriesId), cleanPatch);
    await recordActivityLog(actor, {
      action: 'Updated content series',
      targetType: 'series',
      targetId: seriesId,
      targetTitle: patch.name?.trim() || seriesId,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, actor.role);
  }
}

export async function archiveOrRestoreContentSeries(
  actor: UserProfile,
  series: ContentSeriesDoc,
  archived: boolean
): Promise<void> {
  const path = `content_series/${series.id}`;
  try {
    await updateDoc(doc(db, 'content_series', series.id), {
      archived,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(actor, {
      action: archived ? 'Archived content series' : 'Restored content series',
      targetType: 'series',
      targetId: series.id,
      targetTitle: series.name,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, actor.role);
  }
}

export async function deleteContentSeries(
  actor: UserProfile,
  series: ContentSeriesDoc,
  entriesToDelete: SeriesEntryDoc[]
): Promise<void> {
  const path = `content_series/${series.id}`;
  try {
    const chunkSize = 400;
    for (let i = 0; i < entriesToDelete.length; i += chunkSize) {
      const batch = writeBatch(db);
      entriesToDelete.slice(i, i + chunkSize).forEach((entry) => {
        batch.delete(doc(db, 'series_entries', entry.id));
      });
      await batch.commit();
    }

    await deleteDoc(doc(db, 'content_series', series.id));
    await recordActivityLog(actor, {
      action: 'Deleted content series',
      targetType: 'series',
      targetId: series.id,
      targetTitle: series.name,
      details: `Removed ${entriesToDelete.length} series ${entriesToDelete.length === 1 ? 'entry' : 'entries'} while preserving linked Content Management & Calendar records.`,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, actor.role);
  }
}

export async function createSeriesEntry(
  actor: UserProfile,
  input: {
    seriesId: string;
    episodeNumber: number;
    title: string;
    description: string;
    status: SeriesEntryStatus;
    targetDate: string;
    assignedMemberUids: string[];
    assignedMemberNames: string[];
    linkedContentId?: string;
    linkedContentTitle?: string;
    linkedCalendarId?: string;
    linkedCalendarDate?: string;
    notes?: string;
  }
): Promise<SeriesEntryDoc> {
  const id = genDocId('sep');
  const path = `series_entries/${id}`;
  const epNum = Math.min(999, Math.max(1, Math.round(input.episodeNumber || 1)));

  const payload = {
    id,
    seriesId: input.seriesId,
    episodeNumber: epNum,
    title: input.title.trim().slice(0, 180),
    description: input.description.trim().slice(0, 1500),
    status: input.status,
    targetDate: (input.targetDate || '').trim().slice(0, 10),
    assignedMemberUids: input.assignedMemberUids.slice(0, 25),
    assignedMemberNames: input.assignedMemberNames.slice(0, 25),
    linkedContentId: (input.linkedContentId || '').trim().slice(0, 128),
    linkedContentTitle: (input.linkedContentTitle || '').trim().slice(0, 180),
    linkedCalendarId: (input.linkedCalendarId || '').trim().slice(0, 128),
    linkedCalendarDate: (input.linkedCalendarDate || '').trim().slice(0, 10),
    notes: (input.notes || '').trim().slice(0, 1000),
    createdByUid: actor.uid,
    createdByName: actor.fullName.slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'series_entries', id), payload);
    await recordActivityLog(actor, {
      action: 'Added series episode/entry',
      targetType: 'series',
      targetId: id,
      targetTitle: `Ep. ${epNum}: ${payload.title}`,
      details: `Status: ${payload.status}`,
    }).catch(() => undefined);
    return payload as SeriesEntryDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path, actor.role);
  }
}

export async function updateSeriesEntry(
  actor: UserProfile,
  entry: SeriesEntryDoc,
  patch: Partial<{
    episodeNumber: number;
    title: string;
    description: string;
    status: SeriesEntryStatus;
    targetDate: string;
    assignedMemberUids: string[];
    assignedMemberNames: string[];
    linkedContentId: string;
    linkedContentTitle: string;
    linkedCalendarId: string;
    linkedCalendarDate: string;
    notes: string;
  }>,
  isAdmin: boolean
): Promise<void> {
  const path = `series_entries/${entry.id}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (isAdmin && patch.episodeNumber !== undefined) {
    cleanPatch.episodeNumber = Math.min(
      999,
      Math.max(1, Math.round(patch.episodeNumber || 1))
    );
  }
  if (patch.title !== undefined)
    cleanPatch.title = patch.title.trim().slice(0, 180);
  if (patch.description !== undefined)
    cleanPatch.description = patch.description.trim().slice(0, 1500);
  if (patch.status !== undefined) cleanPatch.status = patch.status;
  if (patch.targetDate !== undefined)
    cleanPatch.targetDate = patch.targetDate.trim().slice(0, 10);
  if (isAdmin && patch.assignedMemberUids !== undefined)
    cleanPatch.assignedMemberUids = patch.assignedMemberUids.slice(0, 25);
  if (isAdmin && patch.assignedMemberNames !== undefined)
    cleanPatch.assignedMemberNames = patch.assignedMemberNames.slice(0, 25);
  if (patch.linkedContentId !== undefined)
    cleanPatch.linkedContentId = patch.linkedContentId.trim().slice(0, 128);
  if (patch.linkedContentTitle !== undefined)
    cleanPatch.linkedContentTitle = patch.linkedContentTitle
      .trim()
      .slice(0, 180);
  if (patch.linkedCalendarId !== undefined)
    cleanPatch.linkedCalendarId = patch.linkedCalendarId.trim().slice(0, 128);
  if (patch.linkedCalendarDate !== undefined)
    cleanPatch.linkedCalendarDate = patch.linkedCalendarDate
      .trim()
      .slice(0, 10);
  if (patch.notes !== undefined)
    cleanPatch.notes = patch.notes.trim().slice(0, 1000);

  try {
    await updateDoc(doc(db, 'series_entries', entry.id), cleanPatch);
    await recordActivityLog(actor, {
      action: 'Updated series episode/entry',
      targetType: 'series',
      targetId: entry.id,
      targetTitle: patch.title?.trim() || entry.title,
      details: patch.status ? `Status set to ${patch.status}` : undefined,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, actor.role);
  }
}

export async function deleteSeriesEntry(
  actor: UserProfile,
  entry: SeriesEntryDoc
): Promise<void> {
  const path = `series_entries/${entry.id}`;
  try {
    await deleteDoc(doc(db, 'series_entries', entry.id));
    await recordActivityLog(actor, {
      action: 'Deleted series entry',
      targetType: 'series',
      targetId: entry.id,
      targetTitle: entry.title,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, actor.role);
  }
}

export async function createLinkedContentForSeriesEntry(
  actor: UserProfile,
  series: ContentSeriesDoc,
  entry: SeriesEntryDoc,
  isAdmin: boolean
): Promise<string> {
  const contentTitle = `${series.name} — Ep. ${entry.episodeNumber}: ${entry.title}`.slice(
    0,
    180
  );
  const brief = (
    entry.description ||
    `Installment #${entry.episodeNumber} of "${series.name}" (${series.postingSchedule}).`
  ).slice(0, 1000);
  const targetDate = entry.targetDate || todayISODate();

  let contentId = '';
  if (isAdmin) {
    const uids =
      entry.assignedMemberUids.length > 0
        ? entry.assignedMemberUids
        : series.assignedMemberUids.length > 0
        ? series.assignedMemberUids
        : [actor.uid];
    const names =
      entry.assignedMemberNames.length > 0
        ? entry.assignedMemberNames
        : series.assignedMemberNames.length > 0
        ? series.assignedMemberNames
        : [actor.fullName];

    const created = await createHeadContentEntry(actor, {
      title: contentTitle,
      category: series.category,
      brief,
      targetDate,
      assignedMemberUids: uids,
      assignedMemberNames: names,
      status: entry.status === 'For Review' ? 'For Review' : 'Draft',
    });
    contentId = created.id;
  } else {
    const created = await createContentEntry(actor, {
      title: contentTitle,
      category: series.category,
      brief,
      targetDate,
      status: 'Draft',
    });
    contentId = created.id;
  }

  await updateSeriesEntry(
    actor,
    entry,
    {
      linkedContentId: contentId,
      linkedContentTitle: contentTitle,
    },
    isAdmin
  );

  return contentId;
}

export async function createLinkedCalendarForSeriesEntry(
  actor: UserProfile,
  series: ContentSeriesDoc,
  entry: SeriesEntryDoc,
  isAdmin: boolean,
  options: {
    date?: string;
    startTime?: string;
    endTime?: string;
    activityKind?: CalendarActivityKind | 'Content Publication';
  } = {}
): Promise<{ id: string; date: string }> {
  const eventTitle = `${series.name} (Ep. ${entry.episodeNumber}): ${entry.title}`.slice(
    0,
    180
  );
  const eventDate = options.date || entry.targetDate || todayISODate();
  const startTime = options.startTime || '09:00';
  const endTime = options.endTime || '10:00';
  const notes = (
    entry.description ||
    `Series: ${series.name} · Schedule: ${series.postingSchedule}`
  ).slice(0, 1500);

  let calendarId = '';
  if (isAdmin) {
    const uids =
      entry.assignedMemberUids.length > 0
        ? entry.assignedMemberUids
        : series.assignedMemberUids.length > 0
        ? series.assignedMemberUids
        : [actor.uid];
    const names =
      entry.assignedMemberNames.length > 0
        ? entry.assignedMemberNames
        : series.assignedMemberNames.length > 0
        ? series.assignedMemberNames
        : [actor.fullName];

    const created = await createHeadCalendarActivity(actor, {
      title: eventTitle,
      activityKind: 'Content Publication',
      date: eventDate,
      deadlineDate: eventDate,
      startTime,
      endTime,
      category: series.category,
      locationOrLink: '',
      notes,
      assigneeNames: names.join(', ') || actor.fullName,
      assigneeUids: uids,
      linkedContentId: entry.linkedContentId || '',
      approvalStatus: 'Approved',
    });
    calendarId = created.id;
  } else {
    const created = await createCalendarActivityDoc(actor, {
      title: eventTitle,
      activityKind: 'Publication Schedule',
      date: eventDate,
      startTime,
      endTime,
      category: series.category,
      locationOrLink: '',
      notes,
      assigneeNames:
        entry.assignedMemberNames.join(', ') ||
        series.assignedMemberNames.join(', ') ||
        actor.fullName,
    });
    calendarId = created.id;
  }

  await updateSeriesEntry(
    actor,
    entry,
    {
      linkedCalendarId: calendarId,
      linkedCalendarDate: eventDate,
    },
    isAdmin
  );

  return { id: calendarId, date: eventDate };
}

// ==========================================
// 2. Content Voting Types & Services
// ==========================================

export type PollSelectionMode = 'single' | 'multiple';
export type PollStoredStatus = 'open' | 'closed' | 'archived';
export type PollDisplayState = 'Open' | 'Upcoming' | 'Closed' | 'Archived';

export interface PollOptionItem {
  id: string;
  label: string;
  description?: string;
}

export interface ContentPollDoc {
  id: string;
  title: string;
  description: string;
  options: PollOptionItem[];
  selectionMode: PollSelectionMode;
  maxSelections: number;
  opensAt: unknown;
  deadlineAt: unknown;
  status: PollStoredStatus;
  winningOptionId: string;
  winningOptionLabel: string;
  winnerNote: string;
  winnerAnnouncedAt: string;
  winnerAnnouncedByUid: string;
  winnerAnnouncedByName: string;
  closedAt: string;
  closedByUid: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PollVoteDoc {
  id: string;
  pollId: string;
  voterUid: string;
  voterName: string;
  voterRole: 'team_member' | 'team_head' | 'owner';
  selectedOptionIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function derivePollDisplayState(
  poll: ContentPollDoc,
  nowMs = Date.now()
): PollDisplayState {
  if (poll.status === 'archived') return 'Archived';
  if (poll.status === 'closed') return 'Closed';
  const deadlineMs = extractTimestampMillis(poll.deadlineAt);
  if (deadlineMs > 0 && nowMs >= deadlineMs) return 'Closed';
  const opensMs = extractTimestampMillis(poll.opensAt);
  if (opensMs > nowMs) return 'Upcoming';
  return 'Open';
}

export function formatPollTimestamp(ts: unknown): string {
  const ms = extractTimestampMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function toDatetimeLocalValue(ts: unknown): string {
  const ms = extractTimestampMillis(ts);
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function subscribeContentPolls(
  onData: (polls: ContentPollDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = 'content_polls';
  return onSnapshot(
    query(collection(db, path)),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as ContentPollDoc),
        id: d.id,
      }));
      items.sort(
        (a, b) =>
          extractTimestampMillis(b.createdAt) -
          extractTimestampMillis(a.createdAt)
      );
      onData(items);
    },
    (error) => {
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path,
          })
        )
      );
    }
  );
}

export function subscribePollVotes(
  onData: (votes: PollVoteDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = 'poll_votes';
  return onSnapshot(
    query(collection(db, path)),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as PollVoteDoc),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path,
          })
        )
      );
    }
  );
}

function sanitizePollOptions(
  rawOptions: { id?: string; label: string; description?: string }[]
): PollOptionItem[] {
  return rawOptions
    .map((opt, idx) => ({
      id:
        opt.id && /^[a-zA-Z0-9_-]+$/.test(opt.id)
          ? opt.id.slice(0, 64)
          : `opt_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
      label: opt.label.trim().slice(0, 160),
      ...(opt.description?.trim()
        ? { description: opt.description.trim().slice(0, 400) }
        : {}),
    }))
    .filter((opt) => opt.label.length >= 1)
    .slice(0, 12);
}

export async function createContentPoll(
  actor: UserProfile,
  input: {
    title: string;
    description: string;
    options: { id?: string; label: string; description?: string }[];
    selectionMode: PollSelectionMode;
    maxSelections: number;
    opensAtDate?: Date | null;
    deadlineDate: Date;
  }
): Promise<ContentPollDoc> {
  const cleanOptions = sanitizePollOptions(input.options);
  if (cleanOptions.length < 2) {
    throw new Error('Please provide at least two voting options.');
  }

  const opensDate =
    input.opensAtDate && input.opensAtDate.getTime() > Date.now()
      ? input.opensAtDate
      : new Date(Date.now() - 2000);
  if (input.deadlineDate.getTime() <= opensDate.getTime()) {
    throw new Error('Voting deadline must be after the poll start time.');
  }

  const maxSelections =
    input.selectionMode === 'single'
      ? 1
      : Math.min(cleanOptions.length, Math.max(2, Math.round(input.maxSelections || 2)));

  const id = genDocId('poll');
  const path = `content_polls/${id}`;

  const payload = {
    id,
    title: input.title.trim().slice(0, 180),
    description: input.description.trim().slice(0, 2000),
    options: cleanOptions,
    selectionMode: input.selectionMode,
    maxSelections,
    opensAt: Timestamp.fromDate(opensDate),
    deadlineAt: Timestamp.fromDate(input.deadlineDate),
    status: 'open' as const,
    winningOptionId: '',
    winningOptionLabel: '',
    winnerNote: '',
    winnerAnnouncedAt: '',
    winnerAnnouncedByUid: '',
    winnerAnnouncedByName: '',
    closedAt: '',
    closedByUid: '',
    createdByUid: actor.uid,
    createdByName: actor.fullName.slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'content_polls', id), payload);
    await recordActivityLog(actor, {
      action: 'Created content poll',
      targetType: 'poll',
      targetId: id,
      targetTitle: payload.title,
      details: `${input.selectionMode === 'single' ? 'Single choice' : `Up to ${maxSelections} choices`} · ${cleanOptions.length} options`,
    }).catch(() => undefined);
    return payload as ContentPollDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path, actor.role);
  }
}

export async function updateContentPoll(
  actor: UserProfile,
  poll: ContentPollDoc,
  patch: {
    title: string;
    description: string;
    options: { id?: string; label: string; description?: string }[];
    selectionMode: PollSelectionMode;
    maxSelections: number;
    opensAtDate: Date;
    deadlineDate: Date;
  }
): Promise<void> {
  const cleanOptions = sanitizePollOptions(patch.options);
  if (cleanOptions.length < 2) {
    throw new Error('Please keep at least two voting options.');
  }
  if (patch.deadlineDate.getTime() <= patch.opensAtDate.getTime()) {
    throw new Error('Voting deadline must be after the poll start time.');
  }

  const maxSelections =
    patch.selectionMode === 'single'
      ? 1
      : Math.min(
          cleanOptions.length,
          Math.max(2, Math.round(patch.maxSelections || 2))
        );

  const path = `content_polls/${poll.id}`;
  try {
    await updateDoc(doc(db, 'content_polls', poll.id), {
      title: patch.title.trim().slice(0, 180),
      description: patch.description.trim().slice(0, 2000),
      options: cleanOptions,
      selectionMode: patch.selectionMode,
      maxSelections,
      opensAt: Timestamp.fromDate(patch.opensAtDate),
      deadlineAt: Timestamp.fromDate(patch.deadlineDate),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(actor, {
      action: 'Updated content poll',
      targetType: 'poll',
      targetId: poll.id,
      targetTitle: patch.title.trim(),
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, actor.role);
  }
}

export async function closeContentPoll(
  actor: UserProfile,
  poll: ContentPollDoc
): Promise<void> {
  const path = `content_polls/${poll.id}`;
  try {
    await updateDoc(doc(db, 'content_polls', poll.id), {
      status: 'closed',
      closedAt: new Date().toISOString(),
      closedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(actor, {
      action: 'Closed voting poll',
      targetType: 'poll',
      targetId: poll.id,
      targetTitle: poll.title,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, actor.role);
  }
}

export async function archiveContentPoll(
  actor: UserProfile,
  poll: ContentPollDoc,
  archived: boolean
): Promise<void> {
  const path = `content_polls/${poll.id}`;
  try {
    await updateDoc(doc(db, 'content_polls', poll.id), {
      status: archived ? 'archived' : 'closed',
      ...(archived && !poll.closedAt
        ? {
            closedAt: new Date().toISOString(),
            closedByUid: actor.uid,
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(actor, {
      action: archived ? 'Archived voting poll' : 'Restored poll to closed history',
      targetType: 'poll',
      targetId: poll.id,
      targetTitle: poll.title,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, actor.role);
  }
}

export async function announcePollWinner(
  actor: UserProfile,
  poll: ContentPollDoc,
  winningOptionId: string,
  winnerNote: string
): Promise<void> {
  const option = poll.options.find((o) => o.id === winningOptionId);
  if (!option) {
    throw new Error('Selected winning option was not found on this poll.');
  }

  const path = `content_polls/${poll.id}`;
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'content_polls', poll.id), {
      winningOptionId: option.id,
      winningOptionLabel: option.label.slice(0, 160),
      winnerNote: winnerNote.trim().slice(0, 500),
      winnerAnnouncedAt: nowIso,
      winnerAnnouncedByUid: actor.uid,
      winnerAnnouncedByName: actor.fullName.slice(0, 120),
      ...(poll.status === 'open'
        ? {
            status: 'closed',
            closedAt: nowIso,
            closedByUid: actor.uid,
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(actor, {
      action: 'Announced poll winner',
      targetType: 'poll',
      targetId: poll.id,
      targetTitle: poll.title,
      details: `Winner: ${option.label}`,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, actor.role);
  }
}

export async function deleteContentPoll(
  actor: UserProfile,
  poll: ContentPollDoc,
  pollVotes: PollVoteDoc[]
): Promise<void> {
  const path = `content_polls/${poll.id}`;
  try {
    const chunkSize = 400;
    for (let i = 0; i < pollVotes.length; i += chunkSize) {
      const batch = writeBatch(db);
      pollVotes.slice(i, i + chunkSize).forEach((vote) => {
        batch.delete(doc(db, 'poll_votes', vote.id));
      });
      await batch.commit();
    }
    await deleteDoc(doc(db, 'content_polls', poll.id));
    await recordActivityLog(actor, {
      action: 'Deleted voting poll',
      targetType: 'poll',
      targetId: poll.id,
      targetTitle: poll.title,
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, actor.role);
  }
}

export async function submitPollVote(
  actor: UserProfile,
  poll: ContentPollDoc,
  rawSelectedOptionIds: string[]
): Promise<void> {
  const validOptionIds = new Set(poll.options.map((o) => o.id));
  const uniqueSelected = Array.from(new Set(rawSelectedOptionIds)).filter((id) =>
    validOptionIds.has(id)
  );

  if (uniqueSelected.length === 0) {
    throw new Error('Please select at least one option before submitting your vote.');
  }

  const limit = poll.selectionMode === 'single' ? 1 : poll.maxSelections;
  if (uniqueSelected.length > limit) {
    throw new Error(
      limit === 1
        ? 'Only 1 option may be selected for this poll.'
        : `You may select at most ${limit} options for this poll.`
    );
  }

  const displayState = derivePollDisplayState(poll, Date.now());
  if (displayState !== 'Open') {
    throw new Error(
      displayState === 'Upcoming'
        ? 'Voting has not opened for this poll yet.'
        : 'Voting is closed for this poll. Votes can no longer be submitted or changed.'
    );
  }

  const voteId = `${poll.id}__${actor.uid}`;
  const path = `poll_votes/${voteId}`;
  const voteRef = doc(db, 'poll_votes', voteId);

  try {
    await runTransaction(db, async (tx) => {
      const existingVote = await tx.get(voteRef);
      if (existingVote.exists()) {
        tx.update(voteRef, {
          selectedOptionIds: uniqueSelected,
          voterName: actor.fullName.slice(0, 120),
          voterRole: actor.role,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(voteRef, {
          id: voteId,
          pollId: poll.id,
          voterUid: actor.uid,
          voterName: actor.fullName.slice(0, 120),
          voterRole: actor.role,
          selectedOptionIds: uniqueSelected,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path, actor.role);
  }
}
