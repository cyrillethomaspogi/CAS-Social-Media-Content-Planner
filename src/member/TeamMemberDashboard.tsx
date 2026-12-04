import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ProfileCompletionModal } from '../components/ProfileCompletionModal';
import {
  isUserProfileComplete,
  markDashboardGreetingVisited,
  UserProfile,
} from '../services/firebaseClient';
import {
  CalendarActivityDoc,
  ContentEntryDoc,
  ContentIdeaDoc,
  MemberTaskDoc,
  subscribeCalendarActivities,
  subscribeMyContents,
  subscribeMyTasks,
  subscribeSharedIdeas,
} from '../services/memberFirestore';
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
import { MemberAccountSettingsModule } from './MemberAccountSettingsModule';
import { MemberCalendarModule } from './MemberCalendarModule';
import { MemberContentModule } from './MemberContentModule';
import { MemberIdeasModule } from './MemberIdeasModule';
import { MemberOverviewModule } from './MemberOverviewModule';
import { MemberTasksModule } from './MemberTasksModule';
import { MemberNavSection, MemberWorkspaceShell } from './MemberWorkspaceShell';

interface TeamMemberDashboardProps {
  profile: UserProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onSignOut: () => Promise<void>;
}

export const TeamMemberDashboard: React.FC<TeamMemberDashboardProps> = ({
  profile,
  onProfileUpdated,
  onSignOut,
}) => {
  const [activeSection, setActiveSection] =
    useState<MemberNavSection>('overview');

  const [ideas, setIdeas] = useState<ContentIdeaDoc[]>([]);
  const [contents, setContents] = useState<ContentEntryDoc[]>([]);
  const [tasks, setTasks] = useState<MemberTaskDoc[]>([]);
  const [activities, setActivities] = useState<CalendarActivityDoc[]>([]);
  const [seriesList, setSeriesList] = useState<ContentSeriesDoc[]>([]);
  const [seriesEntries, setSeriesEntries] = useState<SeriesEntryDoc[]>([]);
  const [polls, setPolls] = useState<ContentPollDoc[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVoteDoc[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Cross-module quick action triggers
  const [openCreateContentTrigger, setOpenCreateContentTrigger] =
    useState(false);
  const [selectedContentIdTrigger, setSelectedContentIdTrigger] = useState<
    string | null
  >(null);
  const [openSubmitIdeaTrigger, setOpenSubmitIdeaTrigger] = useState(false);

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

    const unsubIdeas = subscribeSharedIdeas(
      (data) => setIdeas(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing Content Ideas.'
        )
    );
    const unsubContents = subscribeMyContents(
      profile.uid,
      (data) => setContents(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing My Content.'
        )
    );
    const unsubTasks = subscribeMyTasks(
      profile.uid,
      (data) => setTasks(data),
      (err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed syncing My Tasks.'
        )
    );
    const unsubCalendar = subscribeCalendarActivities(
      (data) => setActivities(data),
      (err) =>
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed syncing Content Calendar.'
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
      unsubIdeas();
      unsubContents();
      unsubTasks();
      unsubCalendar();
      unsubSeries();
      unsubSeriesEntries();
      unsubPolls();
      unsubPollVotes();
    };
  }, [profile.uid]);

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

  const clearContentTriggers = useCallback(() => {
    setOpenCreateContentTrigger(false);
    setSelectedContentIdTrigger(null);
  }, []);

  const clearIdeaTrigger = useCallback(() => {
    setOpenSubmitIdeaTrigger(false);
  }, []);

  const renderSection = () => {
    switch (activeSection) {
      case 'overview':
        return (
          <MemberOverviewModule
            profile={profile}
            greetingMode={greetingMode}
            tasks={tasks}
            contents={contents}
            ideas={ideas}
            activities={activities}
            onNavigate={setActiveSection}
            onQuickCreateContent={() => {
              setSelectedContentIdTrigger(null);
              setOpenCreateContentTrigger(true);
              setActiveSection('content');
            }}
            onQuickSubmitIdea={() => {
              setOpenSubmitIdeaTrigger(true);
              setActiveSection('ideas');
            }}
          />
        );
      case 'calendar':
        return (
          <MemberCalendarModule profile={profile} activities={activities} />
        );
      case 'tasks':
        return (
          <MemberTasksModule
            profile={profile}
            tasks={tasks}
            contents={contents}
            onOpenLinkedContent={(contentId) => {
              setOpenCreateContentTrigger(false);
              setSelectedContentIdTrigger(contentId);
              setActiveSection('content');
            }}
          />
        );
      case 'ideas':
        return (
          <MemberIdeasModule
            profile={profile}
            ideas={ideas}
            drivePreference={null}
            initialOpenSubmitForm={openSubmitIdeaTrigger}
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
          <MemberContentModule
            profile={profile}
            contents={contents}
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
            onOpenContent={(contentId) => {
              setOpenCreateContentTrigger(false);
              setSelectedContentIdTrigger(contentId);
              setActiveSection('content');
            }}
            onOpenCalendar={() => setActiveSection('calendar')}
          />
        );
      case 'account':
        return (
          <MemberAccountSettingsModule
            profile={profile}
            onProfileUpdated={onProfileUpdated}
          />
        );
      default:
        return null;
    }
  };

  return (
    <MemberWorkspaceShell
      profile={profile}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      onSignOut={onSignOut}
    >
      {syncError && (
        <div className="mb-6 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
          {syncError}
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
    </MemberWorkspaceShell>
  );
};
