import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { ProfileCompletionModal } from '../components/ProfileCompletionModal';
import {
  isOwnerProfile,
  isUserProfileComplete,
  markDashboardGreetingVisited,
  UserProfile,
} from '../services/firebaseClient';
import {
  todayISODate,
} from '../services/memberFirestore';
import {
  ActivityLogDoc,
  buildContentPlansCsv,
  ContentCategoryDoc,
  HeadCalendarActivityDoc,
  HeadContentEntryDoc,
  HeadIdeaDoc,
  HeadTaskDoc,
  ManagedUserProfile,
  mergeCategoryNames,
  subscribeActivityLogs,
  subscribeAllContents,
  subscribeAllIdeas,
  subscribeAllTasks,
  subscribeAllUsers,
  subscribeCategories,
  subscribeHeadCalendarActivities,
  subscribeWorkspaceSettings,
  WorkspaceGeneralSettings,
} from '../services/teamHeadFirestore';
import {
  ContentPollDoc,
  ContentSeriesDoc,
  PollVoteDoc,
  SeriesEntryDoc,
  subscribeContentPolls,
  subscribeContentSeries,
  subscribePollVotes,
  subscribeSeriesEntries,
} from '../services/seriesAndVotingFirestore';
import { ContentSeriesModule } from '../modules/ContentSeriesModule';
import { ContentVotingModule } from '../modules/ContentVotingModule';
import { HeadAnalyticsModule } from './HeadAnalyticsModule';
import { HeadArchiveModule } from './HeadArchiveModule';
import { HeadCalendarModule } from './HeadCalendarModule';
import { HeadContentModule } from './HeadContentModule';
import { HeadIdeasModule } from './HeadIdeasModule';
import { HeadOverviewModule } from './HeadOverviewModule';
import { HeadReviewModule } from './HeadReviewModule';
import { HeadSettingsModule } from './HeadSettingsModule';
import { HeadTasksModule } from './HeadTasksModule';
import { HeadTeamModule } from './HeadTeamModule';
import { HeadNavSection, HeadWorkspaceShell } from './HeadWorkspaceShell';
import { OwnerAdminModule } from './OwnerAdminModule';

interface TeamHeadDashboardProps {
  profile: UserProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onSignOut: () => Promise<void>;
}

export const TeamHeadDashboard: React.FC<TeamHeadDashboardProps> = ({
  profile,
  onProfileUpdated,
  onSignOut,
}) => {
  const [activeSection, setActiveSection] =
    useState<HeadNavSection>('overview');
  const [settingsTab, setSettingsTab] = useState<'workspace' | 'account'>(
    'workspace'
  );

  // Real-time Firestore collections
  const [users, setUsers] = useState<ManagedUserProfile[]>([]);
  const [contents, setContents] = useState<HeadContentEntryDoc[]>([]);
  const [tasks, setTasks] = useState<HeadTaskDoc[]>([]);
  const [ideas, setIdeas] = useState<HeadIdeaDoc[]>([]);
  const [activities, setActivities] = useState<HeadCalendarActivityDoc[]>([]);
  const [categories, setCategories] = useState<ContentCategoryDoc[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogDoc[]>([]);
  const [workspaceSettings, setWorkspaceSettings] =
    useState<WorkspaceGeneralSettings | null>(null);
  const [seriesList, setSeriesList] = useState<ContentSeriesDoc[]>([]);
  const [seriesEntries, setSeriesEntries] = useState<SeriesEntryDoc[]>([]);
  const [polls, setPolls] = useState<ContentPollDoc[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVoteDoc[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [csvExportNotice, setCsvExportNotice] = useState<string | null>(null);

  // Cross-module quick action triggers
  const [openCreateContentTrigger, setOpenCreateContentTrigger] =
    useState(false);
  const [selectedContentIdTrigger, setSelectedContentIdTrigger] = useState<
    string | null
  >(null);
  const [openSubmitIdeaTrigger, setOpenSubmitIdeaTrigger] = useState(false);
  const [openCreateTaskTrigger, setOpenCreateTaskTrigger] = useState(false);
  const [openCreateCalendarTrigger, setOpenCreateCalendarTrigger] =
    useState(false);

  const profileComplete = isUserProfileComplete(profile);
  const [greetingSession, setGreetingSession] = useState<{
    uid: string;
    mode: 'first' | 'returning';
  } | null>(() =>
    isUserProfileComplete(profile)
      ? {
          uid: profile.uid,
          mode: profile.hasVisitedDashboard === true ? 'returning' : 'first',
        }
      : null
  );

  useEffect(() => {
    if (!profileComplete) return;
    if (!greetingSession || greetingSession.uid !== profile.uid) {
      const mode: 'first' | 'returning' =
        profile.hasVisitedDashboard === true ? 'returning' : 'first';
      setGreetingSession({ uid: profile.uid, mode });
      if (mode === 'first') {
        void markDashboardGreetingVisited(profile.uid);
      }
      return;
    }
    if (
      greetingSession.mode === 'first' &&
      profile.hasVisitedDashboard !== true
    ) {
      void markDashboardGreetingVisited(profile.uid);
    }
  }, [
    profileComplete,
    profile.uid,
    profile.hasVisitedDashboard,
    greetingSession,
  ]);

  const greetingMode: 'first' | 'returning' =
    greetingSession && greetingSession.uid === profile.uid
      ? greetingSession.mode
      : profile.hasVisitedDashboard === true
      ? 'returning'
      : 'first';

  useEffect(() => {

    const unsubUsers = subscribeAllUsers(
      (data) => setUsers(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing Team Directory.'
        )
    );
    const unsubContents = subscribeAllContents(
      (data) => setContents(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing Content Entries.'
        )
    );
    const unsubTasks = subscribeAllTasks(
      (data) => setTasks(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing Team Tasks.'
        )
    );
    const unsubIdeas = subscribeAllIdeas(
      (data) => setIdeas(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing Content Ideas.'
        )
    );
    const unsubCalendar = subscribeHeadCalendarActivities(
      (data) => setActivities(data),
      (err) =>
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed syncing Content Calendar.'
        )
    );
    const unsubCategories = subscribeCategories(
      (data) => setCategories(data),
      (err) =>
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed syncing Content Categories.'
        )
    );
    const unsubLogs = subscribeActivityLogs(
      (data) => setActivityLogs(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing Activity Logs.'
        )
    );
    const unsubSettings = subscribeWorkspaceSettings(
      (data) => setWorkspaceSettings(data),
      (err) =>
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed syncing Workspace Settings.'
        )
    );
    const unsubSeries = subscribeContentSeries(
      (data) => setSeriesList(data),
      (err) =>
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed syncing Content Series.'
        )
    );
    const unsubSeriesEntries = subscribeSeriesEntries(
      (data) => setSeriesEntries(data),
      (err) =>
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed syncing Series Entries.'
        )
    );
    const unsubPolls = subscribeContentPolls(
      (data) => setPolls(data),
      (err) =>
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed syncing Content Polls.'
        )
    );
    const unsubPollVotes = subscribePollVotes(
      (data) => setPollVotes(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing Poll Votes.'
        )
    );

    return () => {
      unsubUsers();
      unsubContents();
      unsubTasks();
      unsubIdeas();
      unsubCalendar();
      unsubCategories();
      unsubLogs();
      unsubSettings();
      unsubSeries();
      unsubSeriesEntries();
      unsubPolls();
      unsubPollVotes();
    };
  }, [profile.uid]);

  const categoryNames = useMemo(
    () => mergeCategoryNames(categories),
    [categories]
  );

  const seriesLinkByContentId = useMemo(() => {
    const seriesMap = new Map(seriesList.map((s) => [s.id, s]));
    const lookup: Record<
      string,
      { seriesName: string; episodeNumber: number; status: string }
    > = {};
    seriesEntries.forEach((entry) => {
      if (!entry.linkedContentId) return;
      const parent = seriesMap.get(entry.seriesId);
      if (parent) {
        lookup[entry.linkedContentId] = {
          seriesName: parent.name,
          episodeNumber: entry.episodeNumber,
          status: entry.status,
        };
      }
    });
    return lookup;
  }, [seriesList, seriesEntries]);

  const pendingReviewCount = useMemo(
    () =>
      contents.filter((c) => !c.archived && c.status === 'For Review').length,
    [contents]
  );

  const handleSelectSection = useCallback(
    (section: HeadNavSection, nextSettingsTab?: 'workspace' | 'account') => {
      setActiveSection(section);
      if (section === 'settings') {
        setSettingsTab(nextSettingsTab || 'workspace');
      }
    },
    []
  );

  const handleExportContentPlansCsv = useCallback(() => {
    const { csv, rowCount } = buildContentPlansCsv({
      contents,
      activities,
    });
    const fileName = `cas-content-plans-${todayISODate()}.csv`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setCsvExportNotice(
      rowCount > 0
        ? `Exported ${rowCount} current content ${rowCount === 1 ? 'plan' : 'plans'} to ${fileName} for Google Sheets.`
        : `Exported empty content plan CSV template (${fileName}) for Google Sheets.`
    );
  }, [contents, activities]);

  useEffect(() => {
    if (!csvExportNotice) return;
    const timer = window.setTimeout(() => {
      setCsvExportNotice(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [csvExportNotice]);

  const clearContentTriggers = useCallback(() => {
    setOpenCreateContentTrigger(false);
    setSelectedContentIdTrigger(null);
  }, []);

  const clearIdeaTrigger = useCallback(() => {
    setOpenSubmitIdeaTrigger(false);
  }, []);

  const clearTaskTrigger = useCallback(() => {
    setOpenCreateTaskTrigger(false);
  }, []);

  const clearCalendarTrigger = useCallback(() => {
    setOpenCreateCalendarTrigger(false);
  }, []);

  const renderSection = () => {
    switch (activeSection) {
      case 'overview':
        return (
          <HeadOverviewModule
            profile={profile}
            greetingMode={greetingMode}
            users={users}
            tasks={tasks}
            contents={contents}
            ideas={ideas}
            activities={activities}
            activityLogs={activityLogs}
            onNavigate={(sec) => handleSelectSection(sec)}
            onQuickCreateContent={() => {
              setSelectedContentIdTrigger(null);
              setOpenCreateContentTrigger(true);
              setActiveSection('content');
            }}
            onQuickSubmitIdea={() => {
              setOpenSubmitIdeaTrigger(true);
              setActiveSection('ideas');
            }}
            onQuickCreateTask={() => {
              setOpenCreateTaskTrigger(true);
              setActiveSection('tasks');
            }}
            onQuickAddCalendarActivity={() => {
              setOpenCreateCalendarTrigger(true);
              setActiveSection('calendar');
            }}
          />
        );
      case 'calendar':
        return (
          <HeadCalendarModule
            profile={profile}
            activities={activities}
            users={users}
            contents={contents}
            categoryNames={categoryNames}
            defaultView={workspaceSettings?.defaultCalendarView || 'month'}
            initialOpenCreate={openCreateCalendarTrigger}
            onClearInitialOpen={clearCalendarTrigger}
          />
        );
      case 'tasks':
        return (
          <HeadTasksModule
            profile={profile}
            tasks={tasks}
            users={users}
            contents={contents}
            defaultView={workspaceSettings?.defaultTaskView || 'kanban'}
            defaultPriority={
              workspaceSettings?.defaultTaskPriority || 'Standard'
            }
            initialOpenCreate={openCreateTaskTrigger}
            onClearInitialOpen={clearTaskTrigger}
            onOpenContent={(contentId) => {
              setOpenCreateContentTrigger(false);
              setSelectedContentIdTrigger(contentId);
              setActiveSection('content');
            }}
          />
        );
      case 'ideas':
        return (
          <HeadIdeasModule
            profile={profile}
            ideas={ideas}
            users={users}
            categoryNames={categoryNames}
            sharedDriveFolderId={workspaceSettings?.sharedDriveFolderId}
            initialOpenSubmit={openSubmitIdeaTrigger}
            onClearInitialSubmit={clearIdeaTrigger}
            onIdeaConverted={(contentId) => {
              setOpenCreateContentTrigger(false);
              setSelectedContentIdTrigger(contentId);
              setActiveSection('content');
            }}
          />
        );
      case 'voting':
        return (
          <ContentVotingModule
            profile={profile}
            polls={polls}
            pollVotes={pollVotes}
          />
        );
      case 'content':
        return (
          <HeadContentModule
            profile={profile}
            contents={contents}
            users={users}
            categoryNames={categoryNames}
            manualPublishReminder={
              workspaceSettings?.manualPublishReminder ?? true
            }
            initialSelectedContentId={selectedContentIdTrigger}
            initialOpenCreateForm={openCreateContentTrigger}
            onClearInitialTriggers={clearContentTriggers}
            seriesLinkByContentId={seriesLinkByContentId}
            onOpenSeries={() => setActiveSection('series')}
          />
        );
      case 'series':
        return (
          <ContentSeriesModule
            profile={profile}
            seriesList={seriesList}
            seriesEntries={seriesEntries}
            contents={contents}
            activities={activities}
            users={users}
            categoryNames={categoryNames}
            onOpenContent={(contentId) => {
              setOpenCreateContentTrigger(false);
              setSelectedContentIdTrigger(contentId);
              setActiveSection('content');
            }}
            onOpenCalendar={() => setActiveSection('calendar')}
          />
        );
      case 'reviews':
        return <HeadReviewModule profile={profile} contents={contents} />;
      case 'team':
        return (
          <HeadTeamModule
            profile={profile}
            users={users}
            tasks={tasks}
            contents={contents}
            ideas={ideas}
            onAssignTaskToMember={() => {
              setOpenCreateTaskTrigger(true);
              setActiveSection('tasks');
            }}
          />
        );
      case 'analytics':
        return (
          <HeadAnalyticsModule
            profile={profile}
            contents={contents}
            tasks={tasks}
            ideas={ideas}
            users={users}
            categoryNames={categoryNames}
          />
        );
      case 'archive':
        return (
          <HeadArchiveModule
            profile={profile}
            contents={contents}
            ideas={ideas}
            categoryNames={categoryNames}
          />
        );
      case 'owner_admin':
        return isOwnerProfile(profile) ? (
          <OwnerAdminModule profile={profile} />
        ) : null;
      case 'settings':
        return (
          <HeadSettingsModule
            profile={profile}
            initialTab={settingsTab}
            workspaceSettings={workspaceSettings}
            categories={categories}
            users={users}
            contents={contents}
            onProfileUpdated={onProfileUpdated}
          />
        );
      default:
        return null;
    }
  };

  return (
    <HeadWorkspaceShell
      profile={profile}
      activeSection={activeSection}
      onSelectSection={handleSelectSection}
      pendingReviewCount={pendingReviewCount}
      onSyncToGoogleSheets={handleExportContentPlansCsv}
      onSignOut={onSignOut}
    >
      {syncError && (
        <div className="mb-6 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
          {syncError}
        </div>
      )}
      {csvExportNotice && (
        <div className="mb-6 flex items-center justify-between gap-3 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{csvExportNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setCsvExportNotice(null)}
            aria-label="Dismiss export notice"
            className="rounded p-1 text-[#0F401D] hover:bg-[#E6ECE5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {renderSection()}
      {!profileComplete && (
        <ProfileCompletionModal
          profile={profile}
          onCompleted={onProfileUpdated}
          onSignOut={onSignOut}
        />
      )}
    </HeadWorkspaceShell>
  );
};
