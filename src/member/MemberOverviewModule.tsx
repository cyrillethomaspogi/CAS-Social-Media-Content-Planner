import React from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  ExternalLink,
  FileText,
  Lightbulb,
  Plus,
} from 'lucide-react';
import { normalizeTeamRoles, UserProfile } from '../services/firebaseClient';
import {
  CalendarActivityDoc,
  ContentEntryDoc,
  ContentIdeaDoc,
  MemberTaskDoc,
  todayISODate,
} from '../services/memberFirestore';
import { MemberNavSection } from './MemberWorkspaceShell';

interface MemberOverviewModuleProps {
  profile: UserProfile;
  greetingMode: 'first' | 'returning';
  tasks: MemberTaskDoc[];
  contents: ContentEntryDoc[];
  ideas: ContentIdeaDoc[];
  activities: CalendarActivityDoc[];
  onNavigate: (section: MemberNavSection) => void;
  onQuickCreateContent: () => void;
  onQuickSubmitIdea: () => void;
}

export const MemberOverviewModule: React.FC<MemberOverviewModuleProps> = ({
  profile,
  greetingMode,
  tasks,
  contents,
  ideas,
  activities,
  onNavigate,
  onQuickCreateContent,
  onQuickSubmitIdea,
}) => {
  const savedNickname = profile.nickname?.trim() || '';
  const assignedTeamRoles = normalizeTeamRoles(profile.teamRoles);
  const today = todayISODate();

  const activeTasks = tasks.filter((t) => t.status !== 'Completed');
  const myIdeas = ideas.filter((i) => i.authorUid === profile.uid);

  const upcomingTaskDeadlines = activeTasks
    .filter((t) => t.deadline >= today)
    .map((t) => ({
      id: `task-${t.id}`,
      date: t.deadline,
      time: 'Due',
      kind: 'Task Deadline',
      title: t.title,
      detail: `${t.priority} Priority · ${t.status}`,
      section: 'tasks' as const,
    }));

  const upcomingCalendarItems = activities
    .filter((a) => !a.completed && a.date >= today)
    .map((a) => ({
      id: `cal-${a.id}`,
      date: a.date,
      time: a.startTime,
      kind: a.activityKind,
      title: a.title,
      detail: `${a.category} · ${a.locationOrLink || 'CAS Team'}`,
      section: 'calendar' as const,
    }));

  const upcomingCombined = [...upcomingTaskDeadlines, ...upcomingCalendarItems]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);

  const upcomingDeadlineCount =
    upcomingTaskDeadlines.length +
    activities.filter(
      (a) =>
        !a.completed &&
        a.date >= today &&
        (a.activityKind === 'Activity Deadline' ||
          a.activityKind === 'Publication Schedule')
    ).length;

  const recentTasks = tasks.slice(0, 4);
  const recentContents = contents.slice(0, 4);
  const recentIdeas = myIdeas.slice(0, 4);

  return (
    <div className="space-y-8">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col gap-5 border-b border-[#E4E2D8] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#6B1422]">
            {profile.program} · Section {profile.section}
            {assignedTeamRoles.length > 0
              ? ` · ${assignedTeamRoles.join(', ')}`
              : ''}
          </p>
          <h1 className="mt-1.5 font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            {savedNickname
              ? greetingMode === 'first'
                ? `Welcome, ${savedNickname}!`
                : `Welcome back, ${savedNickname}!`
              : 'Complete your profile to continue'}
          </h1>
          <p className="mt-1.5 text-sm text-[#424E46]">
            Here&apos;s what&apos;s happening with your CAS Social Media Team activities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onQuickCreateContent}
            className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0A2E14]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Content</span>
          </button>

          <button
            type="button"
            onClick={onQuickSubmitIdea}
            className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] transition-colors hover:bg-[#F3F2EC]"
          >
            <Lightbulb className="h-3.5 w-3.5 text-[#9A6B06]" />
            <span>Submit an Idea</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] transition-colors hover:bg-[#F3F2EC]"
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#0F401D]" />
            <span>View Calendar</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="rounded-lg border border-[#E4E2D8] bg-white p-5 text-left transition-colors hover:border-[#0F401D]"
        >
          <p className="text-xs font-medium text-[#5B665F]">My Active Tasks</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#0F401D]">
            {activeTasks.length}
          </p>
          <p className="mt-2 text-xs text-[#424E46]">
            {tasks.filter((t) => t.status === 'In Progress').length} in progress
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="rounded-lg border border-[#E4E2D8] bg-white p-5 text-left transition-colors hover:border-[#6B1422]"
        >
          <p className="text-xs font-medium text-[#5B665F]">Upcoming Deadlines</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#6B1422]">
            {upcomingDeadlineCount}
          </p>
          <p className="mt-2 text-xs text-[#424E46]">
            Tasks and calendar schedules ahead
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('content')}
          className="rounded-lg border border-[#E4E2D8] bg-white p-5 text-left transition-colors hover:border-[#0F401D]"
        >
          <p className="text-xs font-medium text-[#5B665F]">My Content</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#141D17]">
            {contents.length}
          </p>
          <p className="mt-2 text-xs text-[#424E46]">
            {contents.filter((c) => Boolean(c.googleDocUrl)).length} with document links
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ideas')}
          className="rounded-lg border border-[#E4E2D8] bg-white p-5 text-left transition-colors hover:border-[#C48F14]"
        >
          <p className="text-xs font-medium text-[#5B665F]">My Submitted Ideas</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#9A6B06]">
            {myIdeas.length}
          </p>
          <p className="mt-2 text-xs text-[#424E46]">
            {
              myIdeas.filter((i) => i.status === 'Approved for Planning').length
            }{' '}
            approved for planning
          </p>
        </button>
      </div>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* My Upcoming Activities */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3.5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                My Upcoming Activities
              </h2>
              <p className="text-xs text-[#5B665F]">
                Tasks, meetings, content deadlines, and scheduled releases
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline whitespace-nowrap"
            >
              <span>Calendar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {upcomingCombined.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-[#5B665F]">
                No upcoming activities or deadlines scheduled yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="mt-3 text-xs font-medium text-[#0F401D] underline underline-offset-2"
              >
                Schedule an activity in Content Calendar
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2]">
              {upcomingCombined.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#5B665F]">
                      {item.kind} · {item.detail}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.section)}
                      className="mt-0.5 text-left text-sm font-medium text-[#141D17] hover:text-[#0F401D]"
                    >
                      {item.title}
                    </button>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs tabular-nums text-[#141D17]">
                    <p>{item.date}</p>
                    <p className="text-[11px] text-[#5B665F]">{item.time}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* My Recent Tasks */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3.5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                My Recent Tasks
              </h2>
              <p className="text-xs text-[#5B665F]">
                Assigned responsibilities and current progress
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline whitespace-nowrap"
            >
              <span>All Tasks</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentTasks.length === 0 ? (
            <div className="py-10 text-center">
              <CheckSquare className="mx-auto h-6 w-6 text-[#9B9E9F]" />
              <p className="mt-2 text-sm text-[#5B665F]">
                No tasks have been assigned to you yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="mt-2 text-xs font-medium text-[#0F401D] underline underline-offset-2"
              >
                Open My Tasks
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2]">
              {recentTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-start justify-between gap-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#141D17]">
                      {task.title}
                    </p>
                    <p className="mt-1 text-xs text-[#5B665F]">
                      <span>{task.priority} Priority</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">
                        Due {task.deadline}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold whitespace-nowrap ${
                      task.status === 'Completed'
                        ? 'text-[#0F401D]'
                        : task.status === 'For Review'
                        ? 'text-[#9A6B06]'
                        : 'text-[#6B1422]'
                    }`}
                  >
                    {task.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Content */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3.5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Recent Content
              </h2>
              <p className="text-xs text-[#5B665F]">
                Your latest content materials and editorial progress
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('content')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline whitespace-nowrap"
            >
              <span>My Content</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentContents.length === 0 ? (
            <div className="py-10 text-center">
              <FileText className="mx-auto h-6 w-6 text-[#9B9E9F]" />
              <p className="mt-2 text-sm text-[#5B665F]">
                You haven&apos;t created any content materials yet.
              </p>
              <button
                type="button"
                onClick={onQuickCreateContent}
                className="mt-2 text-xs font-medium text-[#0F401D] underline underline-offset-2"
              >
                Create your first content entry
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2]">
              {recentContents.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#141D17]">
                      {entry.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5B665F]">
                      {entry.category} ·{' '}
                      <span className="font-medium text-[#141D17]">
                        {entry.status}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 text-xs">
                    {entry.googleDocUrl && (
                      <a
                        href={entry.googleDocUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#0F401D] hover:underline whitespace-nowrap"
                      >
                        <span>Google Doc</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {entry.driveAssets.length > 0 && (
                      <a
                        href={entry.driveAssets[0].url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#6B1422] hover:underline whitespace-nowrap"
                      >
                        <span>Assets ({entry.driveAssets.length})</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Ideas */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3.5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Recent Ideas
              </h2>
              <p className="text-xs text-[#5B665F]">
                Your latest brainstormed concepts and review progress
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ideas')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline whitespace-nowrap"
            >
              <span>Ideas List</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentIdeas.length === 0 ? (
            <div className="py-10 text-center">
              <Lightbulb className="mx-auto h-6 w-6 text-[#9B9E9F]" />
              <p className="mt-2 text-sm text-[#5B665F]">
                Share your first idea with the CAS Social Media Team.
              </p>
              <button
                type="button"
                onClick={onQuickSubmitIdea}
                className="mt-2 text-xs font-medium text-[#0F401D] underline underline-offset-2"
              >
                Submit an Idea
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2]">
              {recentIdeas.map((idea) => (
                <div
                  key={idea.id}
                  className="flex items-start justify-between gap-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#141D17]">
                      {idea.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5B665F]">
                      {idea.suggestedCategory} ·{' '}
                      <span className="font-mono tabular-nums">
                        {idea.dateSubmitted}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold whitespace-nowrap ${
                      idea.status === 'Approved for Planning' ||
                      idea.status === 'Converted to Content'
                        ? 'text-[#0F401D]'
                        : idea.status === 'Shortlisted'
                        ? 'text-[#9A6B06]'
                        : 'text-[#424E46]'
                    }`}
                  >
                    {idea.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
