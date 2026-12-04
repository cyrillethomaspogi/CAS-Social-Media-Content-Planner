import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  CasProgram,
  db,
  formatFirestoreErrorMessage,
  handleFirestoreError,
  isOwnerProfile,
  OperationType,
  updateUserStatusAdmin,
  UserProfile,
} from './firebaseClient';
import {
  CalendarActivityDoc,
  CAS_CONTENT_CATEGORIES,
  ContentEntryDoc,
  ContentEntryStatus,
  ContentIdeaDoc,
  DriveAssetReference,
  IdeaStatus,
  MemberTaskDoc,
  MemberTaskStatus,
  TaskPriorityLevel,
  todayISODate,
} from './memberFirestore';

export const TEAM_HEAD_CALENDAR_KINDS = [
  'Content Publication',
  'Brainstorming',
  'Content Planning',
  'Caption Writing',
  'Graphic Design',
  'Video Editing',
  'Content Submission',
  'Content Review',
  'Team Meeting',
  'Event Coverage',
  'Other Team Activities',
  'Activity Deadline',
  'Publication Schedule',
  'Internal Activity',
  'Production Session',
] as const;

export type HeadCalendarActivityKind =
  (typeof TEAM_HEAD_CALENDAR_KINDS)[number];

export interface IdeaDiscussionNote {
  id: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface HeadIdeaDoc extends ContentIdeaDoc {
  discussionNotes?: IdeaDiscussionNote[];
}

export interface ContentReviewHistoryItem {
  id: string;
  reviewerUid: string;
  reviewerName: string;
  reviewerRole: 'team_head' | 'team_member' | 'owner';
  decision:
    | 'Submitted'
    | 'Approved'
    | 'Revision Requested'
    | 'Returned to Creator'
    | 'Published';
  feedback: string;
  timestamp: string;
}

export interface ContentMetricsData {
  reach: number;
  reactions: number;
  comments: number;
  shares: number;
  clicks: number;
}

export interface HeadContentEntryDoc extends ContentEntryDoc {
  assignedMemberUids?: string[];
  assignedMemberNames?: string[];
  archived?: boolean;
  archivedAt?: string;
  archivedByUid?: string;
  reviewHistory?: ContentReviewHistoryItem[];
  revisionNotes?: string;
  actualPublishDate?: string;
  publishedUrl?: string;
  metrics?: ContentMetricsData;
}

export interface HeadTaskDoc extends MemberTaskDoc {
  startDate?: string;
  assigneeUids?: string[];
  assigneeNames?: string[];
  archived?: boolean;
}

export interface HeadCalendarActivityDoc
  extends Omit<CalendarActivityDoc, 'activityKind'> {
  activityKind: HeadCalendarActivityKind;
  deadlineDate?: string;
  actualPublishDate?: string;
  assigneeUids?: string[];
  linkedContentId?: string;
}

export interface ManagedUserProfile extends UserProfile {
  accountStatus?: 'Active' | 'Suspended';
  teamPosition?: string;
}

export interface ContentCategoryDoc {
  id: string;
  name: string;
  description: string;
  colorHex: string;
  active: boolean;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceGeneralSettings {
  academicTerm: string;
  pageName: string;
  defaultCalendarView: 'month' | 'week' | 'day';
  defaultTaskView: 'kanban' | 'list';
  defaultTaskPriority: TaskPriorityLevel;
  manualPublishReminder: boolean;
  sharedDriveFolderId: string;
  sharedDriveFolderName: string;
  linkedSpreadsheetId: string;
  linkedSpreadsheetTitle: string;
  lastSheetSyncAt: string;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface ActivityLogDoc {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: 'team_member' | 'team_head' | 'owner';
  action: string;
  targetType:
    | 'content'
    | 'task'
    | 'idea'
    | 'calendar'
    | 'member'
    | 'category'
    | 'settings'
    | 'file'
    | 'series'
    | 'poll';
  targetId: string;
  targetTitle: string;
  details: string;
  createdAt?: unknown;
}

export interface MemberNotificationDoc {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  type: 'review_approved' | 'review_revision' | 'task_assigned' | 'general';
  targetId: string;
  senderUid: string;
  senderName: string;
  read: boolean;
  createdAt?: unknown;
}

export const DEFAULT_WORKSPACE_SETTINGS: Omit<
  WorkspaceGeneralSettings,
  'updatedByUid' | 'updatedAt'
> = {
  academicTerm: 'Academic Year 2025-2026',
  pageName: 'College of Arts and Sciences - City College of Cagayan de Oro',
  defaultCalendarView: 'month',
  defaultTaskView: 'kanban',
  defaultTaskPriority: 'Standard',
  manualPublishReminder: true,
  sharedDriveFolderId: '',
  sharedDriveFolderName: '',
  linkedSpreadsheetId: '',
  linkedSpreadsheetTitle: '',
  lastSheetSyncAt: '',
};

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function extractTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'seconds' in ts &&
    typeof (ts as { seconds?: unknown }).seconds === 'number'
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function formatFirestoreTimestamp(ts: unknown): string {
  const ms = extractTimestampMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatFirestoreDateTime(ts: unknown): string {
  const ms = extractTimestampMillis(ts);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// --- Activity Log Helper ---

export async function recordActivityLog(
  actor: UserProfile,
  input: {
    action: string;
    targetType: ActivityLogDoc['targetType'];
    targetId?: string;
    targetTitle?: string;
    details?: string;
  }
): Promise<void> {
  const id = genId('log');
  const path = `activity_logs/${id}`;
  try {
    await setDoc(doc(db, 'activity_logs', id), {
      id,
      actorUid: actor.uid,
      actorName: actor.fullName.slice(0, 120),
      actorRole: actor.role,
      action: input.action.slice(0, 120),
      targetType: input.targetType,
      targetId: (input.targetId || '').slice(0, 128),
      targetTitle: (input.targetTitle || '').slice(0, 200),
      details: (input.details || '').slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createMemberNotification(
  sender: UserProfile,
  input: {
    recipientUid: string;
    title: string;
    message: string;
    type: MemberNotificationDoc['type'];
    targetId?: string;
  }
): Promise<void> {
  const id = genId('ntf');
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      recipientUid: input.recipientUid,
      title: input.title.slice(0, 160),
      message: input.message.slice(0, 1200),
      type: input.type,
      targetId: (input.targetId || '').slice(0, 128),
      senderUid: sender.uid,
      senderName: sender.fullName.slice(0, 120),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Real-Time Subscriptions ---

export function subscribeAllUsers(
  onData: (users: ManagedUserProfile[]) => void,
  onError: (err: unknown) => void
) {
  return onSnapshot(
    query(collection(db, 'users')),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as ManagedUserProfile),
        uid: d.id,
      }));
      items.sort((a, b) => a.fullName.localeCompare(b.fullName));
      onData(items);
    },
    (error) =>
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'users',
          })
        )
      )
  );
}

export function subscribeAllContents(
  onData: (contents: HeadContentEntryDoc[]) => void,
  onError: (err: unknown) => void
) {
  return onSnapshot(
    query(collection(db, 'contents')),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as HeadContentEntryDoc);
      items.sort(
        (a, b) =>
          extractTimestampMillis(b.updatedAt) -
            extractTimestampMillis(a.updatedAt) || (b.id > a.id ? 1 : -1)
      );
      onData(items);
    },
    (error) =>
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'contents',
          })
        )
      )
  );
}

export function subscribeAllTasks(
  onData: (tasks: HeadTaskDoc[]) => void,
  onError: (err: unknown) => void
) {
  return onSnapshot(
    query(collection(db, 'tasks')),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as HeadTaskDoc);
      items.sort((a, b) => a.deadline.localeCompare(b.deadline));
      onData(items);
    },
    (error) =>
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'tasks',
          })
        )
      )
  );
}

export function subscribeAllIdeas(
  onData: (ideas: HeadIdeaDoc[]) => void,
  onError: (err: unknown) => void
) {
  return onSnapshot(
    query(collection(db, 'ideas')),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as HeadIdeaDoc);
      items.sort((a, b) => b.dateSubmitted.localeCompare(a.dateSubmitted));
      onData(items);
    },
    (error) =>
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'ideas',
          })
        )
      )
  );
}

export function subscribeHeadCalendarActivities(
  onData: (activities: HeadCalendarActivityDoc[]) => void,
  onError: (err: unknown) => void
) {
  return onSnapshot(
    query(collection(db, 'calendar_activities')),
    (snapshot) => {
      const items = snapshot.docs.map(
        (d) => d.data() as HeadCalendarActivityDoc
      );
      items.sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
      );
      onData(items);
    },
    (error) =>
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'calendar_activities',
          })
        )
      )
  );
}

export function subscribeCategories(
  onData: (categories: ContentCategoryDoc[]) => void,
  onError: (err: unknown) => void
) {
  return onSnapshot(
    query(collection(db, 'categories')),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as ContentCategoryDoc);
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (error) =>
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'categories',
          })
        )
      )
  );
}

export function subscribeActivityLogs(
  onData: (logs: ActivityLogDoc[]) => void,
  onError: (err: unknown) => void
) {
  return onSnapshot(
    query(collection(db, 'activity_logs')),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as ActivityLogDoc);
      items.sort(
        (a, b) =>
          extractTimestampMillis(b.createdAt) -
          extractTimestampMillis(a.createdAt)
      );
      onData(items);
    },
    (error) =>
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'activity_logs',
          })
        )
      )
  );
}

export function subscribeWorkspaceSettings(
  onData: (settings: WorkspaceGeneralSettings | null) => void,
  onError: (err: unknown) => void
) {
  return onSnapshot(
    doc(db, 'workspace_settings', 'general'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as WorkspaceGeneralSettings) : null);
    },
    (error) =>
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.GET,
            path: 'workspace_settings/general',
          })
        )
      )
  );
}

// --- Team Management ---

export async function updateMemberAdminMetadata(
  actor: UserProfile,
  targetMember: ManagedUserProfile,
  patch: {
    program: CasProgram;
    section: string;
    teamPosition: string;
    accountStatus: 'Active' | 'Suspended';
  }
): Promise<void> {
  if (targetMember.role !== 'team_member') {
    throw new Error('Only Team Member administrative details can be updated here.');
  }
  const path = `users/${targetMember.uid}`;
  const currentStatus = targetMember.accountStatus || 'Active';

  try {
    await updateDoc(doc(db, 'users', targetMember.uid), {
      program: patch.program,
      section: patch.section.trim().slice(0, 40),
      teamPosition: patch.teamPosition.trim().slice(0, 80),
      ...(isOwnerProfile(actor)
        ? {
            uid: targetMember.uid,
            isOwner: false,
            isAdmin: false,
          }
        : {}),
      updatedAt: serverTimestamp(),
    });

    if (patch.accountStatus !== currentStatus) {
      if (!auth.currentUser) {
        throw new Error('Authentication session required to update account status.');
      }
      await updateUserStatusAdmin(
        auth.currentUser,
        targetMember.uid,
        patch.accountStatus
      );
    }

    await recordActivityLog(actor, {
      action: 'Updated team member details',
      targetType: 'member',
      targetId: targetMember.uid,
      targetTitle: targetMember.fullName,
      details: `${patch.program} · Section ${patch.section.trim()} (${patch.accountStatus})`,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.startsWith('{') &&
      !error.message.includes('permission-denied')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path, actor.role);
  }
}

// --- Category Management ---

export function mergeCategoryNames(
  customCategories: ContentCategoryDoc[]
): string[] {
  const set = new Set<string>(CAS_CONTENT_CATEGORIES);
  customCategories
    .filter((c) => c.active)
    .forEach((c) => set.add(c.name));
  return Array.from(set);
}

export async function createCategoryDoc(
  actor: UserProfile,
  input: { name: string; description: string; colorHex: string }
): Promise<void> {
  const id = genId('cat');
  const path = `categories/${id}`;
  try {
    await setDoc(doc(db, 'categories', id), {
      id,
      name: input.name.trim().slice(0, 80),
      description: input.description.trim().slice(0, 240),
      colorHex: /^#[0-9a-fA-F]{6}$/.test(input.colorHex)
        ? input.colorHex
        : '#0F401D',
      active: true,
      createdByUid: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(actor, {
      action: 'Created content category',
      targetType: 'category',
      targetId: id,
      targetTitle: input.name.trim(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCategoryDoc(
  actor: UserProfile,
  category: ContentCategoryDoc,
  patch: Partial<{
    name: string;
    description: string;
    colorHex: string;
    active: boolean;
  }>
): Promise<void> {
  const path = `categories/${category.id}`;
  try {
    await updateDoc(doc(db, 'categories', category.id), {
      name: (patch.name ?? category.name).trim().slice(0, 80),
      description: (patch.description ?? category.description)
        .trim()
        .slice(0, 240),
      colorHex:
        patch.colorHex && /^#[0-9a-fA-F]{6}$/.test(patch.colorHex)
          ? patch.colorHex
          : category.colorHex,
      active: patch.active ?? category.active,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(actor, {
      action: 'Updated content category',
      targetType: 'category',
      targetId: category.id,
      targetTitle: (patch.name ?? category.name).trim(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategoryDoc(
  actor: UserProfile,
  category: ContentCategoryDoc
): Promise<void> {
  const path = `categories/${category.id}`;
  try {
    await deleteDoc(doc(db, 'categories', category.id));
    await recordActivityLog(actor, {
      action: 'Deleted content category',
      targetType: 'category',
      targetId: category.id,
      targetTitle: category.name,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Workspace Settings ---

export async function saveWorkspaceSettings(
  actor: UserProfile,
  next: Omit<WorkspaceGeneralSettings, 'updatedByUid' | 'updatedAt'>
): Promise<void> {
  const path = 'workspace_settings/general';
  try {
    await setDoc(doc(db, 'workspace_settings', 'general'), {
      academicTerm: next.academicTerm.trim().slice(0, 120) || 'Academic Year',
      pageName:
        next.pageName.trim().slice(0, 140) ||
        'College of Arts and Sciences - City College of Cagayan de Oro',
      defaultCalendarView: next.defaultCalendarView,
      defaultTaskView: next.defaultTaskView,
      defaultTaskPriority: next.defaultTaskPriority,
      manualPublishReminder: next.manualPublishReminder,
      sharedDriveFolderId: next.sharedDriveFolderId.trim().slice(0, 256),
      sharedDriveFolderName: next.sharedDriveFolderName.trim().slice(0, 160),
      linkedSpreadsheetId: next.linkedSpreadsheetId.trim().slice(0, 256),
      linkedSpreadsheetTitle: next.linkedSpreadsheetTitle.trim().slice(0, 180),
      lastSheetSyncAt: (next.lastSheetSyncAt || '').slice(0, 64),
      updatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(actor, {
      action: 'Updated workspace settings',
      targetType: 'settings',
      targetId: 'general',
      targetTitle: 'CAS Content Hub Configuration',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Calendar Activities Management ---

export async function createHeadCalendarActivity(
  actor: UserProfile,
  input: {
    title: string;
    activityKind: HeadCalendarActivityKind;
    date: string;
    deadlineDate?: string;
    actualPublishDate?: string;
    startTime: string;
    endTime: string;
    category: string;
    locationOrLink: string;
    notes: string;
    assigneeNames: string;
    assigneeUids?: string[];
    linkedContentId?: string;
    approvalStatus?: 'Scheduled' | 'Pending Review' | 'Approved';
  }
): Promise<HeadCalendarActivityDoc> {
  const id = genId('cal');
  const path = `calendar_activities/${id}`;
  const payload: Record<string, unknown> = {
    id,
    title: input.title.trim().slice(0, 180),
    activityKind: input.activityKind,
    date: input.date || todayISODate(),
    deadlineDate: (input.deadlineDate || '').slice(0, 10),
    actualPublishDate: (input.actualPublishDate || '').slice(0, 10),
    startTime: input.startTime || '09:00',
    endTime: input.endTime || '10:00',
    category: input.category.trim().slice(0, 80),
    locationOrLink: input.locationOrLink.trim().slice(0, 240),
    notes: input.notes.trim().slice(0, 1500),
    createdByUid: actor.uid,
    createdByName: actor.fullName.slice(0, 120),
    assigneeNames: input.assigneeNames.trim().slice(0, 240),
    assigneeUids: (input.assigneeUids || []).slice(0, 25),
    linkedContentId: (input.linkedContentId || '').slice(0, 128),
    approvalStatus: input.approvalStatus || 'Approved',
    completed: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'calendar_activities', id), payload);
    await recordActivityLog(actor, {
      action: 'Scheduled calendar activity',
      targetType: 'calendar',
      targetId: id,
      targetTitle: payload.title as string,
      details: `${input.activityKind} on ${payload.date}`,
    });
    return payload as unknown as HeadCalendarActivityDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHeadCalendarActivity(
  actor: UserProfile,
  activityId: string,
  patch: Partial<{
    title: string;
    activityKind: HeadCalendarActivityKind;
    date: string;
    deadlineDate: string;
    actualPublishDate: string;
    startTime: string;
    endTime: string;
    category: string;
    locationOrLink: string;
    notes: string;
    assigneeNames: string;
    assigneeUids: string[];
    linkedContentId: string;
    approvalStatus: 'Scheduled' | 'Pending Review' | 'Approved';
    completed: boolean;
  }>
): Promise<void> {
  const path = `calendar_activities/${activityId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined)
    cleanPatch.title = patch.title.trim().slice(0, 180);
  if (patch.activityKind !== undefined)
    cleanPatch.activityKind = patch.activityKind;
  if (patch.date !== undefined) cleanPatch.date = patch.date.slice(0, 10);
  if (patch.deadlineDate !== undefined)
    cleanPatch.deadlineDate = patch.deadlineDate.slice(0, 10);
  if (patch.actualPublishDate !== undefined)
    cleanPatch.actualPublishDate = patch.actualPublishDate.slice(0, 10);
  if (patch.startTime !== undefined) cleanPatch.startTime = patch.startTime;
  if (patch.endTime !== undefined) cleanPatch.endTime = patch.endTime;
  if (patch.category !== undefined)
    cleanPatch.category = patch.category.trim().slice(0, 80);
  if (patch.locationOrLink !== undefined)
    cleanPatch.locationOrLink = patch.locationOrLink.trim().slice(0, 240);
  if (patch.notes !== undefined)
    cleanPatch.notes = patch.notes.trim().slice(0, 1500);
  if (patch.assigneeNames !== undefined)
    cleanPatch.assigneeNames = patch.assigneeNames.trim().slice(0, 240);
  if (patch.assigneeUids !== undefined)
    cleanPatch.assigneeUids = patch.assigneeUids.slice(0, 25);
  if (patch.linkedContentId !== undefined)
    cleanPatch.linkedContentId = patch.linkedContentId.slice(0, 128);
  if (patch.approvalStatus !== undefined)
    cleanPatch.approvalStatus = patch.approvalStatus;
  if (patch.completed !== undefined) cleanPatch.completed = patch.completed;

  try {
    await updateDoc(doc(db, 'calendar_activities', activityId), cleanPatch);
    await recordActivityLog(actor, {
      action: 'Updated calendar activity',
      targetType: 'calendar',
      targetId: activityId,
      targetTitle: patch.title || activityId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHeadCalendarActivity(
  actor: UserProfile,
  activity: HeadCalendarActivityDoc
): Promise<void> {
  const path = `calendar_activities/${activity.id}`;
  try {
    await deleteDoc(doc(db, 'calendar_activities', activity.id));
    await recordActivityLog(actor, {
      action: 'Deleted calendar activity',
      targetType: 'calendar',
      targetId: activity.id,
      targetTitle: activity.title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Task Management ---

export async function createHeadTask(
  actor: UserProfile,
  input: {
    title: string;
    description: string;
    startDate?: string;
    deadline: string;
    priority: TaskPriorityLevel;
    assigneeUids: string[];
    assigneeNames: string[];
    status?: MemberTaskStatus | 'To Do';
    linkedContentId?: string;
  }
): Promise<HeadTaskDoc> {
  const id = genId('tsk');
  const path = `tasks/${id}`;
  const uids =
    input.assigneeUids.length > 0 ? input.assigneeUids.slice(0, 25) : [actor.uid];
  const names =
    input.assigneeNames.length > 0
      ? input.assigneeNames.slice(0, 25)
      : [actor.fullName];

  const payload = {
    id,
    title: input.title.trim().slice(0, 180),
    description: input.description.trim().slice(0, 2000),
    startDate: (input.startDate || todayISODate()).slice(0, 10),
    deadline: input.deadline || todayISODate(),
    priority: input.priority,
    assignedByUid: actor.uid,
    assignedByName: actor.fullName.slice(0, 120),
    assigneeUid: uids[0],
    assigneeUids: uids,
    assigneeNames: names,
    status: (input.status || 'Assigned') as MemberTaskStatus,
    linkedContentId: (input.linkedContentId || '').slice(0, 128),
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'tasks', id), payload);
    for (const uid of uids) {
      if (uid !== actor.uid) {
        await createMemberNotification(actor, {
          recipientUid: uid,
          title: `New task assigned: ${payload.title}`,
          message: `Deadline ${payload.deadline} · Priority: ${payload.priority}`,
          type: 'task_assigned',
          targetId: id,
        });
      }
    }
    await recordActivityLog(actor, {
      action: 'Created task',
      targetType: 'task',
      targetId: id,
      targetTitle: payload.title,
      details: `Assigned to ${names.join(', ')} · Due ${payload.deadline}`,
    });
    return payload as HeadTaskDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHeadTask(
  actor: UserProfile,
  taskId: string,
  patch: Partial<{
    title: string;
    description: string;
    startDate: string;
    deadline: string;
    priority: TaskPriorityLevel;
    assigneeUids: string[];
    assigneeNames: string[];
    status: MemberTaskStatus | 'To Do';
    linkedContentId: string;
    archived: boolean;
  }>,
  actionLabel = 'Updated task'
): Promise<void> {
  const path = `tasks/${taskId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined)
    cleanPatch.title = patch.title.trim().slice(0, 180);
  if (patch.description !== undefined)
    cleanPatch.description = patch.description.trim().slice(0, 2000);
  if (patch.startDate !== undefined)
    cleanPatch.startDate = patch.startDate.slice(0, 10);
  if (patch.deadline !== undefined)
    cleanPatch.deadline = patch.deadline.slice(0, 10);
  if (patch.priority !== undefined) cleanPatch.priority = patch.priority;
  if (patch.assigneeUids !== undefined && patch.assigneeUids.length > 0) {
    cleanPatch.assigneeUid = patch.assigneeUids[0];
    cleanPatch.assigneeUids = patch.assigneeUids.slice(0, 25);
  }
  if (patch.assigneeNames !== undefined)
    cleanPatch.assigneeNames = patch.assigneeNames.slice(0, 25);
  if (patch.status !== undefined) cleanPatch.status = patch.status;
  if (patch.linkedContentId !== undefined)
    cleanPatch.linkedContentId = patch.linkedContentId.slice(0, 128);
  if (patch.archived !== undefined) cleanPatch.archived = patch.archived;

  try {
    await updateDoc(doc(db, 'tasks', taskId), cleanPatch);
    await recordActivityLog(actor, {
      action: actionLabel,
      targetType: 'task',
      targetId: taskId,
      targetTitle: patch.title || taskId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHeadTask(
  actor: UserProfile,
  task: HeadTaskDoc
): Promise<void> {
  const path = `tasks/${task.id}`;
  try {
    await deleteDoc(doc(db, 'tasks', task.id));
    await recordActivityLog(actor, {
      action: 'Deleted task',
      targetType: 'task',
      targetId: task.id,
      targetTitle: task.title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Content Ideas Management ---

export async function updateHeadIdea(
  actor: UserProfile,
  ideaId: string,
  patch: Partial<{
    title: string;
    description: string;
    suggestedCategory: string;
    referenceLink: string;
    status: IdeaStatus;
    discussionNotes: IdeaDiscussionNote[];
  }>,
  actionLabel = 'Updated content idea'
): Promise<void> {
  const path = `ideas/${ideaId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined)
    cleanPatch.title = patch.title.trim().slice(0, 160);
  if (patch.description !== undefined)
    cleanPatch.description = patch.description.trim().slice(0, 2000);
  if (patch.suggestedCategory !== undefined)
    cleanPatch.suggestedCategory = patch.suggestedCategory.trim().slice(0, 80);
  if (patch.referenceLink !== undefined)
    cleanPatch.referenceLink = patch.referenceLink.trim().slice(0, 2048);
  if (patch.status !== undefined) cleanPatch.status = patch.status;
  if (patch.discussionNotes !== undefined)
    cleanPatch.discussionNotes = patch.discussionNotes.slice(0, 40);

  try {
    await updateDoc(doc(db, 'ideas', ideaId), cleanPatch);
    await recordActivityLog(actor, {
      action: actionLabel,
      targetType: 'idea',
      targetId: ideaId,
      targetTitle: patch.title || ideaId,
      details: patch.status ? `Status: ${patch.status}` : '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function convertIdeaAsTeamHead(
  actor: UserProfile,
  idea: HeadIdeaDoc,
  options: {
    targetDate?: string;
    driveFolderId?: string;
    assignedMemberUids?: string[];
    assignedMemberNames?: string[];
  } = {}
): Promise<string> {
  const contentId = genId('cnt');
  const batch = writeBatch(db);
  const assignedUids =
    options.assignedMemberUids && options.assignedMemberUids.length > 0
      ? options.assignedMemberUids.slice(0, 25)
      : [idea.authorUid];
  const assignedNames =
    options.assignedMemberNames && options.assignedMemberNames.length > 0
      ? options.assignedMemberNames.slice(0, 25)
      : [idea.authorName];

  batch.set(doc(db, 'contents', contentId), {
    id: contentId,
    title: idea.title.slice(0, 180),
    category: idea.suggestedCategory.slice(0, 80),
    brief: `${idea.description}\n\nOrigin idea submitted by ${idea.authorName} on ${idea.dateSubmitted}.`.slice(
      0,
      1000
    ),
    targetDate: options.targetDate || '',
    status: 'Draft' as const,
    ownerUid: idea.authorUid,
    ownerName: idea.authorName.slice(0, 120),
    assignedMemberUids: assignedUids,
    assignedMemberNames: assignedNames,
    sourceIdeaId: idea.id,
    googleDocId: '',
    googleDocUrl: '',
    googleDocTitle: '',
    driveFolderId: (options.driveFolderId || '').slice(0, 256),
    driveFolderUrl: '',
    driveAssets: [],
    archived: false,
    reviewHistory: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'ideas', idea.id), {
    status: 'Converted to Content',
    convertedContentId: contentId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await recordActivityLog(actor, {
      action: 'Converted idea to content',
      targetType: 'idea',
      targetId: idea.id,
      targetTitle: idea.title,
      details: `Preserved original author ${idea.authorName}`,
    });
    return contentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ideas/${idea.id}`);
  }
}

export async function deleteIdeaDoc(
  actor: UserProfile,
  idea: HeadIdeaDoc
): Promise<void> {
  const path = `ideas/${idea.id}`;
  try {
    await deleteDoc(doc(db, 'ideas', idea.id));
    await recordActivityLog(actor, {
      action: 'Permanently deleted idea',
      targetType: 'idea',
      targetId: idea.id,
      targetTitle: idea.title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Content Management, Review & Approval, Archive, Metrics ---

export async function createHeadContentEntry(
  actor: UserProfile,
  input: {
    title: string;
    category: string;
    brief: string;
    targetDate: string;
    status?: ContentEntryStatus;
    ownerUid?: string;
    ownerName?: string;
    assignedMemberUids?: string[];
    assignedMemberNames?: string[];
    googleDocId?: string;
    googleDocUrl?: string;
    googleDocTitle?: string;
    driveFolderId?: string;
    driveFolderUrl?: string;
    driveAssets?: DriveAssetReference[];
    sourceIdeaId?: string;
  }
): Promise<HeadContentEntryDoc> {
  const id = genId('cnt');
  const path = `contents/${id}`;
  const payload = {
    id,
    title: input.title.trim().slice(0, 180),
    category: input.category.trim().slice(0, 80),
    brief: input.brief.trim().slice(0, 1000),
    targetDate: input.targetDate.trim().slice(0, 10),
    status: (input.status || 'Draft') as ContentEntryStatus,
    ownerUid: input.ownerUid || actor.uid,
    ownerName: (input.ownerName || actor.fullName).slice(0, 120),
    assignedMemberUids: (input.assignedMemberUids || [actor.uid]).slice(0, 25),
    assignedMemberNames: (input.assignedMemberNames || [actor.fullName]).slice(
      0,
      25
    ),
    sourceIdeaId: (input.sourceIdeaId || '').slice(0, 128),
    googleDocId: (input.googleDocId || '').slice(0, 256),
    googleDocUrl: (input.googleDocUrl || '').slice(0, 2048),
    googleDocTitle: (input.googleDocTitle || '').slice(0, 200),
    driveFolderId: (input.driveFolderId || '').slice(0, 256),
    driveFolderUrl: (input.driveFolderUrl || '').slice(0, 2048),
    driveAssets: (input.driveAssets || []).slice(0, 20),
    archived: false,
    reviewHistory: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'contents', id), payload);
    await recordActivityLog(actor, {
      action: 'Created content entry',
      targetType: 'content',
      targetId: id,
      targetTitle: payload.title,
      details: `Category: ${payload.category}`,
    });
    return payload as HeadContentEntryDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHeadContentEntry(
  actor: UserProfile,
  contentId: string,
  patch: Partial<{
    title: string;
    category: string;
    brief: string;
    targetDate: string;
    status: ContentEntryStatus;
    assignedMemberUids: string[];
    assignedMemberNames: string[];
    googleDocId: string;
    googleDocUrl: string;
    googleDocTitle: string;
    driveFolderId: string;
    driveFolderUrl: string;
    driveAssets: DriveAssetReference[];
    archived: boolean;
    archivedAt: string;
    archivedByUid: string;
    actualPublishDate: string;
    publishedUrl: string;
    metrics: ContentMetricsData;
  }>,
  actionLabel = 'Updated content entry'
): Promise<void> {
  const path = `contents/${contentId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined)
    cleanPatch.title = patch.title.trim().slice(0, 180);
  if (patch.category !== undefined)
    cleanPatch.category = patch.category.trim().slice(0, 80);
  if (patch.brief !== undefined)
    cleanPatch.brief = patch.brief.trim().slice(0, 1000);
  if (patch.targetDate !== undefined)
    cleanPatch.targetDate = patch.targetDate.trim().slice(0, 10);
  if (patch.status !== undefined) cleanPatch.status = patch.status;
  if (patch.assignedMemberUids !== undefined)
    cleanPatch.assignedMemberUids = patch.assignedMemberUids.slice(0, 25);
  if (patch.assignedMemberNames !== undefined)
    cleanPatch.assignedMemberNames = patch.assignedMemberNames.slice(0, 25);
  if (patch.googleDocId !== undefined)
    cleanPatch.googleDocId = patch.googleDocId.slice(0, 256);
  if (patch.googleDocUrl !== undefined)
    cleanPatch.googleDocUrl = patch.googleDocUrl.slice(0, 2048);
  if (patch.googleDocTitle !== undefined)
    cleanPatch.googleDocTitle = patch.googleDocTitle.slice(0, 200);
  if (patch.driveFolderId !== undefined)
    cleanPatch.driveFolderId = patch.driveFolderId.slice(0, 256);
  if (patch.driveFolderUrl !== undefined)
    cleanPatch.driveFolderUrl = patch.driveFolderUrl.slice(0, 2048);
  if (patch.driveAssets !== undefined)
    cleanPatch.driveAssets = patch.driveAssets.slice(0, 20);
  if (patch.archived !== undefined) cleanPatch.archived = patch.archived;
  if (patch.archivedAt !== undefined)
    cleanPatch.archivedAt = patch.archivedAt.slice(0, 40);
  if (patch.archivedByUid !== undefined)
    cleanPatch.archivedByUid = patch.archivedByUid.slice(0, 128);
  if (patch.actualPublishDate !== undefined)
    cleanPatch.actualPublishDate = patch.actualPublishDate.trim().slice(0, 10);
  if (patch.publishedUrl !== undefined)
    cleanPatch.publishedUrl = patch.publishedUrl.trim().slice(0, 2048);
  if (patch.metrics !== undefined) {
    cleanPatch.metrics = {
      reach: Math.max(0, Number(patch.metrics.reach) || 0),
      reactions: Math.max(0, Number(patch.metrics.reactions) || 0),
      comments: Math.max(0, Number(patch.metrics.comments) || 0),
      shares: Math.max(0, Number(patch.metrics.shares) || 0),
      clicks: Math.max(0, Number(patch.metrics.clicks) || 0),
    };
  }

  try {
    await updateDoc(doc(db, 'contents', contentId), cleanPatch);
    await recordActivityLog(actor, {
      action: actionLabel,
      targetType: 'content',
      targetId: contentId,
      targetTitle: patch.title || contentId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitHeadContentReview(
  actor: UserProfile,
  content: HeadContentEntryDoc,
  decision: 'Approved' | 'Revision Requested' | 'Returned to Creator',
  feedback: string
): Promise<void> {
  const path = `contents/${content.id}`;
  const nextStatus: ContentEntryStatus =
    decision === 'Approved' ? 'Approved' : 'Draft';

  const entry: ContentReviewHistoryItem = {
    id: genId('rev'),
    reviewerUid: actor.uid,
    reviewerName: actor.fullName.slice(0, 120),
    reviewerRole: actor.role === 'owner' ? 'owner' : 'team_head',
    decision,
    feedback: feedback.trim().slice(0, 1500),
    timestamp: new Date().toISOString(),
  };

  const nextHistory = [...(content.reviewHistory || []), entry].slice(-40);

  try {
    await updateDoc(doc(db, 'contents', content.id), {
      status: nextStatus,
      reviewHistory: nextHistory,
      revisionNotes: feedback.trim().slice(0, 1500),
      updatedAt: serverTimestamp(),
    });

    if (content.ownerUid && content.ownerUid !== actor.uid) {
      await createMemberNotification(actor, {
        recipientUid: content.ownerUid,
        title:
          decision === 'Approved'
            ? `Content approved: ${content.title}`
            : `${decision}: ${content.title}`,
        message:
          feedback.trim() ||
          (decision === 'Approved'
            ? 'Your content has been approved and is ready for manual publication.'
            : 'Please review the Team Head feedback and update your content.'),
        type: decision === 'Approved' ? 'review_approved' : 'review_revision',
        targetId: content.id,
      });
    }

    await recordActivityLog(actor, {
      action: `Content review: ${decision}`,
      targetType: 'content',
      targetId: content.id,
      targetTitle: content.title,
      details: feedback.trim().slice(0, 300),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveOrRestoreContent(
  actor: UserProfile,
  content: HeadContentEntryDoc,
  archived: boolean
): Promise<void> {
  await updateHeadContentEntry(
    actor,
    content.id,
    {
      archived,
      archivedAt: archived ? new Date().toISOString() : '',
      archivedByUid: archived ? actor.uid : '',
    },
    archived ? 'Archived content' : 'Restored content from archive'
  );
}

export async function deleteArchivedContentMetadata(
  actor: UserProfile,
  content: HeadContentEntryDoc
): Promise<void> {
  const path = `contents/${content.id}`;
  try {
    await deleteDoc(doc(db, 'contents', content.id));
    await recordActivityLog(actor, {
      action: 'Permanently deleted content metadata',
      targetType: 'content',
      targetId: content.id,
      targetTitle: content.title,
      details: 'External linked files were preserved.',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadInitialWorkspaceSettings(): Promise<WorkspaceGeneralSettings | null> {
  const snap = await getDoc(doc(db, 'workspace_settings', 'general'));
  return snap.exists() ? (snap.data() as WorkspaceGeneralSettings) : null;
}

// --- Analytics CSV Export Helper (Computed Strictly From Firestore Records) ---

export function buildAnalyticsCsvReport(params: {
  contents: HeadContentEntryDoc[];
  tasks: HeadTaskDoc[];
  users: ManagedUserProfile[];
}): string {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    if (/[,"\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines: string[] = [];
  lines.push('CAS CONTENT HUB - ANALYTICS REPORT');
  lines.push(`Generated At,${escape(new Date().toISOString())}`);
  lines.push('');
  lines.push(
    'CONTENT RECORDS,Title,Category,Creator,Status,Target Date,Actual Publish Date,Reach,Reactions,Comments,Shares,Clicks,Google Doc URL,Facebook Post URL'
  );
  params.contents.forEach((c) => {
    lines.push(
      [
        'Content',
        c.title,
        c.category,
        c.ownerName,
        c.status,
        c.targetDate || '',
        c.actualPublishDate || '',
        c.metrics?.reach ?? 0,
        c.metrics?.reactions ?? 0,
        c.metrics?.comments ?? 0,
        c.metrics?.shares ?? 0,
        c.metrics?.clicks ?? 0,
        c.googleDocUrl || '',
        c.publishedUrl || '',
      ]
        .map(escape)
        .join(',')
    );
  });

  lines.push('');
  lines.push('TASKS,Title,Assignees,Priority,Start Date,Deadline,Status');
  params.tasks.forEach((t) => {
    lines.push(
      [
        'Task',
        t.title,
        (t.assigneeNames || [t.assigneeUid]).join('; '),
        t.priority,
        t.startDate || '',
        t.deadline,
        t.status,
      ]
        .map(escape)
        .join(',')
    );
  });

  lines.push('');
  lines.push('TEAM DIRECTORY,Name,Program,Section,School ID,Role,Status');
  params.users.forEach((u) => {
    lines.push(
      [
        'Member',
        u.fullName,
        u.program,
        u.section,
        u.schoolId,
        u.role,
        u.accountStatus || 'Active',
      ]
        .map(escape)
        .join(',')
    );
  });

  return lines.join('\n');
}

export function buildContentPlansCsv(params: {
  contents: HeadContentEntryDoc[];
  activities: HeadCalendarActivityDoc[];
}): { csv: string; rowCount: number } {
  const escape = (v: string | number | boolean | undefined) => {
    const s = String(v ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const activeContents = params.contents.filter((c) => !c.archived);
  const activeSchedules = params.activities.filter((a) => !a.completed);

  const header = [
    'Plan Type',
    'ID',
    'Title',
    'Category',
    'Status / Kind',
    'Target / Scheduled Date',
    'Time / Deadline',
    'Owner / Assigned Members',
    'Brief / Notes',
    'Google Doc / Location Link',
    'Drive Assets',
    'Published URL',
  ];

  const rows: Array<Array<string | number>> = [];

  activeContents.forEach((c) => {
    const assignees =
      c.assignedMemberNames && c.assignedMemberNames.length > 0
        ? c.assignedMemberNames.join('; ')
        : c.ownerName;
    const driveLinks = [
      c.driveFolderUrl || '',
      ...(c.driveAssets || []).map((a) => a.url || a.name),
    ]
      .filter(Boolean)
      .join('; ');

    rows.push([
      'Content Entry',
      c.id,
      c.title,
      c.category,
      c.status,
      c.targetDate || '',
      c.actualPublishDate ? `Published ${c.actualPublishDate}` : '',
      assignees,
      c.brief || '',
      c.googleDocUrl || '',
      driveLinks,
      c.publishedUrl || '',
    ]);
  });

  activeSchedules.forEach((a) => {
    const timeAndDeadline = [
      a.startTime && a.endTime ? `${a.startTime} - ${a.endTime}` : '',
      a.deadlineDate ? `Deadline: ${a.deadlineDate}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    rows.push([
      'Calendar Schedule',
      a.id,
      a.title,
      a.category,
      `${a.activityKind} (${a.approvalStatus})`,
      a.date || '',
      timeAndDeadline,
      a.assigneeNames || a.createdByName || '',
      a.notes || '',
      a.locationOrLink || '',
      '',
      '',
    ]);
  });

  rows.sort((a, b) => String(a[5]).localeCompare(String(b[5])));

  const csvLines = [
    header.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ];

  return {
    csv: csvLines.join('\n'),
    rowCount: rows.length,
  };
}

