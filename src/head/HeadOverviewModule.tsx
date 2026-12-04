import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  ClipboardPlus,
  FilePlus2,
  Lightbulb,
  Users,
} from 'lucide-react';
import { normalizeTeamRoles, UserProfile } from '../services/firebaseClient';
import { todayISODate } from '../services/memberFirestore';
import {
  ActivityLogDoc,
  formatFirestoreDateTime,
  HeadCalendarActivityDoc,
  HeadContentEntryDoc,
  HeadIdeaDoc,
  HeadTaskDoc,
  ManagedUserProfile,
} from '../services/teamHeadFirestore';
import { HeadNavSection } from './HeadWorkspaceShell';

interface HeadOverviewModuleProps {
  profile: UserProfile;
  greetingMode: 'first' | 'returning';
  users: ManagedUserProfile[];
  tasks: HeadTaskDoc[];
  contents: HeadContentEntryDoc[];
  ideas: HeadIdeaDoc[];
  activities: HeadCalendarActivityDoc[];
  activityLogs: ActivityLogDoc[];
  onNavigate: (section: HeadNavSection) => void;
  onQuickCreateContent: () => void;
  onQuickSubmitIdea: () => void;
  onQuickCreateTask: () => void;
  onQuickAddCalendarActivity: () => void;
}

export const HeadOverviewModule: React.FC<HeadOverviewModuleProps> = ({
  profile,
  greetingMode,
  users,
  tasks,
  contents,
  ideas,
  activities,
  activityLogs,
  onNavigate,
  onQuickCreateContent,
  onQuickSubmitIdea,
  onQuickCreateTask,
  onQuickAddCalendarActivity,
}) => {
  const savedNickname = profile.nickname?.trim() || '';
  const assignedTeamRoles = normalizeTeamRoles(profile.teamRoles);
  const today = todayISODate();

  const teamMembers = useMemo(
    () => users.filter((u) => u.role === 'team_member'),
    [users]
  );
  const activeContents = useMemo(
    () => contents.filter((c) => !c.archived),
    [contents]
  );
  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.archived && t.status !== 'Completed'),
    [tasks]
  );
  const completedTasksCount = useMemo(
    () => tasks.filter((t) => !t.archived && t.status === 'Completed').length,
    [tasks]
  );
  const pendingReviewContents = useMemo(
    () => activeContents.filter((c) => c.status === 'For Review'),
    [activeContents]
  );
  const upcomingActivities = useMemo(
    () =>
      activities
        .filter((a) => !a.completed && a.date >= today)
        .slice(0, 6),
    [activities, today]
  );
  const publishedContents = useMemo(
    () => activeContents.filter((c) => c.status === 'Published'),
    [activeContents]
  );
  const activeIdeas = useMemo(
    () => ideas.filter((i) => i.status !== 'Archived'),
    [ideas]
  );
  const ideasNeedingAttention = useMemo(
    () =>
      activeIdeas.filter(
        (i) => i.status === 'New Idea' || i.status === 'For Discussion'
      ),
    [activeIdeas]
  );
  const overdueOrSoonTasks = useMemo(() => {
    const nextWeekDate = new Date();
    nextWeekDate.setDate(nextWeekDate.getDate() + 7);
    const nextWeekStr = nextWeekDate.toISOString().slice(0, 10);
    return activeTasks.filter((t) => t.deadline <= nextWeekStr).slice(0, 5);
  }, [activeTasks]);

  const pendingCalendarApprovals = useMemo(
    () => activities.filter((a) => a.approvalStatus === 'Pending Review'),
    [activities]
  );

  // Team performance strictly derived from actual Firestore records
  const totalNonArchivedTasks = tasks.filter((t) => !t.archived).length;
  const taskCompletionPct =
    totalNonArchivedTasks > 0
      ? Math.round((completedTasksCount / totalNonArchivedTasks) * 100)
      : 0;

  const totalPublishedReach = publishedContents.reduce(
    (sum, c) => sum + (c.metrics?.reach ?? 0),
    0
  );
  const totalPublishedEngagement = publishedContents.reduce(
    (sum, c) =>
      sum +
      (c.metrics?.reactions ?? 0) +
      (c.metrics?.comments ?? 0) +
      (c.metrics?.shares ?? 0) +
      (c.metrics?.clicks ?? 0),
    0
  );

  const memberContributions = useMemo(() => {
    return users
      .map((u) => {
        const authoredContent = contents.filter((c) => c.ownerUid === u.uid).length;
        const submittedIdeas = ideas.filter((i) => i.authorUid === u.uid).length;
        const doneTasks = tasks.filter(
          (t) =>
            t.status === 'Completed' &&
            (t.assigneeUid === u.uid || (t.assigneeUids || []).includes(u.uid))
        ).length;
        return {
          uid: u.uid,
          name: u.fullName,
          role:
            u.role === 'owner'
              ? 'Owner'
              : u.role === 'team_head'
              ? 'Team Head'
              : 'Member',
          total: authoredContent + submittedIdeas + doneTasks,
          authoredContent,
          submittedIdeas,
          doneTasks,
        };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [users, contents, ideas, tasks]);

  const summaryCards = [
    {
      label: 'Total Team Members',
      value: teamMembers.length,
      sub: `${users.length} total registered accounts`,
      accent: 'text-[#0F401D]',
      target: 'team' as HeadNavSection,
    },
    {
      label: 'Active Tasks',
      value: activeTasks.length,
      sub: `${completedTasksCount} completed`,
      accent: 'text-[#141D17]',
      target: 'tasks' as HeadNavSection,
    },
    {
      label: 'Pending Content Reviews',
      value: pendingReviewContents.length,
      sub: 'Awaiting Team Head approval',
      accent: 'text-[#6B1422]',
      target: 'reviews' as HeadNavSection,
    },
    {
      label: 'Upcoming Activities',
      value: activities.filter((a) => !a.completed && a.date >= today).length,
      sub: 'Scheduled from today forward',
      accent: 'text-[#9A6B06]',
      target: 'calendar' as HeadNavSection,
    },
    {
      label: 'Submitted Ideas',
      value: activeIdeas.length,
      sub: `${ideasNeedingAttention.length} new or for discussion`,
      accent: 'text-[#0F401D]',
      target: 'ideas' as HeadNavSection,
    },
    {
      label: 'Published Content',
      value: publishedContents.length,
      sub: `${activeContents.filter((c) => c.status === 'Approved').length} approved ready to post`,
      accent: 'text-[#0F401D]',
      target: 'analytics' as HeadNavSection,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Greeting & Quick Actions (E) */}
      <div className="flex flex-col gap-5 border-b border-[#E4E2D8] pb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#6B1422]">
              CAS Social Media Team · Administrative Workspace
              {assignedTeamRoles.length > 0
                ? ` · ${assignedTeamRoles.join(', ')}`
                : ''}
            </p>
            <h1 className="mt-1 font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
              {savedNickname
                ? greetingMode === 'first'
                  ? `Welcome, ${savedNickname}!`
                  : `Welcome back, ${savedNickname}!`
                : 'Complete your profile to continue'}
            </h1>
            <p className="mt-1 text-sm text-[#424E46]">
              Here&apos;s an overview of your CAS Social Media Team&apos;s activities and progress.
            </p>
          </div>
        </div>

        {/* E. Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onQuickCreateContent}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Create Content</span>
          </button>

          <button
            type="button"
            onClick={onQuickSubmitIdea}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
          >
            <Lightbulb className="h-3.5 w-3.5 text-[#9A6B06]" />
            <span>Submit an Idea</span>
          </button>

          <button
            type="button"
            onClick={onQuickCreateTask}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
          >
            <ClipboardPlus className="h-3.5 w-3.5 text-[#0F401D]" />
            <span>Create a Task</span>
          </button>

          <button
            type="button"
            onClick={onQuickAddCalendarActivity}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-[#6B1422]" />
            <span>Add Calendar Activity</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reviews')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2 text-xs font-medium text-[#6B1422] hover:bg-[#F9E6E8]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Review Content</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('team')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
          >
            <Users className="h-3.5 w-3.5 text-[#0F401D]" />
            <span>Manage Team Members</span>
          </button>
        </div>
      </div>

      {/* 6 Real-Data Summary Cards */}
      <section
        aria-label="Team Summary Metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        {summaryCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigate(card.target)}
            className="group rounded-lg border border-[#E4E2D8] bg-white p-4 text-left transition-colors hover:border-[#0F401D]"
          >
            <p className="text-[11px] font-semibold tracking-wide text-[#5B665F]">
              {card.label}
            </p>
            <p
              className={`mt-2 font-editorial text-2xl font-semibold tabular-nums ${card.accent}`}
            >
              {card.value}
            </p>
            <p className="mt-1 text-[11px] text-[#5B665F]">{card.sub}</p>
          </button>
        ))}
      </section>

      {/* Main Two-Column Management Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* A. Team Activity Overview */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3.5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Team Activity Overview
              </h2>
              <p className="text-xs text-[#5B665F]">
                Live updates across ideas, content entries, tasks, and reviews.
              </p>
            </div>
          </div>

          {activityLogs.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5B665F]">
              No team activity has been recorded yet. Create tasks, ideas, or content to populate the live feed.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2]">
              {activityLogs.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#141D17]">
                      {log.actorName}{' '}
                      <span className="font-normal text-[#424E46]">
                        · {log.action}
                      </span>
                    </p>
                    {log.targetTitle && (
                      <p className="mt-0.5 truncate text-xs text-[#0F401D]">
                        {log.targetTitle}
                      </p>
                    )}
                    {log.details && (
                      <p className="mt-0.5 text-[11px] text-[#5B665F]">
                        {log.details}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#5B665F]">
                    {formatFirestoreDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* B. Pending Actions */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3.5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Pending Actions
              </h2>
              <p className="text-xs text-[#5B665F]">
                Items requiring Team Head review, planning, or deadline oversight.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reviews')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
            >
              <span>Review Queue</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {pendingReviewContents.length === 0 &&
            ideasNeedingAttention.length === 0 &&
            overdueOrSoonTasks.length === 0 &&
            pendingCalendarApprovals.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#5B665F]">
                No pending actions right now. All reviews and schedules are up to date.
              </p>
            ) : (
              <>
                {pendingReviewContents.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate('reviews')}
                    className="flex w-full items-center justify-between gap-3 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-left hover:border-[#6B1422]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#141D17]">
                        Content Review: {item.title}
                      </p>
                      <p className="text-[11px] text-[#6B1422]">
                        Submitted by {item.ownerName} · {item.category}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-[#6B1422]">
                      Review
                    </span>
                  </button>
                ))}

                {pendingCalendarApprovals.slice(0, 2).map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onNavigate('calendar')}
                    className="flex w-full items-center justify-between gap-3 rounded-md border border-[#E7D8B0] bg-[#FCF7E8] px-3.5 py-2.5 text-left hover:border-[#C48F14]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#141D17]">
                        Schedule Approval: {act.title}
                      </p>
                      <p className="text-[11px] text-[#6F4D02]">
                        {act.date} · Proposed by {act.createdByName}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-[#6F4D02]">
                      Approve
                    </span>
                  </button>
                ))}

                {ideasNeedingAttention.slice(0, 2).map((idea) => (
                  <button
                    key={idea.id}
                    type="button"
                    onClick={() => onNavigate('ideas')}
                    className="flex w-full items-center justify-between gap-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] px-3.5 py-2.5 text-left hover:border-[#0F401D]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#141D17]">
                        Idea ({idea.status}): {idea.title}
                      </p>
                      <p className="text-[11px] text-[#5B665F]">
                        By {idea.authorName} · {idea.suggestedCategory}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] font-medium text-[#0F401D]">
                      Evaluate
                    </span>
                  </button>
                ))}

                {overdueOrSoonTasks.slice(0, 2).map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onNavigate('tasks')}
                    className="flex w-full items-center justify-between gap-3 rounded-md border border-[#E4E2D8] bg-white px-3.5 py-2.5 text-left hover:border-[#0F401D]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#141D17]">
                        Task Due {task.deadline}: {task.title}
                      </p>
                      <p className="text-[11px] text-[#5B665F]">
                        {(task.assigneeNames || [task.assigneeUid]).join(', ')} ·{' '}
                        {task.status}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-medium text-[#6B1422]">
                      {task.priority}
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        </section>

        {/* C. Upcoming Schedule */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3.5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Upcoming Schedule
              </h2>
              <p className="text-xs text-[#5B665F]">
                Publication targets, deadlines, meetings, and team activities.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
            >
              <span>Full Calendar</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {upcomingActivities.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5B665F]">
              No upcoming calendar activities scheduled.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2]">
              {upcomingActivities.map((act) => (
                <div
                  key={act.id}
                  className="flex items-start justify-between gap-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#141D17]">
                      {act.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5B665F]">
                      {act.activityKind} · {act.category}
                      {act.assigneeNames ? ` · ${act.assigneeNames}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-xs font-semibold tabular-nums text-[#0F401D]">
                      {act.date}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-[#5B665F]">
                      {act.startTime} – {act.endTime}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* D. Team Performance */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3.5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Team Performance
              </h2>
              <p className="text-xs text-[#5B665F]">
                Live summary from Firestore task, content, and manual Facebook records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
            >
              <span>Analytics</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Task Completion</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#0F401D]">
                {taskCompletionPct}%
              </p>
            </div>
            <div className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Active Content</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#141D17]">
                {activeContents.length}
              </p>
            </div>
            <div className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Published Reach</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#0F401D]">
                {totalPublishedReach.toLocaleString()}
              </p>
            </div>
            <div className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Post Engagements</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#6B1422]">
                {totalPublishedEngagement.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <p className="mb-2 text-xs font-semibold text-[#141D17]">
              Member Contributions
            </p>
            {memberContributions.length === 0 ? (
              <p className="text-xs text-[#5B665F]">
                No registered team accounts yet.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEAE2] border-t border-[#ECEAE2]">
                {memberContributions.map((m) => (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#141D17]">
                        {m.name}
                      </p>
                      <p className="text-[11px] text-[#5B665F]">{m.role}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] tabular-nums text-[#424E46]">
                      <span>{m.authoredContent} content</span>
                      <span>{m.doneTasks} tasks</span>
                      <span>{m.submittedIdeas} ideas</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
