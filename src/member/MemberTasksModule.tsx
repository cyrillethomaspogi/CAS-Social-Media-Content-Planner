import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  FileText,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { UserProfile } from '../services/firebaseClient';
import {
  ContentEntryDoc,
  createSelfTask,
  MemberTaskDoc,
  MemberTaskStatus,
  TaskPriorityLevel,
  todayISODate,
  updateMemberTaskStatus,
} from '../services/memberFirestore';

interface MemberTasksModuleProps {
  profile: UserProfile;
  tasks: MemberTaskDoc[];
  contents: ContentEntryDoc[];
  onOpenLinkedContent: (contentId: string) => void;
}

type TaskFilter = 'All' | MemberTaskStatus;

const TASK_FILTERS: TaskFilter[] = [
  'All',
  'Assigned',
  'In Progress',
  'For Review',
  'Completed',
];

const TASK_STATUSES: MemberTaskStatus[] = [
  'Assigned',
  'In Progress',
  'For Review',
  'Completed',
];

export const MemberTasksModule: React.FC<MemberTasksModuleProps> = ({
  profile,
  tasks,
  contents,
  onOpenLinkedContent,
}) => {
  const [filter, setFilter] = useState<TaskFilter>('All');
  const [showAddForm, setShowAddForm] = useState(false);

  // Self-task creation form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState(todayISODate());
  const [priority, setPriority] = useState<TaskPriorityLevel>('Standard');
  const [linkedContentId, setLinkedContentId] = useState('');
  const [creating, setCreating] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const today = todayISODate();

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => (filter === 'All' ? true : t.status === filter));
  }, [tasks, filter]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (title.trim().length < 2) {
      setErrorMsg('Task Title must be at least 2 characters.');
      return;
    }

    setCreating(true);
    try {
      await createSelfTask(profile, {
        title,
        description,
        deadline,
        priority,
        linkedContentId,
      });
      setTitle('');
      setDescription('');
      setDeadline(todayISODate());
      setPriority('Standard');
      setLinkedContentId('');
      setShowAddForm(false);
      setSuccessMsg('Personal production task added.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create task.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (
    task: MemberTaskDoc,
    nextStatus: MemberTaskStatus
  ) => {
    if (task.status === 'Completed' || task.status === nextStatus) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setUpdatingTaskId(task.id);

    try {
      await updateMemberTaskStatus(task.id, nextStatus);
      setSuccessMsg(`Updated "${task.title}" to ${nextStatus}.`);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update task status.'
      );
    } finally {
      setUpdatingTaskId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            My Tasks
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Track assigned responsibilities, deadlines, priority levels, and completion progress.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm((v) => !v);
            setErrorMsg(null);
            setSuccessMsg(null);
          }}
          className="inline-flex min-h-[42px] items-center gap-1.5 self-start whitespace-nowrap rounded-md border border-[#0F401D] bg-white px-4 py-2 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3]"
        >
          {showAddForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Add Self-Task</span>
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleCreateTask}
          className="space-y-4 rounded-lg border border-[#D5DED6] bg-white p-6"
        >
          <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
            New Self-Assigned Task
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#141D17]">
                Task Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Draft carousel copy for CAS Recognition Day"
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriorityLevel)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
              >
                <option value="Standard">Standard</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deliverables, formatting reminders, or notes..."
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Deadline
              </label>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Link to My Content (Optional)
              </label>
              <select
                value={linkedContentId}
                onChange={(e) => setLinkedContentId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
              >
                <option value="">None</option>
                {contents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F401D] px-5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
            >
              {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Task</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {TASK_FILTERS.map((status) => {
          const count =
            status === 'All'
              ? tasks.length
              : tasks.filter((t) => t.status === status).length;
          const active = filter === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#0F401D] bg-[#0F401D] text-white'
                  : 'border-[#E4E2D8] bg-white text-[#424E46] hover:bg-[#F3F2EC]'
              }`}
            >
              {status}{' '}
              <span className="ml-1 font-mono tabular-nums opacity-80">
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-lg border border-[#E4E2D8] bg-white p-10 text-center">
          <CheckSquare className="mx-auto h-7 w-7 text-[#9B9E9F]" />
          <p className="mt-2 text-sm font-medium text-[#141D17]">
            No tasks in {filter}
          </p>
          <p className="mt-1 text-xs text-[#5B665F]">
            Assigned tasks from your Team Head or personal planning tasks will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const isOverdue =
              task.status !== 'Completed' && task.deadline < today;
            const isDone = task.status === 'Completed';
            const linkedContent = task.linkedContentId
              ? contents.find((c) => c.id === task.linkedContentId)
              : null;

            return (
              <div
                key={task.id}
                className="rounded-lg border border-[#E4E2D8] bg-white p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span
                        className={`font-semibold ${
                          task.priority === 'Urgent'
                            ? 'text-[#6B1422]'
                            : task.priority === 'High'
                            ? 'text-[#9A6B06]'
                            : 'text-[#0F401D]'
                        }`}
                      >
                        {task.priority} Priority
                      </span>
                      <span className="text-[#C4C2B7]" aria-hidden="true">
                        |
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          isOverdue
                            ? 'font-semibold text-[#6B1422]'
                            : 'text-[#424E46]'
                        }`}
                      >
                        Due {task.deadline}
                        {isOverdue ? ' (Past Deadline)' : ''}
                      </span>
                      <span className="text-[#C4C2B7]" aria-hidden="true">
                        |
                      </span>
                      <span className="text-[#5B665F]">
                        Assigned by {task.assignedByName}
                      </span>
                    </div>

                    <h3 className="font-editorial text-lg font-semibold text-[#141D17]">
                      {task.title}
                    </h3>

                    {task.description && (
                      <p className="text-xs leading-relaxed text-[#424E46]">
                        {task.description}
                      </p>
                    )}

                    {linkedContent && (
                      <button
                        type="button"
                        onClick={() => onOpenLinkedContent(linkedContent.id)}
                        className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-[#0F401D] hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Open Content: {linkedContent.title}</span>
                      </button>
                    )}
                  </div>

                  {/* Progress Controls */}
                  <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
                    <span className="text-[11px] font-medium text-[#5B665F]">
                      Current Status
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {TASK_STATUSES.map((statusOption) => {
                        const selected = task.status === statusOption;
                        return (
                          <button
                            key={statusOption}
                            type="button"
                            disabled={
                              isDone || updatingTaskId === task.id
                            }
                            onClick={() =>
                              void handleStatusChange(task, statusOption)
                            }
                            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                              selected
                                ? statusOption === 'Completed'
                                  ? 'border-[#0F401D] bg-[#0F401D] text-white'
                                  : statusOption === 'For Review'
                                  ? 'border-[#C48F14] bg-[#FCF7E8] text-[#6F4D02]'
                                  : 'border-[#6B1422] bg-[#6B1422] text-white'
                                : 'border-[#E4E2D8] bg-[#FAF9F5] text-[#424E46] hover:bg-[#ECEBE3] disabled:opacity-50'
                            }`}
                          >
                            {statusOption}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
