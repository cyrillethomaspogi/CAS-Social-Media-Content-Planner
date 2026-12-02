import React from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Send,
} from 'lucide-react';
import { useWorkspace } from '../store/useWorkspaceStore';
import { ResilientImage } from '../components/ResilientImage';

interface DashboardModuleProps {
  onOpenActivityModal: () => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  onOpenActivityModal,
}) => {
  const {
    currentUser,
    currentRole,
    activities,
    contents,
    tasks,
    logs,
    members,
    settings,
    setActiveModule,
    toggleActivityCompleted,
  } = useWorkspace();

  const isTeamHead = currentRole === 'Team Head';

  const getMemberName = (id: string) =>
    members.find((m) => m.id === id)?.name || 'Team Member';

  const upcomingActivities = [...activities]
    .filter((a) => !a.completed)
    .sort((a, b) =>
      `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
    )
    .slice(0, 5);

  const scheduledPosts = contents
    .filter(
      (c) =>
        c.stage === 'Approved' ||
        c.stage === 'Submitted for Review' ||
        c.stage === 'In Production'
    )
    .sort((a, b) => a.targetPublishDate.localeCompare(b.targetPublishDate));

  const pendingApprovals = contents.filter(
    (c) => c.stage === 'Submitted for Review'
  );

  const myTasks = tasks.filter(
    (t) => t.assigneeId === currentUser.id && t.status !== 'Done'
  );
  const allPendingTasks = tasks.filter((t) => t.status !== 'Done');
  const displayedTasks = (isTeamHead ? allPendingTasks : myTasks)
    .slice()
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  const myRevisions = contents.filter(
    (c) => c.ownerId === currentUser.id && c.stage === 'Revision Requested'
  );

  const ongoingProduction = contents.filter(
    (c) => c.stage === 'Drafting' || c.stage === 'In Production' || c.stage === 'Revision Requested'
  );

  const publishedCount = contents.filter(
    (c) => c.stage === 'Published (Manual)'
  ).length;
  const approvedCount = contents.filter((c) => c.stage === 'Approved').length;
  const reviewCount = pendingApprovals.length;
  const totalPipeline = Math.max(contents.length, 1);

  return (
    <div className="space-y-8">
      {/* Editorial Greeting & Role-Adapted Header */}
      <section className="flex flex-col gap-6 border-b border-[#E6E4DD] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#0F401D]">
            {settings.academicTerm} · {currentRole} Workspace
          </p>
          <h1 className="mt-1.5 font-editorial text-3xl font-semibold tracking-tight text-[#181A20] sm:text-4xl">
            {isTeamHead
              ? 'Editorial Operations Overview'
              : `Welcome back, ${currentUser.name.split(' ')[0]}`}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#4A4E5A]">
            {isTeamHead
              ? 'Monitor production progress, review submitted outputs before manual Facebook publication, and coordinate team deadlines across the College of Arts and Sciences.'
              : 'Review your assigned production tasks, upcoming calendar commitments, and revision notes from the CAS Social Media Team.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {isTeamHead ? (
            <button
              type="button"
              onClick={() => setActiveModule('reviews')}
              className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-md border border-[#D5D2CA] bg-white px-4 py-2 text-xs font-medium text-[#181A20] transition-colors hover:bg-[#F3F1EC]"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-[#0F401D]" />
              <span>Review Queue ({pendingApprovals.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveModule('tasks')}
              className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-md border border-[#D5D2CA] bg-white px-4 py-2 text-xs font-medium text-[#181A20] transition-colors hover:bg-[#F3F1EC]"
            >
              <Clock className="h-3.5 w-3.5 text-[#0F401D]" />
              <span>My Tasks ({myTasks.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenActivityModal}
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-md bg-[#181A20] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2E313B]"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Schedule Team Activity</span>
          </button>
        </div>
      </section>

      {/* Primary KPI Strip (4 columns, single-level flat surface) */}
      <section aria-label="Workspace Summary Metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-[#E6E4DD] bg-white p-5">
            <p className="text-xs font-medium text-[#686B74]">
              {isTeamHead ? 'Pending Team Tasks' : 'My Pending Tasks'}
            </p>
            <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#181A20]">
              {isTeamHead ? allPendingTasks.length : myTasks.length}
            </p>
            <p className="mt-1.5 text-xs text-[#686B74]">
              {isTeamHead
                ? `${allPendingTasks.filter((t) => t.priority === 'Urgent').length} urgent priority`
                : `${myTasks.filter((t) => t.status === 'In Progress').length} currently in progress`}
            </p>
          </div>

          <div className="rounded-lg border border-[#E6E4DD] bg-white p-5">
            <p className="text-xs font-medium text-[#686B74]">
              {isTeamHead ? 'Awaiting Approval' : 'Revisions Requested'}
            </p>
            <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#0F401D]">
              {isTeamHead ? pendingApprovals.length : myRevisions.length}
            </p>
            <p className="mt-1.5 text-xs text-[#686B74]">
              {isTeamHead
                ? 'Ready for Team Head sign-off'
                : 'Items requiring caption or visual updates'}
            </p>
          </div>

          <div className="rounded-lg border border-[#E6E4DD] bg-white p-5">
            <p className="text-xs font-medium text-[#686B74]">
              Scheduled Facebook Posts
            </p>
            <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#181A20]">
              {scheduledPosts.length}
            </p>
            <p className="mt-1.5 text-xs text-[#686B74]">
              Manual posting · {approvedCount} approved to publish
            </p>
          </div>

          <div className="rounded-lg border border-[#E6E4DD] bg-white p-5">
            <p className="text-xs font-medium text-[#686B74]">
              Ongoing Production
            </p>
            <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#181A20]">
              {ongoingProduction.length}
            </p>
            <p className="mt-1.5 text-xs text-[#686B74]">
              {publishedCount} published &amp; archived this cycle
            </p>
          </div>
        </div>
      </section>

      {/* Content Production Progress Bar */}
      <section className="rounded-lg border border-[#E6E4DD] bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-editorial text-lg font-semibold text-[#181A20]">
              Content Production Progress
            </h2>
            <p className="text-xs text-[#686B74]">
              Distribution across drafting, review, manual publish readiness, and archive
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('content')}
            className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-[#0F401D] hover:underline whitespace-nowrap"
          >
            <span>Open Content Workspace</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#F2F1EA]">
          <div
            style={{ width: `${(publishedCount / totalPipeline) * 100}%` }}
            className="bg-[#0F401D]"
            title={`Published (Manual): ${publishedCount}`}
          />
          <div
            style={{ width: `${(approvedCount / totalPipeline) * 100}%` }}
            className="bg-[#E5AF28]"
            title={`Approved: ${approvedCount}`}
          />
          <div
            style={{ width: `${(reviewCount / totalPipeline) * 100}%` }}
            className="bg-[#6B1422]"
            title={`Submitted for Review: ${reviewCount}`}
          />
          <div
            style={{
              width: `${(ongoingProduction.length / totalPipeline) * 100}%`,
            }}
            className="bg-[#6A7D6E]"
            title={`In Production: ${ongoingProduction.length}`}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
          <div className="flex items-center justify-between border-t border-[#ECEAE2] pt-2">
            <span className="text-[#424E46]">In Production</span>
            <span className="font-mono font-medium tabular-nums text-[#141D17]">
              {ongoingProduction.length}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-[#ECEAE2] pt-2">
            <span className="text-[#6B1422]">In Review</span>
            <span className="font-mono font-medium tabular-nums text-[#141D17]">
              {reviewCount}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-[#ECEAE2] pt-2">
            <span className="text-[#9A6B06]">Approved (Ready)</span>
            <span className="font-mono font-medium tabular-nums text-[#141D17]">
              {approvedCount}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-[#ECEAE2] pt-2">
            <span className="text-[#0F401D]">Published (Manual)</span>
            <span className="font-mono font-medium tabular-nums text-[#141D17]">
              {publishedCount}
            </span>
          </div>
        </div>
      </section>

      {/* Main Two-Column Operational Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Upcoming Activities + Scheduled Posts */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-lg border border-[#E6E4DD] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-4">
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#181A20]">
                  Upcoming Team Activities
                </h2>
                <p className="text-xs text-[#686B74]">
                  Meetings, shoots, production blocks, and manual publish slots
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('calendar')}
                className="text-xs font-medium text-[#0F401D] hover:underline whitespace-nowrap"
              >
                Full Calendar
              </button>
            </div>

            {upcomingActivities.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#686B74]">
                No upcoming team activities scheduled. Add one to coordinate the team.
              </div>
            ) : (
              <ul className="divide-y divide-[#ECEAE3]">
                {upcomingActivities.map((act) => (
                  <li
                    key={act.id}
                    className="flex items-start justify-between gap-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#181A20]">
                        {act.title}
                      </p>
                      <p className="mt-1 text-xs text-[#686B74]">
                        <span className="font-mono tabular-nums text-[#4A4E5A]">
                          {act.date} · {act.startTime}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{act.type}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{act.locationOrLink}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleActivityCompleted(act.id)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#4A4E5A] transition-colors hover:border-[#1E6B43] hover:text-[#1E6B43] whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Complete</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Scheduled Facebook Publications (Manual Posting) */}
          <section className="rounded-lg border border-[#E6E4DD] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-4">
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#181A20]">
                  Scheduled Facebook Posts
                </h2>
                <p className="text-xs text-[#686B74]">
                  Manual publishing queue — post on CAS Facebook Page, then log link
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('content')}
                className="text-xs font-medium text-[#0F401D] hover:underline whitespace-nowrap"
              >
                Manage All
              </button>
            </div>

            {scheduledPosts.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#686B74]">
                No scheduled Facebook posts yet.
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#ECEAE3]">
                {scheduledPosts.slice(0, 4).map((post) => (
                  <div
                    key={post.id}
                    className="flex items-center gap-4 py-3.5 first:pt-1 last:pb-1"
                  >
                    <div className="h-14 w-20 shrink-0 overflow-hidden rounded-md border border-[#E6E4DD]">
                      <ResilientImage
                        src={post.visualAssetUrl}
                        alt={post.title}
                        title={post.format}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#181A20]">
                        {post.title}
                      </p>
                      <p className="mt-1 text-xs text-[#686B74]">
                        <span className="font-mono tabular-nums text-[#4A4E5A]">
                          {post.targetPublishDate} {post.targetPublishTime}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{post.format}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{getMemberName(post.ownerId)}</span>
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-medium whitespace-nowrap ${
                        post.stage === 'Approved'
                          ? 'text-[#1E6B43]'
                          : post.stage === 'Submitted for Review'
                          ? 'text-[#B45309]'
                          : 'text-[#4A4E5A]'
                      }`}
                    >
                      {post.stage}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right 5 cols: Deadlines/Tasks + Role Action + Recent Activity */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-lg border border-[#E6E4DD] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-4">
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#181A20]">
                  {isTeamHead ? 'Upcoming Deadlines' : 'My Assigned Deadlines'}
                </h2>
                <p className="text-xs text-[#686B74]">
                  {isTeamHead
                    ? 'Active deliverables across all team members'
                    : 'Your active tasks sorted by due date'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('tasks')}
                className="text-xs font-medium text-[#0F401D] hover:underline whitespace-nowrap"
              >
                View Tasks
              </button>
            </div>

            {displayedTasks.length === 0 ? (
              <div className="py-6 text-center text-sm text-[#686B74]">
                All assigned tasks are completed.
              </div>
            ) : (
              <ul className="divide-y divide-[#ECEAE3]">
                {displayedTasks.map((task) => (
                  <li key={task.id} className="py-3 first:pt-4 last:pb-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-[#181A20]">
                        {task.title}
                      </p>
                      <span
                        className={`shrink-0 text-xs font-medium whitespace-nowrap ${
                          task.priority === 'Urgent'
                            ? 'text-[#B91C1C]'
                            : task.priority === 'High'
                            ? 'text-[#B45309]'
                            : 'text-[#686B74]'
                        }`}
                      >
                        {task.priority}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#686B74]">
                      <span className="font-mono tabular-nums text-[#4A4E5A]">
                        Due {task.dueDate}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{getMemberName(task.assigneeId)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{task.status}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {isTeamHead && pendingApprovals.length > 0 && (
            <section className="rounded-lg border border-[#E6E4DD] bg-[#FBF8F3] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#181A20]">
                    Pending Team Head Review
                  </h3>
                  <p className="mt-1 text-xs text-[#4A4E5A]">
                    {pendingApprovals.length} content deliverable
                    {pendingApprovals.length > 1 ? 's' : ''} awaiting final approval.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule('reviews')}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0F401D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
                >
                  <Send className="h-3 w-3" />
                  <span>Review Now</span>
                </button>
              </div>
            </section>
          )}

          {/* Recent Team Activity */}
          <section className="rounded-lg border border-[#E6E4DD] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-4">
              <h2 className="font-editorial text-lg font-semibold text-[#181A20]">
                Recent Team Activity
              </h2>
              <FileText className="h-4 w-4 text-[#686B74]" />
            </div>

            {logs.length === 0 ? (
              <p className="mt-4 py-6 text-center text-xs text-[#686B74]">
                No team activity recorded yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-3.5">
                {logs.slice(0, 6).map((entry) => (
                  <li key={entry.id} className="text-xs leading-relaxed">
                    <span className="font-semibold text-[#181A20]">
                      {getMemberName(entry.actorId)}
                    </span>{' '}
                    <span className="text-[#4A4E5A]">{entry.action}</span>{' '}
                    <span className="font-medium text-[#0F401D]">
                      {entry.target}
                    </span>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#686B74]">
                      {new Date(entry.timestamp).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}{' '}
                      ·{' '}
                      {new Date(entry.timestamp).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
