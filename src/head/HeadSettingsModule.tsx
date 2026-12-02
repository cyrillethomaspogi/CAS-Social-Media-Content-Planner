import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import {
  CasProgram,
  fetchTeamHeadRegistrationStatus,
  setTeamHeadRegistrationOpen,
  UserProfile,
} from '../services/firebaseClient';
import {
  createCasSpreadsheet,
  extractSpreadsheetIdFromInput,
  getSpreadsheetMetadata,
  syncWorkspaceToSheets,
} from '../services/googleSheets';
import {
  extractDriveFolderId,
  getDriveFolderMetadata,
  WorkspaceApiError,
} from '../services/googleWorkspace';
import {
  MemberDrivePreference,
  saveMemberDrivePreference,
  TaskPriorityLevel,
  updateMemberProfileSettings,
} from '../services/memberFirestore';
import {
  ContentCategoryDoc,
  createCategoryDoc,
  DEFAULT_WORKSPACE_SETTINGS,
  deleteCategoryDoc,
  HeadCalendarActivityDoc,
  HeadContentEntryDoc,
  HeadTaskDoc,
  ManagedUserProfile,
  saveWorkspaceSettings,
  updateCategoryDoc,
  WorkspaceGeneralSettings,
} from '../services/teamHeadFirestore';
import {
  CalendarActivity,
  ContentMaterial,
  TaskItem,
  TeamMember,
} from '../types';

interface HeadSettingsModuleProps {
  profile: UserProfile;
  initialTab?: 'workspace' | 'account';
  workspaceSettings: WorkspaceGeneralSettings | null;
  categories: ContentCategoryDoc[];
  users: ManagedUserProfile[];
  contents: HeadContentEntryDoc[];
  tasks: HeadTaskDoc[];
  activities: HeadCalendarActivityDoc[];
  drivePreference: MemberDrivePreference | null;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  getWorkspaceToken: () => string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onWorkspaceAuthExpired: (msg: string) => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onDrivePreferenceUpdated: (pref: MemberDrivePreference) => void;
}

export const HeadSettingsModule: React.FC<HeadSettingsModuleProps> = ({
  profile,
  initialTab = 'workspace',
  workspaceSettings,
  categories,
  users,
  contents,
  tasks,
  activities,
  drivePreference,
  workspaceConnected,
  workspaceConnecting,
  getWorkspaceToken,
  onConnectWorkspace,
  onWorkspaceAuthExpired,
  onProfileUpdated,
  onDrivePreferenceUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'workspace' | 'account'>(
    initialTab
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // --- Team Head Account Registration Toggle ---
  const [headRegOpen, setHeadRegOpen] = useState(true);
  const [headRegLoading, setHeadRegLoading] = useState(true);
  const [headRegSaving, setHeadRegSaving] = useState(false);
  const [headRegMsg, setHeadRegMsg] = useState<string | null>(null);
  const [headRegErr, setHeadRegErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setHeadRegLoading(true);
    fetchTeamHeadRegistrationStatus()
      .then((open) => {
        if (active) setHeadRegOpen(open);
      })
      .catch(() => {
        // fallback
      })
      .finally(() => {
        if (active) setHeadRegLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleHeadReg = async () => {
    setHeadRegSaving(true);
    setHeadRegErr(null);
    setHeadRegMsg(null);
    try {
      const next = await setTeamHeadRegistrationOpen(profile, !headRegOpen);
      setHeadRegOpen(next);
      setHeadRegMsg(
        next
          ? 'Team Head registration is now OPEN. New Google accounts can register at /teamhead.'
          : 'Team Head registration is now TURNED OFF. Existing Team Heads can still sign in.'
      );
    } catch (err: unknown) {
      setHeadRegErr(
        err instanceof Error
          ? err.message
          : 'Unable to update registration setting.'
      );
    } finally {
      setHeadRegSaving(false);
    }
  };

  // --- Workspace Configuration ---
  const [academicTerm, setAcademicTerm] = useState(
    workspaceSettings?.academicTerm || DEFAULT_WORKSPACE_SETTINGS.academicTerm
  );
  const [pageName, setPageName] = useState(
    workspaceSettings?.pageName || DEFAULT_WORKSPACE_SETTINGS.pageName
  );
  const [defaultCalendarView, setDefaultCalendarView] = useState<
    'month' | 'week' | 'day'
  >(workspaceSettings?.defaultCalendarView || 'month');
  const [defaultTaskView, setDefaultTaskView] = useState<'kanban' | 'list'>(
    workspaceSettings?.defaultTaskView || 'kanban'
  );
  const [defaultTaskPriority, setDefaultTaskPriority] =
    useState<TaskPriorityLevel>(
      workspaceSettings?.defaultTaskPriority || 'Standard'
    );
  const [manualPublishReminder, setManualPublishReminder] = useState(
    workspaceSettings?.manualPublishReminder ?? true
  );
  const [sharedFolderInput, setSharedFolderInput] = useState(
    workspaceSettings?.sharedDriveFolderId || ''
  );
  const [sharedFolderName, setSharedFolderName] = useState(
    workspaceSettings?.sharedDriveFolderName || ''
  );
  const [sheetInput, setSheetInput] = useState(
    workspaceSettings?.linkedSpreadsheetId || ''
  );
  const [sheetTitle, setSheetTitle] = useState(
    workspaceSettings?.linkedSpreadsheetTitle || ''
  );

  useEffect(() => {
    if (!workspaceSettings) return;
    setAcademicTerm(workspaceSettings.academicTerm);
    setPageName(workspaceSettings.pageName);
    setDefaultCalendarView(workspaceSettings.defaultCalendarView);
    setDefaultTaskView(workspaceSettings.defaultTaskView);
    setDefaultTaskPriority(workspaceSettings.defaultTaskPriority);
    setManualPublishReminder(workspaceSettings.manualPublishReminder);
    setSharedFolderInput(workspaceSettings.sharedDriveFolderId);
    setSharedFolderName(workspaceSettings.sharedDriveFolderName);
    setSheetInput(workspaceSettings.linkedSpreadsheetId);
    setSheetTitle(workspaceSettings.linkedSpreadsheetTitle);
  }, [workspaceSettings]);

  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsErr, setSettingsErr] = useState<string | null>(null);

  // --- Category CRUD ---
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState('#0F401D');
  const [editingCat, setEditingCat] = useState<ContentCategoryDoc | null>(null);
  const [savingCat, setSavingCat] = useState(false);

  // --- Google Sheets Sync ---
  const [sheetBusy, setSheetBusy] = useState(false);
  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);

  // --- Personal Account Settings ---
  const [fullName, setFullName] = useState(profile.fullName);
  const [program, setProgram] = useState<CasProgram>(profile.program);
  const [section, setSection] = useState(profile.section);
  const [schoolId, setSchoolId] = useState(profile.schoolId);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [personalFolderInput, setPersonalFolderInput] = useState(
    drivePreference?.designatedFolderId || ''
  );
  const [savingPersonalFolder, setSavingPersonalFolder] = useState(false);

  const handleSaveGeneralSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsErr(null);
    setSettingsMsg(null);
    try {
      await saveWorkspaceSettings(profile, {
        academicTerm,
        pageName,
        defaultCalendarView,
        defaultTaskView,
        defaultTaskPriority,
        manualPublishReminder,
        sharedDriveFolderId: extractDriveFolderId(sharedFolderInput),
        sharedDriveFolderName: sharedFolderName,
        linkedSpreadsheetId: extractSpreadsheetIdFromInput(sheetInput),
        linkedSpreadsheetTitle: sheetTitle,
        lastSheetSyncAt: workspaceSettings?.lastSheetSyncAt || '',
      });
      setSettingsMsg('Workspace settings saved to Firestore.');
    } catch (err: unknown) {
      setSettingsErr(
        err instanceof Error
          ? err.message
          : 'Unable to save workspace settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleVerifySharedDriveFolder = async () => {
    setSettingsErr(null);
    setSettingsMsg(null);
    const extracted = extractDriveFolderId(sharedFolderInput);
    if (!extracted) {
      setSettingsErr('Enter a valid Google Drive folder URL or ID.');
      return;
    }
    setSavingSettings(true);
    try {
      const token = getWorkspaceToken() || (await onConnectWorkspace());
      if (!token) throw new Error('Connect Google Drive first.');
      const meta = await getDriveFolderMetadata(token, extracted);
      setSharedFolderInput(meta.id);
      setSharedFolderName(meta.name);
      await saveWorkspaceSettings(profile, {
        academicTerm,
        pageName,
        defaultCalendarView,
        defaultTaskView,
        defaultTaskPriority,
        manualPublishReminder,
        sharedDriveFolderId: meta.id,
        sharedDriveFolderName: meta.name,
        linkedSpreadsheetId: extractSpreadsheetIdFromInput(sheetInput),
        linkedSpreadsheetTitle: sheetTitle,
        lastSheetSyncAt: workspaceSettings?.lastSheetSyncAt || '',
      });
      setSettingsMsg(`Verified shared CAS Drive folder "${meta.name}".`);
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired('Google Drive session expired. Reconnect.');
      }
      setSettingsErr(
        err instanceof Error ? err.message : 'Unable to verify Drive folder.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateOrSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catName.trim().length < 2) return;
    setSavingCat(true);
    try {
      if (editingCat) {
        await updateCategoryDoc(profile, editingCat, {
          name: catName,
          description: catDesc,
          colorHex: catColor,
        });
        setEditingCat(null);
      } else {
        await createCategoryDoc(profile, {
          name: catName,
          description: catDesc,
          colorHex: catColor,
        });
      }
      setCatName('');
      setCatDesc('');
      setCatColor('#0F401D');
    } finally {
      setSavingCat(false);
    }
  };

  const handleCreateSpreadsheet = async () => {
    setSheetBusy(true);
    setSettingsErr(null);
    setSettingsMsg(null);
    try {
      const token = getWorkspaceToken() || (await onConnectWorkspace());
      if (!token) throw new Error('Connect Google Workspace first.');
      const meta = await createCasSpreadsheet(
        token,
        'CAS Content Hub — Team Records'
      );
      setSheetInput(meta.spreadsheetId);
      setSheetTitle(meta.title);
      await saveWorkspaceSettings(profile, {
        academicTerm,
        pageName,
        defaultCalendarView,
        defaultTaskView,
        defaultTaskPriority,
        manualPublishReminder,
        sharedDriveFolderId: extractDriveFolderId(sharedFolderInput),
        sharedDriveFolderName: sharedFolderName,
        linkedSpreadsheetId: meta.spreadsheetId,
        linkedSpreadsheetTitle: meta.title,
        lastSheetSyncAt: workspaceSettings?.lastSheetSyncAt || '',
      });
      setSettingsMsg(`Created Google Sheet "${meta.title}".`);
    } catch (err: unknown) {
      setSettingsErr(
        err instanceof Error ? err.message : 'Unable to create Google Sheet.'
      );
    } finally {
      setSheetBusy(false);
    }
  };

  const handleLinkExistingSheet = async () => {
    const id = extractSpreadsheetIdFromInput(sheetInput);
    if (!id) {
      setSettingsErr('Enter a valid Google Spreadsheet URL or ID.');
      return;
    }
    setSheetBusy(true);
    setSettingsErr(null);
    try {
      const token = getWorkspaceToken() || (await onConnectWorkspace());
      if (!token) throw new Error('Connect Google Workspace first.');
      const meta = await getSpreadsheetMetadata(token, id);
      setSheetInput(meta.spreadsheetId);
      setSheetTitle(meta.title);
      await saveWorkspaceSettings(profile, {
        academicTerm,
        pageName,
        defaultCalendarView,
        defaultTaskView,
        defaultTaskPriority,
        manualPublishReminder,
        sharedDriveFolderId: extractDriveFolderId(sharedFolderInput),
        sharedDriveFolderName: sharedFolderName,
        linkedSpreadsheetId: meta.spreadsheetId,
        linkedSpreadsheetTitle: meta.title,
        lastSheetSyncAt: workspaceSettings?.lastSheetSyncAt || '',
      });
      setSettingsMsg(`Linked spreadsheet "${meta.title}".`);
    } catch (err: unknown) {
      setSettingsErr(
        err instanceof Error ? err.message : 'Unable to access spreadsheet.'
      );
    } finally {
      setSheetBusy(false);
    }
  };

  const executeSheetSync = async () => {
    const id = extractSpreadsheetIdFromInput(sheetInput);
    if (!id) return;
    setSheetBusy(true);
    setSettingsErr(null);
    try {
      const token = getWorkspaceToken() || (await onConnectWorkspace());
      if (!token) throw new Error('Connect Google Workspace first.');

      const mappedMembers: TeamMember[] = users.map((u) => ({
        id: u.uid,
        name: u.fullName,
        role: u.role === 'team_head' ? 'Team Head' : 'Team Member',
        specialization: u.teamPosition || u.program,
        department: `${u.program} · ${u.section}`,
        email: u.email,
        active: (u.accountStatus || 'Active') === 'Active',
        joinedDate: '',
      }));

      const mappedActivities: CalendarActivity[] = activities.map((a) => ({
        id: a.id,
        title: a.title,
        type: 'Internal Activity',
        date: a.date,
        startTime: a.startTime,
        endTime: a.endTime,
        category: a.category,
        assigneeIds: a.assigneeUids || [],
        locationOrLink: a.locationOrLink,
        notes: a.notes,
        completed: a.completed,
      }));

      const mappedTasks: TaskItem[] = tasks.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        assigneeId: t.assigneeUid,
        dueDate: t.deadline,
        status: t.status === 'Completed' ? 'Done' : 'In Progress',
        priority: t.priority,
        category: 'CAS Social Media',
      }));

      const mappedContents: ContentMaterial[] = contents.map((c) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        format: 'Single Graphic',
        stage:
          c.status === 'Published'
            ? 'Published (Manual)'
            : c.status === 'Approved'
            ? 'Approved'
            : c.status === 'For Review'
            ? 'Submitted for Review'
            : 'Drafting',
        ownerId: c.ownerUid,
        targetPublishDate: c.targetDate,
        targetPublishTime: '',
        caption: c.googleDocUrl,
        hashtags: '',
        referenceLinks: c.googleDocUrl ? [c.googleDocUrl] : [],
        deliverableNotes: c.brief,
        reviewHistory: [],
        manualPostUrl: c.publishedUrl,
        publishedAt: c.actualPublishDate,
        metrics: c.metrics,
      }));

      const res = await syncWorkspaceToSheets(token, id, {
        activities: mappedActivities,
        tasks: mappedTasks,
        contents: mappedContents,
        members: mappedMembers,
      });

      await saveWorkspaceSettings(profile, {
        academicTerm,
        pageName,
        defaultCalendarView,
        defaultTaskView,
        defaultTaskPriority,
        manualPublishReminder,
        sharedDriveFolderId: extractDriveFolderId(sharedFolderInput),
        sharedDriveFolderName: sharedFolderName,
        linkedSpreadsheetId: id,
        linkedSpreadsheetTitle: res.title,
        lastSheetSyncAt: res.syncedAt,
      });

      setConfirmSyncOpen(false);
      setSettingsMsg(
        `Synced ${res.updatedCells} cells from Firestore to "${res.title}".`
      );
    } catch (err: unknown) {
      setConfirmSyncOpen(false);
      setSettingsErr(
        err instanceof Error ? err.message : 'Google Sheets sync failed.'
      );
    } finally {
      setSheetBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const updated = await updateMemberProfileSettings(profile, {
        fullName,
        program,
        section,
        schoolId,
        profilePictureFile: avatarFile,
      });
      setAvatarFile(null);
      onProfileUpdated(updated);
      setProfileMsg('Team Head account profile saved.');
    } catch (err: unknown) {
      setProfileErr(
        err instanceof Error ? err.message : 'Unable to save profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePersonalDriveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPersonalFolder(true);
    setProfileErr(null);
    setProfileMsg(null);
    try {
      const extracted = extractDriveFolderId(personalFolderInput);
      if (!personalFolderInput.trim()) {
        const saved = await saveMemberDrivePreference(profile.uid, '', '');
        onDrivePreferenceUpdated(saved);
        setProfileMsg('Cleared personal Drive folder destination.');
        return;
      }
      const token = getWorkspaceToken() || (await onConnectWorkspace());
      if (!token) throw new Error('Connect Google Drive first.');
      const meta = await getDriveFolderMetadata(token, extracted);
      const saved = await saveMemberDrivePreference(
        profile.uid,
        meta.id,
        meta.name
      );
      setPersonalFolderInput(meta.id);
      onDrivePreferenceUpdated(saved);
      setProfileMsg(`Personal Drive folder verified: "${meta.name}".`);
    } catch (err: unknown) {
      setProfileErr(
        err instanceof Error ? err.message : 'Unable to verify Drive folder.'
      );
    } finally {
      setSavingPersonalFolder(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Settings &amp; Administration
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Manage Team Head registration access, content categories, calendar/task defaults, Google Docs &amp; Drive integration, and your account profile.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-[#D5D4CB] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'workspace'
                ? 'bg-[#0F401D] text-white'
                : 'text-[#424E46]'
            }`}
          >
            Workspace &amp; Categories
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'account'
                ? 'bg-[#0F401D] text-white'
                : 'text-[#424E46]'
            }`}
          >
            Account Settings
          </button>
        </div>
      </div>

      {activeTab === 'workspace' ? (
        <div className="space-y-6">
          {settingsErr && (
            <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
              {settingsErr}
            </div>
          )}
          {settingsMsg && (
            <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{settingsMsg}</span>
            </div>
          )}

          {/* Team Head Registration Control + Team Information */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-4 lg:col-span-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-[#6B1422]" />
                    <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                      Team Head Account Registration
                    </h2>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#424E46]">
                    {headRegLoading
                      ? 'Checking registration status...'
                      : headRegOpen
                      ? 'Open: New Google accounts can register as Team Head at /teamhead. Turn this off anytime to stop adding new Team Head accounts.'
                      : 'Turned Off: Adding new Team Head accounts at /teamhead is disabled. Existing Team Heads can always sign in.'}
                  </p>
                </div>
                <span
                  className={`shrink-0 text-xs font-semibold ${
                    headRegOpen ? 'text-[#0F401D]' : 'text-[#6B1422]'
                  }`}
                >
                  {headRegOpen ? 'Open' : 'Turned Off'}
                </span>
              </div>

              {headRegErr && (
                <p className="text-xs text-[#6B1422]">{headRegErr}</p>
              )}
              {headRegMsg && (
                <p className="text-xs font-medium text-[#0F401D]">
                  {headRegMsg}
                </p>
              )}

              <button
                type="button"
                disabled={headRegLoading || headRegSaving}
                onClick={() => void handleToggleHeadReg()}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-medium transition-colors ${
                  headRegOpen
                    ? 'border-[#6B1422] bg-white text-[#6B1422] hover:bg-[#FDF4F4]'
                    : 'border-[#0F401D] bg-[#0F401D] text-white hover:bg-[#0A2E14]'
                } disabled:opacity-60`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>
                  {headRegSaving
                    ? 'Updating...'
                    : headRegOpen
                    ? 'Turn Off Team Head Registration'
                    : 'Enable Team Head Registration'}
                </span>
              </button>
            </section>

            {/* Team Information Summary */}
            <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-3 lg:col-span-5">
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Team Information
              </h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between border-b border-[#ECEAE2] pb-2">
                  <span className="text-[#5B665F]">Registered Team Members</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {users.filter((u) => u.role === 'team_member').length}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#ECEAE2] pb-2">
                  <span className="text-[#5B665F]">Registered Team Heads</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {users.filter((u) => u.role === 'team_head').length}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#ECEAE2] pb-2">
                  <span className="text-[#5B665F]">Active Content Entries</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {contents.filter((c) => !c.archived).length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B665F]">Archived Items</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {contents.filter((c) => c.archived).length}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Calendar & Task Configuration + Google Drive Folder */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveGeneralSettings}
              className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-4 lg:col-span-6"
            >
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Calendar, Task &amp; Workspace Preferences
              </h2>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Academic Term / Semester
                </label>
                <input
                  type="text"
                  value={academicTerm}
                  onChange={(e) => setAcademicTerm(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Official CAS Facebook Page Label
                </label>
                <input
                  type="text"
                  value={pageName}
                  onChange={(e) => setPageName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Default Calendar View
                  </label>
                  <select
                    value={defaultCalendarView}
                    onChange={(e) =>
                      setDefaultCalendarView(
                        e.target.value as 'month' | 'week' | 'day'
                      )
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="month">Monthly</option>
                    <option value="week">Weekly</option>
                    <option value="day">Daily</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Default Task View
                  </label>
                  <select
                    value={defaultTaskView}
                    onChange={(e) =>
                      setDefaultTaskView(e.target.value as 'kanban' | 'list')
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="kanban">Kanban Board</option>
                    <option value="list">List View</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Default Task Priority
                  </label>
                  <select
                    value={defaultTaskPriority}
                    onChange={(e) =>
                      setDefaultTaskPriority(e.target.value as TaskPriorityLevel)
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="Standard">Standard</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#424E46]">
                <input
                  type="checkbox"
                  checked={manualPublishReminder}
                  onChange={(e) => setManualPublishReminder(e.target.checked)}
                  className="h-4 w-4 accent-[#0F401D]"
                />
                <span>
                  Show manual Facebook publishing reminder banner in Content Management
                </span>
              </label>

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
              >
                {savingSettings ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>Save Workspace Preferences</span>
              </button>
            </form>

            {/* Google Drive, Docs & Sheets Integration */}
            <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-5 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                    Google Drive, Docs &amp; Sheets Integration
                  </h2>
                  <p className="text-xs text-[#5B665F]">
                    Authorize Google Workspace and configure the shared CAS Drive folder or optional Google Sheets export.
                  </p>
                </div>
                <GoogleSignInButton
                  onClick={() => void onConnectWorkspace()}
                  disabled={workspaceConnecting}
                  label={
                    workspaceConnecting
                      ? 'Connecting...'
                      : workspaceConnected
                      ? 'Reconnect Google'
                      : 'Connect Google'
                  }
                />
              </div>

              <div className="space-y-2 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4">
                <label className="block text-xs font-semibold text-[#141D17]">
                  Shared CAS Google Drive Folder URL or ID
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={sharedFolderInput}
                    onChange={(e) => setSharedFolderInput(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="flex-1 rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleVerifySharedDriveFolder()}
                    disabled={savingSettings}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-3.5 py-2 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Verify Folder</span>
                  </button>
                </div>
                {sharedFolderName && (
                  <p className="text-[11px] font-medium text-[#0F401D]">
                    Verified Folder: {sharedFolderName}
                  </p>
                )}
              </div>

              <div className="space-y-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-[#0F401D]" />
                  <span className="text-xs font-semibold text-[#141D17]">
                    Optional Google Sheets Backup Sync
                  </span>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="Spreadsheet URL or ID"
                    className="flex-1 rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={sheetBusy}
                    onClick={() => void handleLinkExistingSheet()}
                    className="rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs font-medium"
                  >
                    Link Sheet
                  </button>
                  <button
                    type="button"
                    disabled={sheetBusy}
                    onClick={() => void handleCreateSpreadsheet()}
                    className="rounded-md bg-[#0F401D] px-3 py-2 text-xs font-medium text-white"
                  >
                    New Sheet
                  </button>
                </div>
                {sheetInput && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#424E46]">
                      {sheetTitle || sheetInput}
                    </span>
                    <button
                      type="button"
                      disabled={sheetBusy}
                      onClick={() => setConfirmSyncOpen(true)}
                      className="inline-flex items-center gap-1 rounded bg-[#0F401D] px-3 py-1.5 text-[11px] font-medium text-white"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Sync Firestore to Sheet</span>
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Content Category Management */}
          <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-4">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Content Category Management
              </h2>
              <p className="text-xs text-[#5B665F]">
                Add, edit, deactivate, or delete custom CAS content categories in addition to the core categories.
              </p>
            </div>

            {categories.length === 0 ? (
              <p className="text-xs text-[#5B665F]">
                Core CAS categories are active by default. Add custom categories below.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEAE2] border-y border-[#ECEAE2]">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: cat.colorHex }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#141D17]">
                          {cat.name}
                        </p>
                        <p className="truncate text-xs text-[#5B665F]">
                          {cat.description || 'Custom CAS category'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void updateCategoryDoc(profile, cat, {
                            active: !cat.active,
                          })
                        }
                        className={`rounded border px-2.5 py-1 text-xs font-medium ${
                          cat.active
                            ? 'border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]'
                            : 'border-[#E4E2D8] bg-[#FAF9F5] text-[#5B665F]'
                        }`}
                      >
                        {cat.active ? 'Active' : 'Inactive'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(cat);
                          setCatName(cat.name);
                          setCatDesc(cat.description);
                          setCatColor(cat.colorHex);
                        }}
                        className="rounded border border-[#D5D4CB] p-1.5 text-[#424E46]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteCategoryDoc(profile, cat)}
                        className="rounded border border-[#E6C4C8] p-1.5 text-[#6B1422]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleCreateOrSaveCategory}
              className="grid grid-cols-1 gap-2 sm:grid-cols-12"
            >
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Category name"
                className="rounded-md border border-[#D5D4CB] px-3 py-2 text-xs sm:col-span-4"
              />
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Short description"
                className="rounded-md border border-[#D5D4CB] px-3 py-2 text-xs sm:col-span-5"
              />
              <input
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="h-9 w-full rounded-md border border-[#D5D4CB] bg-white p-1 sm:col-span-1"
              />
              <button
                type="submit"
                disabled={savingCat}
                className="inline-flex items-center justify-center gap-1 rounded-md bg-[#0F401D] px-3 py-2 text-xs font-medium text-white sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{editingCat ? 'Update' : 'Add Category'}</span>
              </button>
            </form>
          </section>
        </div>
      ) : (
        /* Personal Account Settings Tab */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6"
          >
            <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
              Team Head Profile Settings
            </h2>

            {profileErr && (
              <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
                {profileErr}
              </div>
            )}
            {profileMsg && (
              <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-2.5 text-xs text-[#0F401D]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{profileMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3.5 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[#5B665F]">Google Email</p>
                <p className="mt-0.5 truncate font-medium text-[#141D17]">
                  {profile.email}
                </p>
              </div>
              <div>
                <p className="text-[#5B665F]">Portal Role</p>
                <p className="mt-0.5 font-semibold text-[#6B1422]">Team Head</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Program
                </label>
                <select
                  value={program}
                  onChange={(e) => setProgram(e.target.value as CasProgram)}
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm"
                >
                  <option value="BACOMM">BACOMM</option>
                  <option value="BSSW">BSSW</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Section
                </label>
                <input
                  type="text"
                  required
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                School ID
              </label>
              <input
                type="text"
                required
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Update Profile Picture
              </label>
              <div className="mt-1 flex items-center gap-3 rounded-md border border-dashed border-[#D5D4CB] bg-[#FAF9F5] p-3">
                <Upload className="h-4 w-4 shrink-0 text-[#5B665F]" />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-[#424E46]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save Profile Changes</span>
            </button>
          </form>

          <form
            onSubmit={handleSavePersonalDriveFolder}
            className="space-y-4 rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6"
          >
            <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
              Personal Google Drive Destination
            </h2>
            <p className="text-xs text-[#5B665F]">
              Configure your fallback personal Drive folder when creating content outside the shared CAS folder.
            </p>
            <input
              type="text"
              value={personalFolderInput}
              onChange={(e) => setPersonalFolderInput(e.target.value)}
              placeholder="Google Drive folder URL or ID"
              className="w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs"
            />
            {drivePreference?.designatedFolderId && (
              <a
                href={`https://drive.google.com/drive/folders/${drivePreference.designatedFolderId}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
              >
                <span>Open {drivePreference.designatedFolderName}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <div>
              <button
                type="submit"
                disabled={savingPersonalFolder}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-4 py-2 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Save Personal Drive Destination</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmSyncOpen}
        title="Sync Firestore records to Google Sheet?"
        description="This overwrites the linked spreadsheet tabs with live Firestore records for Calendar, Tasks, Content, and Published Posts."
        confirmLabel="Confirm & Sync"
        busy={sheetBusy}
        onConfirm={() => void executeSheetSync()}
        onCancel={() => setConfirmSyncOpen(false)}
      />
    </div>
  );
};
