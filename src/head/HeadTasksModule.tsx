import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Edit3,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { UserProfile } from '../services/firebaseClient';
import {
  MemberTaskStatus,
  TaskPriorityLevel,
  todayISODate,
} from '../services/memberFirestore';
import {
  createHeadTask,
  deleteHeadTask,
  formatFirestoreTimestamp,
  HeadContentEntryDoc,
  HeadTaskDoc,
  ManagedUserProfile,
  updateHeadTask,
} from '../services/teamHeadFirestore';

interface HeadTasksModuleProps {
  profile: UserProfile;
  tasks: HeadTaskDoc[];
  users: ManagedUserProfile[];
  contents: HeadContentEntryDoc[];
  defaultView?: 'kanban' | 'list';
  defaultPriority?: TaskPriorityLevel;
  initialOpenCreate?: boolean;
  onClearInitialOpen?: () => void;
  onOpenContent?: (contentId: string) => void;
}

type TaskColumn = 'To Do' | 'In Progress' | 'For Review' | 'Completed';

const KANBAN_COLUMNS: TaskColumn[] = [
  'To Do',
  'In Progress',
  'For Review',
  'Completed',
];

function mapToColumn(status: MemberTaskStatus | 'To Do'): TaskColumn {
  if (status === 'Assigned' || status === 'To Do') return 'To Do';
  return status;
}

function columnToFirestoreStatus(col: TaskColumn): MemberTaskStatus {
  return col === 'To Do' ? 'Assigned' : col;
}

export const HeadTasksModule: React.FC<HeadTasksModuleProps> = ({
  profile,
  tasks,
  users,
  contents,
  defaultView = 'kanban',
  defaultPriority = 'Standard',
  initialOpenCreate,
  onClearInitialOpen,
  onOpenContent,
}) => {
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>(defaultView);
  const [memberFilter, setMemberFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [deadlineFilter, setDeadlineFilter] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(Boolean(initialOpenCreate));
  const [editingTask, setEditingTask] = useState<HeadTaskDoc | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(todayISODate());
  const [deadline, setDeadline] = useState(todayISODate());
  const [priority, setPriority] = useState<TaskPriorityLevel>(defaultPriority);
  const [statusCol, setStatusCol] = useState<TaskColumn>('To Do');
  const [selectedUids, setSelectedUids] = useState<string[]>([profile.uid]);
  const [linkedContentId, setLinkedContentId] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<HeadTaskDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setViewMode(defaultView);
  }, [defaultView]);

  useEffect(() => {
    if (initialOpenCreate) {
      openCreateModal();
      onClearInitialOpen?.();
    }
  }, [initialOpenCreate]);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setStartDate(todayISODate());
    setDeadline(todayISODate());
    setPriority(defaultPriority);
    setStatusCol('To Do');
    setSelectedUids([profile.uid]);
    setLinkedContentId('');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (task: HeadTaskDoc) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setStartDate(task.startDate || todayISODate());
    setDeadline(task.deadline);
    setPriority(task.priority);
    setStatusCol(mapToColumn(task.status));
    setSelectedUids(
      task.assigneeUids && task.assigneeUids.length > 0
        ? task.assigneeUids
        : [task.assigneeUid]
    );
    setLinkedContentId(task.linkedContentId || '');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const toggleMember = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (title.trim().length < 2) {
      setErrorMsg('Task title must be at least 2 characters.');
      return;
    }
    if (selectedUids.length === 0) {
      setErrorMsg('Assign this task to at least one team member.');
      return;
    }

    const assigneeNames = users
      .filter((u) => selectedUids.includes(u.uid))
      .map((u) => u.fullName);

    setSaving(true);
    try {
      if (editingTask) {
        await updateHeadTask(
          profile,
          editingTask.id,
          {
            title,
            description,
            startDate,
            deadline,
            priority,
            assigneeUids: selectedUids,
            assigneeNames,
            status: columnToFirestoreStatus(statusCol),
            linkedContentId,
          },
          'Updated task details'
        );
      } else {
        await createHeadTask(profile, {
          title,
          description,
          startDate,
          deadline,
          priority,
          assigneeUids: selectedUids,
          assigneeNames,
          status: columnToFirestoreStatus(statusCol),
          linkedContentId,
        });
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveStatus = async (task: HeadTaskDoc, nextCol: TaskColumn) => {
    await updateHeadTask(
      profile,
      task.id,
      { status: columnToFirestoreStatus(nextCol) },
      `Moved task to ${nextCol}`
    );
  };

  const handleToggleArchive = async (task: HeadTaskDoc) => {
    await updateHeadTask(
      profile,
      task.id,
      { archived: !task.archived },
      task.archived ? 'Restored task' : 'Archived task'
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteHeadTask(profile, deleteTarget);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const resolveAssigneeNames = (task: HeadTaskDoc): string => {
    if (task.assigneeNames && task.assigneeNames.length > 0) {
      return task.assigneeNames.join(', ');
    }
    const uids = task.assigneeUids?.length ? task.assigneeUids : [task.assigneeUid];
    const resolved = uids
      .map((uid) => users.find((u) => u.uid === uid)?.fullName)
      .filter(Boolean);
    return resolved.length > 0 ? resolved.join(', ') : task.assignedByName;
  };

  const today = todayISODate();
  const nextWeek = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toISODateLocal(d);
  }, []);

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tasks.filter((t) => {
      if (Boolean(t.archived) !== showArchived) return false;
      if (memberFilter !== 'All') {
        const assignees = t.assigneeUids?.length ? t.assigneeUids : [t.assigneeUid];
        if (!assignees.includes(memberFilter)) return false;
      }
      if (statusFilter !== 'All' && mapToColumn(t.status) !== statusFilter) {
        return false;
      }
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) {
        return false;
      }
      if (deadlineFilter === 'Overdue' && (t.deadline >= today || t.status === 'Completed')) {
        return false;
      }
      if (deadlineFilter === 'This Week' && (t.deadline < today || t.deadline > nextWeek)) {
        return false;
      }
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          resolveAssigneeNames(t).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    tasks,
    showArchived,
    memberFilter,
    statusFilter,
    priorityFilter,
    deadlineFilter,
    searchTerm,
    today,
    nextWeek,
    users,
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Task Management
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Assign tasks to one or multiple CAS team members, monitor deadlines, and track progress across Kanban and List views.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#D5D4CB] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-medium ${
                viewMode === 'kanban'
                  ? 'bg-[#0F401D] text-white'
                  : 'text-[#424E46] hover:text-[#141D17]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-medium ${
                viewMode === 'list'
                  ? 'bg-[#0F401D] text-white'
                  : 'text-[#424E46] hover:text-[#141D17]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Task</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#5B665F]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search tasks or assignees..."
            className="w-full rounded-md border border-[#D5D4CB] py-2 pr-3 pl-9 text-xs text-[#141D17]"
          />
        </div>

        <select
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
          className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs text-[#141D17]"
        >
          <option value="All">All Members</option>
          {users.map((u) => (
            <option key={u.uid} value={u.uid}>
              {u.fullName}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs text-[#141D17]"
        >
          <option value="All">All Statuses</option>
          {KANBAN_COLUMNS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs text-[#141D17]"
        >
          <option value="All">All Priorities</option>
          <option value="Urgent">Urgent</option>
          <option value="High">High</option>
          <option value="Standard">Standard</option>
        </select>

        <div className="flex items-center gap-2">
          <select
            value={deadlineFilter}
            onChange={(e) => setDeadlineFilter(e.target.value)}
            className="w-full rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs text-[#141D17]"
          >
            <option value="All">Any Deadline</option>
            <option value="Overdue">Overdue</option>
            <option value="This Week">Due Next 7 Days</option>
          </select>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            title="Toggle archived tasks"
            className={`shrink-0 rounded-md border px-2.5 py-2 text-xs font-medium ${
              showArchived
                ? 'border-[#6B1422] bg-[#FDF4F4] text-[#6B1422]'
                : 'border-[#D5D4CB] bg-white text-[#424E46]'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* KANBAN BOARD */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {KANBAN_COLUMNS.map((column) => {
            const colTasks = filteredTasks.filter(
              (t) => mapToColumn(t.status) === column
            );
            return (
              <div
                key={column}
                className="flex min-h-[340px] flex-col rounded-lg border border-[#E4E2D8] bg-[#F3F2EC]/70 p-3.5"
              >
                <div className="mb-3 flex items-center justify-between border-b border-[#E4E2D8] pb-2">
                  <span className="text-xs font-semibold text-[#141D17]">
                    {column}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#0F401D]">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <p className="py-10 text-center text-[11px] text-[#8D948F]">
                      No tasks
                    </p>
                  ) : (
                    colTasks.map((task) => {
                      const isOverdue =
                        task.deadline < today && task.status !== 'Completed';
                      return (
                        <div
                          key={task.id}
                          className="rounded-md border border-[#E4E2D8] bg-white p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-[#141D17]">
                              {task.title}
                            </p>
                            <span
                              className={`shrink-0 text-[10px] font-semibold ${
                                task.priority === 'Urgent'
                                  ? 'text-[#6B1422]'
                                  : task.priority === 'High'
                                  ? 'text-[#9A6B06]'
                                  : 'text-[#5B665F]'
                              }`}
                            >
                              {task.priority}
                            </span>
                          </div>

                          {task.description && (
                            <p className="line-clamp-2 text-[11px] leading-relaxed text-[#424E46]">
                              {task.description}
                            </p>
                          )}

                          <div className="space-y-1 text-[11px] text-[#5B665F]">
                            <p className="truncate">
                              <strong className="font-medium text-[#141D17]">
                                Assigned:
                              </strong>{' '}
                              {resolveAssigneeNames(task)}
                            </p>
                            <p className="font-mono tabular-nums">
                              {task.startDate ? `${task.startDate} → ` : 'Due '}
                              <span
                                className={
                                  isOverdue
                                    ? 'font-semibold text-[#6B1422]'
                                    : ''
                                }
                              >
                                {task.deadline}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#ECEAE2] pt-2">
                            <select
                              value={column}
                              onChange={(e) =>
                                void handleMoveStatus(
                                  task,
                                  e.target.value as TaskColumn
                                )
                              }
                              aria-label="Move task status"
                              className="rounded border border-[#D5D4CB] bg-[#FAF9F5] px-2 py-1 text-[11px] text-[#141D17]"
                            >
                              {KANBAN_COLUMNS.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-1">
                              {task.linkedContentId && onOpenContent && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenContent(task.linkedContentId)
                                  }
                                  className="rounded border border-[#C7DEC9] px-1.5 py-1 text-[10px] font-medium text-[#0F401D]"
                                >
                                  Content
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(task)}
                                className="rounded p-1 text-[#424E46] hover:bg-[#F3F2EC]"
                                aria-label="Edit task"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* LIST VIEW */
        <div className="overflow-x-auto rounded-lg border border-[#E4E2D8] bg-white">
          {filteredTasks.length === 0 ? (
            <div className="p-10 text-center">
              <ClipboardList className="mx-auto h-7 w-7 text-[#9B9E9F]" />
              <p className="mt-2 text-sm font-medium text-[#141D17]">
                No tasks match the selected filters
              </p>
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E2D8] bg-[#F3F2EC] text-[#424E46]">
                  <th className="px-4 py-3 font-semibold">Task</th>
                  <th className="px-4 py-3 font-semibold">Assigned Member(s)</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Start / Deadline</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Created / Updated</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE2]">
                {filteredTasks.map((task) => {
                  const col = mapToColumn(task.status);
                  return (
                    <tr key={task.id} className="hover:bg-[#FAF9F5]">
                      <td className="max-w-xs px-4 py-3">
                        <p className="font-semibold text-[#141D17]">
                          {task.title}
                        </p>
                        {task.description && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[#5B665F]">
                            {task.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#424E46]">
                        {resolveAssigneeNames(task)}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        <span
                          className={
                            task.priority === 'Urgent'
                              ? 'text-[#6B1422]'
                              : task.priority === 'High'
                              ? 'text-[#9A6B06]'
                              : 'text-[#424E46]'
                          }
                        >
                          {task.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#424E46]">
                        {task.startDate ? `${task.startDate} → ` : ''}
                        {task.deadline}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={col}
                          onChange={(e) =>
                            void handleMoveStatus(
                              task,
                              e.target.value as TaskColumn
                            )
                          }
                          className="rounded border border-[#D5D4CB] bg-white px-2 py-1 text-xs"
                        >
                          {KANBAN_COLUMNS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] tabular-nums text-[#5B665F]">
                        {formatFirestoreTimestamp(task.createdAt)} /{' '}
                        {formatFirestoreTimestamp(task.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {col !== 'Completed' && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleMoveStatus(task, 'Completed')
                              }
                              className="rounded border border-[#C7DEC9] p-1.5 text-[#0F401D] hover:bg-[#F2F7F3]"
                              title="Mark Completed"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(task)}
                            className="rounded border border-[#D5D4CB] p-1.5 text-[#424E46] hover:bg-[#F3F2EC]"
                            title="Edit Task"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleArchive(task)}
                            className="rounded border border-[#D5D4CB] p-1.5 text-[#424E46] hover:bg-[#F3F2EC]"
                            title={task.archived ? 'Restore' : 'Archive'}
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(task)}
                            className="rounded border border-[#E6C4C8] p-1.5 text-[#6B1422] hover:bg-[#FDF4F4]"
                            title="Delete Task"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Create / Edit Task Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3">
              <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                {editingTask ? 'Edit Task Assignment' : 'Create & Assign Task'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-[#5B665F] hover:bg-[#F3F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="mt-4 space-y-4">
              {errorMsg && (
                <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Design infographics for CAS Research Fair"
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Description / Deliverables
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Assign Member(s) — click to select one or multiple
                </label>
                <div className="mt-1.5 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-2.5">
                  {users.map((u) => {
                    const active = selectedUids.includes(u.uid);
                    return (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => toggleMember(u.uid)}
                        className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#0F401D] bg-[#0F401D] text-white'
                            : 'border-[#D5D4CB] bg-white text-[#424E46]'
                        }`}
                      >
                        {u.fullName}
                        {u.role === 'owner'
                          ? ' (Owner)'
                          : u.role === 'team_head'
                          ? ' (Head)'
                          : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Deadline
                  </label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as TaskPriorityLevel)
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    <option value="Standard">Standard</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Status
                  </label>
                  <select
                    value={statusCol}
                    onChange={(e) => setStatusCol(e.target.value as TaskColumn)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    {KANBAN_COLUMNS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Linked Content
                  </label>
                  <select
                    value={linkedContentId}
                    onChange={(e) => setLinkedContentId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    <option value="">None</option>
                    {contents
                      .filter((c) => !c.archived)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE2] pt-4">
                {editingTask ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void handleToggleArchive(editingTask);
                        setModalOpen(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs font-medium text-[#424E46] hover:bg-[#F3F2EC]"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>{editingTask.archived ? 'Restore' : 'Archive'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        setDeleteTarget(editingTask);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E6C4C8] px-3 py-1.5 text-xs font-medium text-[#6B1422] hover:bg-[#FDF4F4]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{editingTask ? 'Save Task' : 'Assign Task'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete task permanently?"
        description={`Delete "${deleteTarget?.title || ''}"? This cannot be undone.`}
        confirmLabel="Delete Task"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

function toISODateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
