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
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CasProgram,
  composeFullName,
  db,
  formatFirestoreErrorMessage,
  handleFirestoreError,
  OperationType,
  uploadProfilePicture,
  UserProfile,
} from './firebaseClient';

export interface DriveAssetReference {
  fileId: string;
  name: string;
  url: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  thumbnailLink?: string;
  uploadedAt: string;
}

export const CAS_CONTENT_CATEGORIES = [
  'Academic Announcements',
  'Research & Innovation',
  'Campus Events',
  'Student & Faculty Spotlights',
  'Student Organizations',
] as const;

export type IdeaStatus =
  | 'New Idea'
  | 'For Discussion'
  | 'Shortlisted'
  | 'Approved for Planning'
  | 'Converted to Content'
  | 'Archived';

export type ContentEntryStatus = 'Draft' | 'For Review' | 'Approved' | 'Published';

export type MemberTaskStatus = 'Assigned' | 'In Progress' | 'For Review' | 'Completed';

export type TaskPriorityLevel = 'Standard' | 'High' | 'Urgent';

export type CalendarActivityKind =
  | 'Activity Deadline'
  | 'Publication Schedule'
  | 'Team Meeting'
  | 'Event Coverage'
  | 'Internal Activity'
  | 'Production Session';

export interface ContentIdeaDoc {
  id: string;
  title: string;
  description: string;
  suggestedCategory: string;
  referenceLink: string;
  dateSubmitted: string;
  status: IdeaStatus;
  authorUid: string;
  authorName: string;
  convertedContentId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContentEntryDoc {
  id: string;
  title: string;
  category: string;
  brief: string;
  targetDate: string;
  status: ContentEntryStatus;
  ownerUid: string;
  ownerName: string;
  sourceIdeaId: string;
  googleDocId: string;
  googleDocUrl: string;
  googleDocTitle: string;
  driveFolderId: string;
  driveFolderUrl?: string;
  driveAssets: DriveAssetReference[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function validateGoogleDriveFolderUrl(raw: string): {
  valid: boolean;
  url: string;
  folderId: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, url: '', folderId: '' };
  }
  if (!trimmed.startsWith('https://drive.google.com/')) {
    return {
      valid: false,
      url: '',
      folderId: '',
      error:
        'Google Drive folder link must start with https://drive.google.com/ or be left blank.',
    };
  }
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  return {
    valid: true,
    url: trimmed.slice(0, 2048),
    folderId: match?.[1] ? match[1].slice(0, 256) : '',
  };
}

export interface MemberTaskDoc {
  id: string;
  title: string;
  description: string;
  deadline: string;
  priority: TaskPriorityLevel;
  assignedByUid: string;
  assignedByName: string;
  assigneeUid: string;
  status: MemberTaskStatus;
  linkedContentId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarActivityDoc {
  id: string;
  title: string;
  activityKind: CalendarActivityKind;
  date: string;
  startTime: string;
  endTime: string;
  category: string;
  locationOrLink: string;
  notes: string;
  createdByUid: string;
  createdByName: string;
  assigneeNames: string;
  approvalStatus: 'Scheduled' | 'Pending Review' | 'Approved';
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberDrivePreference {
  uid: string;
  designatedFolderId: string;
  designatedFolderName: string;
  updatedAt?: unknown;
}

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function todayISODate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// --- Drive Folder Preference ---

export async function loadMemberDrivePreference(
  uid: string
): Promise<MemberDrivePreference | null> {
  const path = `users/${uid}/preferences/drive`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'preferences', 'drive'));
    if (!snap.exists()) return null;
    return snap.data() as MemberDrivePreference;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveMemberDrivePreference(
  uid: string,
  designatedFolderId: string,
  designatedFolderName: string
): Promise<MemberDrivePreference> {
  const path = `users/${uid}/preferences/drive`;
  const payload = {
    uid,
    designatedFolderId: designatedFolderId.trim(),
    designatedFolderName: designatedFolderName.trim().slice(0, 160),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'preferences', 'drive'), payload);
    return {
      uid,
      designatedFolderId: payload.designatedFolderId,
      designatedFolderName: payload.designatedFolderName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Profile Settings Update (Role and Email Immutable) ---

export async function updateMemberProfileSettings(
  currentProfile: UserProfile,
  input: {
    firstName: string;
    lastName: string;
    nickname: string;
    program: CasProgram;
    section: string;
    schoolId: string;
    profilePictureFile?: File | null;
  }
): Promise<UserProfile> {
  const path = `users/${currentProfile.uid}`;
  const firstName = input.firstName.trim().slice(0, 60);
  const lastName = input.lastName.trim().slice(0, 60);
  const nickname = input.nickname.trim().slice(0, 40);
  const fullName = composeFullName(firstName, lastName);

  if (firstName.length < 1 || firstName.length > 60) {
    throw new Error('First Name must be between 1 and 60 characters.');
  }
  if (lastName.length < 1 || lastName.length > 60) {
    throw new Error('Last Name must be between 1 and 60 characters.');
  }
  if (nickname.length < 1 || nickname.length > 40) {
    throw new Error('Nickname must be between 1 and 40 characters.');
  }
  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('First Name and Last Name combined must be at least 2 characters.');
  }

  let profilePictureUrl = currentProfile.profilePicture || '';

  if (input.profilePictureFile) {
    profilePictureUrl = await uploadProfilePicture(
      currentProfile.uid,
      input.profilePictureFile
    );
  }

  try {
    await updateDoc(doc(db, 'users', currentProfile.uid), {
      uid: currentProfile.uid,
      firstName,
      lastName,
      nickname,
      fullName,
      program: input.program,
      section: input.section.trim().slice(0, 40),
      schoolId: input.schoolId.trim().slice(0, 40),
      profilePicture: profilePictureUrl,
      updatedAt: serverTimestamp(),
    });

    const refreshed = await getDoc(doc(db, 'users', currentProfile.uid));
    return { ...(refreshed.data() as UserProfile), uid: refreshed.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Content Ideas ---

export function subscribeSharedIdeas(
  onData: (ideas: ContentIdeaDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = 'ideas';
  const q = query(collection(db, path));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as ContentIdeaDoc);
      items.sort((a, b) => b.dateSubmitted.localeCompare(a.dateSubmitted));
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

export async function createContentIdea(
  author: UserProfile,
  input: {
    title: string;
    description: string;
    suggestedCategory: string;
    referenceLink: string;
    dateSubmitted: string;
  }
): Promise<ContentIdeaDoc> {
  const id = generateDocId('idea');
  const path = `ideas/${id}`;
  const payload = {
    id,
    title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 2000),
    suggestedCategory: input.suggestedCategory.trim().slice(0, 80),
    referenceLink: input.referenceLink.trim().slice(0, 2048),
    dateSubmitted: input.dateSubmitted || todayISODate(),
    status: 'New Idea' as const,
    authorUid: author.uid,
    authorName: author.fullName.slice(0, 120),
    convertedContentId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'ideas', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOwnIdea(
  ideaId: string,
  patch: {
    title: string;
    description: string;
    suggestedCategory: string;
    referenceLink: string;
  }
): Promise<void> {
  const path = `ideas/${ideaId}`;
  try {
    await updateDoc(doc(db, 'ideas', ideaId), {
      title: patch.title.trim().slice(0, 160),
      description: patch.description.trim().slice(0, 2000),
      suggestedCategory: patch.suggestedCategory.trim().slice(0, 80),
      referenceLink: patch.referenceLink.trim().slice(0, 2048),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function convertApprovedIdeaToContent(
  idea: ContentIdeaDoc,
  actor: UserProfile,
  options: {
    targetDate?: string;
    driveFolderId?: string;
  } = {}
): Promise<string> {
  if (idea.status !== 'Approved for Planning') {
    throw new Error(
      'Only ideas marked as "Approved for Planning" can be converted into content.'
    );
  }

  const contentId = generateDocId('cnt');
  const batch = writeBatch(db);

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
    ownerUid: actor.uid,
    ownerName: actor.fullName.slice(0, 120),
    sourceIdeaId: idea.id,
    googleDocId: '',
    googleDocUrl: '',
    googleDocTitle: '',
    driveFolderId: (options.driveFolderId || '').slice(0, 256),
    driveFolderUrl: '',
    driveAssets: [],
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
    return contentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ideas/${idea.id}`);
  }
}

// --- My Content Entries ---

export function subscribeMyContents(
  uid: string,
  onData: (contents: ContentEntryDoc[]) => void,
  onError: (err: unknown) => void
) {
  const ownedMap = new Map<string, ContentEntryDoc>();
  const assignedMap = new Map<string, ContentEntryDoc>();

  const emitMerged = () => {
    const merged = new Map<string, ContentEntryDoc>(ownedMap);
    assignedMap.forEach((docItem, id) => merged.set(id, docItem));
    const items = Array.from(merged.values());
    items.sort((a, b) => (b.id > a.id ? 1 : -1));
    onData(items);
  };

  const ownedQuery = query(
    collection(db, 'contents'),
    where('ownerUid', '==', uid)
  );
  const assignedQuery = query(
    collection(db, 'contents'),
    where('assignedMemberUids', 'array-contains', uid)
  );

  const unsubOwned = onSnapshot(
    ownedQuery,
    (snapshot) => {
      ownedMap.clear();
      snapshot.docs.forEach((d) =>
        ownedMap.set(d.id, d.data() as ContentEntryDoc)
      );
      emitMerged();
    },
    (error) => {
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'contents (ownerUid)',
          })
        )
      );
    }
  );

  const unsubAssigned = onSnapshot(
    assignedQuery,
    (snapshot) => {
      assignedMap.clear();
      snapshot.docs.forEach((d) =>
        assignedMap.set(d.id, d.data() as ContentEntryDoc)
      );
      emitMerged();
    },
    (error) => {
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'contents (assignedMemberUids)',
          })
        )
      );
    }
  );

  return () => {
    unsubOwned();
    unsubAssigned();
  };
}

export async function createContentEntry(
  owner: UserProfile,
  input: {
    title: string;
    category: string;
    brief: string;
    targetDate: string;
    googleDocId?: string;
    googleDocUrl?: string;
    googleDocTitle?: string;
    driveFolderId?: string;
    driveFolderUrl?: string;
    driveAssets?: DriveAssetReference[];
    sourceIdeaId?: string;
    status?: 'Draft' | 'For Review';
  }
): Promise<ContentEntryDoc> {
  const id = generateDocId('cnt');
  const path = `contents/${id}`;
  const payload = {
    id,
    title: input.title.trim().slice(0, 180),
    category: input.category.trim().slice(0, 80),
    brief: input.brief.trim().slice(0, 1000),
    targetDate: input.targetDate.trim().slice(0, 10),
    status: (input.status || 'Draft') as 'Draft' | 'For Review',
    ownerUid: owner.uid,
    ownerName: owner.fullName.slice(0, 120),
    sourceIdeaId: (input.sourceIdeaId || '').slice(0, 128),
    googleDocId: (input.googleDocId || '').slice(0, 256),
    googleDocUrl: (input.googleDocUrl || '').slice(0, 2048),
    googleDocTitle: (input.googleDocTitle || '').slice(0, 200),
    driveFolderId: (input.driveFolderId || '').slice(0, 256),
    driveFolderUrl: (input.driveFolderUrl || '').slice(0, 2048),
    driveAssets: (input.driveAssets || []).slice(0, 20),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'contents', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateContentEntry(
  contentId: string,
  patch: Partial<{
    title: string;
    category: string;
    brief: string;
    targetDate: string;
    status: 'Draft' | 'For Review';
    googleDocId: string;
    googleDocUrl: string;
    googleDocTitle: string;
    driveFolderId: string;
    driveFolderUrl: string;
    driveAssets: DriveAssetReference[];
  }>
): Promise<void> {
  const path = `contents/${contentId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) cleanPatch.title = patch.title.trim().slice(0, 180);
  if (patch.category !== undefined)
    cleanPatch.category = patch.category.trim().slice(0, 80);
  if (patch.brief !== undefined) cleanPatch.brief = patch.brief.trim().slice(0, 1000);
  if (patch.targetDate !== undefined)
    cleanPatch.targetDate = patch.targetDate.trim().slice(0, 10);
  if (patch.status !== undefined) cleanPatch.status = patch.status;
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

  try {
    await updateDoc(doc(db, 'contents', contentId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- My Tasks ---

export function subscribeMyTasks(
  uid: string,
  onData: (tasks: MemberTaskDoc[]) => void,
  onError: (err: unknown) => void
) {
  const primaryMap = new Map<string, MemberTaskDoc>();
  const multiMap = new Map<string, MemberTaskDoc>();

  const emitMerged = () => {
    const merged = new Map<string, MemberTaskDoc>(primaryMap);
    multiMap.forEach((docItem, id) => merged.set(id, docItem));
    const items = Array.from(merged.values());
    items.sort((a, b) => a.deadline.localeCompare(b.deadline));
    onData(items);
  };

  const primaryQuery = query(
    collection(db, 'tasks'),
    where('assigneeUid', '==', uid)
  );
  const multiQuery = query(
    collection(db, 'tasks'),
    where('assigneeUids', 'array-contains', uid)
  );

  const unsubPrimary = onSnapshot(
    primaryQuery,
    (snapshot) => {
      primaryMap.clear();
      snapshot.docs.forEach((d) =>
        primaryMap.set(d.id, d.data() as MemberTaskDoc)
      );
      emitMerged();
    },
    (error) => {
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'tasks (assigneeUid)',
          })
        )
      );
    }
  );

  const unsubMulti = onSnapshot(
    multiQuery,
    (snapshot) => {
      multiMap.clear();
      snapshot.docs.forEach((d) =>
        multiMap.set(d.id, d.data() as MemberTaskDoc)
      );
      emitMerged();
    },
    (error) => {
      onError(
        new Error(
          formatFirestoreErrorMessage(error, {
            operationType: OperationType.LIST,
            path: 'tasks (assigneeUids)',
          })
        )
      );
    }
  );

  return () => {
    unsubPrimary();
    unsubMulti();
  };
}

export async function createSelfTask(
  user: UserProfile,
  input: {
    title: string;
    description: string;
    deadline: string;
    priority: TaskPriorityLevel;
    linkedContentId?: string;
  }
): Promise<MemberTaskDoc> {
  const id = generateDocId('tsk');
  const path = `tasks/${id}`;
  const payload = {
    id,
    title: input.title.trim().slice(0, 180),
    description: input.description.trim().slice(0, 2000),
    deadline: input.deadline || todayISODate(),
    priority: input.priority,
    assignedByUid: user.uid,
    assignedByName: user.fullName.slice(0, 120),
    assigneeUid: user.uid,
    status: 'Assigned' as const,
    linkedContentId: (input.linkedContentId || '').slice(0, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'tasks', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMemberTaskStatus(
  taskId: string,
  status: MemberTaskStatus
): Promise<void> {
  const path = `tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Shared Calendar Activities ---

export function subscribeCalendarActivities(
  onData: (activities: CalendarActivityDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = 'calendar_activities';
  const q = query(collection(db, path));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as CalendarActivityDoc);
      items.sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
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

export async function createCalendarActivityDoc(
  actor: UserProfile,
  input: {
    title: string;
    activityKind: CalendarActivityKind;
    date: string;
    startTime: string;
    endTime: string;
    category: string;
    locationOrLink: string;
    notes: string;
    assigneeNames: string;
  }
): Promise<CalendarActivityDoc> {
  const id = generateDocId('cal');
  const path = `calendar_activities/${id}`;
  const approvalStatus =
    input.activityKind === 'Publication Schedule'
      ? ('Pending Review' as const)
      : ('Scheduled' as const);

  const payload = {
    id,
    title: input.title.trim().slice(0, 180),
    activityKind: input.activityKind,
    date: input.date || todayISODate(),
    startTime: input.startTime || '09:00',
    endTime: input.endTime || '10:00',
    category: input.category.trim().slice(0, 80),
    locationOrLink: input.locationOrLink.trim().slice(0, 240),
    notes: input.notes.trim().slice(0, 1500),
    createdByUid: actor.uid,
    createdByName: actor.fullName.slice(0, 120),
    assigneeNames: input.assigneeNames.trim().slice(0, 240),
    approvalStatus,
    completed: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'calendar_activities', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOwnCalendarActivity(
  activityId: string,
  patch: Partial<{
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    category: string;
    locationOrLink: string;
    notes: string;
    assigneeNames: string;
    completed: boolean;
  }>
): Promise<void> {
  const path = `calendar_activities/${activityId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) cleanPatch.title = patch.title.trim().slice(0, 180);
  if (patch.date !== undefined) cleanPatch.date = patch.date;
  if (patch.startTime !== undefined) cleanPatch.startTime = patch.startTime;
  if (patch.endTime !== undefined) cleanPatch.endTime = patch.endTime;
  if (patch.category !== undefined)
    cleanPatch.category = patch.category.trim().slice(0, 80);
  if (patch.locationOrLink !== undefined)
    cleanPatch.locationOrLink = patch.locationOrLink.trim().slice(0, 240);
  if (patch.notes !== undefined) cleanPatch.notes = patch.notes.trim().slice(0, 1500);
  if (patch.assigneeNames !== undefined)
    cleanPatch.assigneeNames = patch.assigneeNames.trim().slice(0, 240);
  if (patch.completed !== undefined) cleanPatch.completed = patch.completed;

  try {
    await updateDoc(doc(db, 'calendar_activities', activityId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOwnCalendarActivity(activityId: string): Promise<void> {
  const path = `calendar_activities/${activityId}`;
  try {
    await deleteDoc(doc(db, 'calendar_activities', activityId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
