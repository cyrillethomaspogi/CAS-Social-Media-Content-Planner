import React, { useCallback, useEffect, useState } from 'react';
import { UserProfile } from '../services/firebaseClient';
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
  const [syncError, setSyncError] = useState<string | null>(null);

  // Cross-module quick action triggers
  const [openCreateContentTrigger, setOpenCreateContentTrigger] =
    useState(false);
  const [selectedContentIdTrigger, setSelectedContentIdTrigger] = useState<
    string | null
  >(null);
  const [openSubmitIdeaTrigger, setOpenSubmitIdeaTrigger] = useState(false);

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

    return () => {
      unsubIdeas();
      unsubContents();
      unsubTasks();
      unsubCalendar();
    };
  }, [profile.uid]);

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
      case 'content':
        return (
          <MemberContentModule
            profile={profile}
            contents={contents}
            initialSelectedContentId={selectedContentIdTrigger}
            initialOpenCreateForm={openCreateContentTrigger}
            onClearInitialTriggers={clearContentTriggers}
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
    </MemberWorkspaceShell>
  );
};
