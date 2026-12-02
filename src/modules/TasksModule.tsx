import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { Priority, TaskStatus } from '../types';
import { useWorkspace } from '../store/useWorkspaceStore';

const STATUSES: TaskStatus[] = ['To Do', 'In Progress', 'In Review', 'Done'];
const PRIORITIES: Priority[] = ['Standard', 'High', 'Urgent'];

export const TasksModule: React.FC = () => {
  const {
    tasks,
    members,
    categories,
    currentUser,
    currentRole,
    addTask,
    updateTaskStatus,
    updateTask,
    deleteTask,
  } = useWorkspace();

  const isTeamHead = currentRole === 'Team Head';
  const [scope, setScope] = useState<'ALL' | 'MINE'>(
    isTeamHead ? 'ALL' : 'MINE'
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [draft, setDraft] = useState({
    title: '',
    description: '',
    assigneeId: currentUser.id,
    dueDate: '2026-12-06',
    priority: 'Standard' as Priority,
    category: categories[0]?.name || 'Academic Announcements',
  });

  const getMemberName = (id: string) =>
    members.find((m) => m.id === id)?.name || 'Unassigned';

  const visibleTasks = useMemo(() => {
    const q = query.toLowerCase().trim();
    return tasks
      .filter((t) => {
        if (scope === 'MINE' && t.assigneeId !== currentUser.id) return false;
        if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [tasks, scope, statusFilter, query, currentUser.id]);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    addTask({
      title: draft.title.trim(),
      description: draft.description.trim(),
      assigneeId: isTeamHead ? draft.assigneeId : currentUser.id,
      dueDate: draft.dueDate,
      status: 'To Do',
      priority: draft.priority,
      category: draft.category,
    });
    setDraft({ ...draft, title: '', description: '' });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E6E4DD] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#181A20] sm:text-3xl">
            Task Management
          </h1>
          <p className="mt-1 text-sm text-[#4A4E5A]">
            {isTeamHead
              ? 'Assign production deliverables, set team deadlines, and monitor workload across CAS contributors.'
              : 'Track your assigned responsibilities, update progress statuses, and stay ahead of publication deadlines.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 self-start whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isTeamHead ? 'Assign Task' : 'Add Personal Task'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E6E4DD] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md bg-[#F3F1EC] p-1">
            <button
              type="button"
              onClick={() => setScope('ALL')}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                scope === 'ALL'
                  ? 'bg-white text-[#181A20] shadow-xs'
                  : 'text-[#686B74] hover:text-[#181A20]'
              }`}
            >
              All Team Tasks
            </button>
            <button
              type="button"
              onClick={() => setScope('MINE')}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                scope === 'MINE'
                  ? 'bg-white text-[#181A20] shadow-xs'
                  : 'text-[#686B74] hover:text-[#181A20]'
              }`}
            >
              My Tasks
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F3F1EC] p-1">
            {(['ALL', ...STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-[#181A20] shadow-xs'
                    : 'text-[#686B74] hover:text-[#181A20]'
                }`}
              >
                {st === 'ALL' ? 'All Statuses' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#686B74]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tasks..."
            className="w-full rounded-md border border-[#D5D2CA] bg-[#FAF9F6] py-2 pl-9 pr-3 text-xs text-[#181A20]"
          />
        </div>
      </div>

      {/* High-Density Editorial Task Table */}
      <div className="overflow-x-auto rounded-lg border border-[#E6E4DD] bg-white">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E6E4DD] bg-[#F5F3EE] text-xs font-semibold text-[#4A4E5A]">
              <th className="px-4 py-3">Task &amp; Category</th>
              <th className="px-4 py-3">Assignee</th>
              <th className="px-4 py-3">Due Date</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Status</th>
              {isTeamHead && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEAE3]">
            {visibleTasks.length === 0 ? (
              <tr>
                <td
                  colSpan={isTeamHead ? 6 : 5}
                  className="px-4 py-10 text-center text-sm text-[#686B74]"
                >
                  No tasks match the selected filters.
                </td>
              </tr>
            ) : (
              visibleTasks.map((task) => (
                <tr key={task.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3.5 align-top">
                    <p className="font-medium text-[#181A20]">{task.title}</p>
                    <p className="mt-0.5 text-xs text-[#686B74]">
                      {task.category}
                      {task.description ? ` · ${task.description}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 align-top text-xs text-[#181A20]">
                    {isTeamHead ? (
                      <select
                        aria-label={`Assign ${task.title}`}
                        value={task.assigneeId}
                        onChange={(e) =>
                          updateTask(task.id, { assigneeId: e.target.value })
                        }
                        className="rounded border border-[#E6E4DD] bg-white px-2 py-1 text-xs text-[#181A20]"
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{getMemberName(task.assigneeId)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 align-top font-mono text-xs tabular-nums text-[#4A4E5A] whitespace-nowrap">
                    {task.dueDate}
                  </td>
                  <td className="px-4 py-3.5 align-top text-xs font-medium whitespace-nowrap">
                    <span
                      className={
                        task.priority === 'Urgent'
                          ? 'text-[#B91C1C]'
                          : task.priority === 'High'
                          ? 'text-[#B45309]'
                          : 'text-[#686B74]'
                      }
                    >
                      {task.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 align-top">
                    <select
                      aria-label={`Update status for ${task.title}`}
                      value={task.status}
                      onChange={(e) =>
                        updateTaskStatus(task.id, e.target.value as TaskStatus)
                      }
                      className="rounded border border-[#D5D2CA] bg-white px-2.5 py-1 text-xs font-medium text-[#181A20]"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  {isTeamHead && (
                    <td className="px-4 py-3.5 align-top text-right">
                      <button
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        className="rounded p-1.5 text-[#686B74] hover:bg-[#FDF4F4] hover:text-[#B91C1C]"
                        aria-label={`Delete ${task.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Task Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateTask}
            className="w-full max-w-lg rounded-lg border border-[#E6E4DD] bg-white p-6 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-3">
              <h3 className="font-editorial text-lg font-semibold text-[#181A20]">
                {isTeamHead ? 'Assign Team Task' : 'Add Production Task'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1.5 text-[#686B74] hover:bg-[#F3F1EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Task Title
                </label>
                <input
                  required
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="e.g., Draft caption for Dean’s Colloquium recap"
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Instructions / Deliverable Scope
                </label>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft({ ...draft, description: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {isTeamHead && (
                  <div>
                    <label className="block text-xs font-medium text-[#181A20]">
                      Assign To
                    </label>
                    <select
                      value={draft.assigneeId}
                      onChange={(e) =>
                        setDraft({ ...draft, assigneeId: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.specialization})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Due Date
                  </label>
                  <input
                    required
                    type="date"
                    value={draft.dueDate}
                    onChange={(e) =>
                      setDraft({ ...draft, dueDate: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 font-mono text-xs text-[#181A20]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Priority
                  </label>
                  <select
                    value={draft.priority}
                    onChange={(e) =>
                      setDraft({ ...draft, priority: e.target.value as Priority })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Category
                  </label>
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft({ ...draft, category: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-[#D5D2CA] px-4 py-2 text-xs font-medium text-[#181A20]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
              >
                Create Task
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
