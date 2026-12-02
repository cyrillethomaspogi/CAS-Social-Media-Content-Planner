import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { UserProfile } from '../services/firebaseClient';
import { todayISODate } from '../services/memberFirestore';
import {
  createHeadCalendarActivity,
  deleteHeadCalendarActivity,
  HeadCalendarActivityDoc,
  HeadCalendarActivityKind,
  HeadContentEntryDoc,
  ManagedUserProfile,
  TEAM_HEAD_CALENDAR_KINDS,
  updateHeadCalendarActivity,
} from '../services/teamHeadFirestore';

interface HeadCalendarModuleProps {
  profile: UserProfile;
  activities: HeadCalendarActivityDoc[];
  users: ManagedUserProfile[];
  contents: HeadContentEntryDoc[];
  categoryNames: string[];
  defaultView?: 'month' | 'week' | 'day';
  initialOpenCreate?: boolean;
  onClearInitialOpen?: () => void;
}

type CalendarViewMode = 'month' | 'week' | 'day';

const KIND_ACCENTS: Record<string, string> = {
  'Content Publication': 'border-[#0F401D] bg-[#E6ECE5] text-[#0F401D]',
  'Publication Schedule': 'border-[#0F401D] bg-[#E6ECE5] text-[#0F401D]',
  'Content Review': 'border-[#6B1422] bg-[#FDF4F4] text-[#6B1422]',
  'Content Submission': 'border-[#6B1422] bg-[#FDF4F4] text-[#6B1422]',
  'Activity Deadline': 'border-[#6B1422] bg-[#FDF4F4] text-[#6B1422]',
  Brainstorming: 'border-[#C48F14] bg-[#FCF7E8] text-[#6F4D02]',
  'Content Planning': 'border-[#C48F14] bg-[#FCF7E8] text-[#6F4D02]',
  'Team Meeting': 'border-[#C48F14] bg-[#FCF7E8] text-[#6F4D02]',
  'Event Coverage': 'border-[#0F401D] bg-[#F2F7F3] text-[#0F401D]',
};

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const HeadCalendarModule: React.FC<HeadCalendarModuleProps> = ({
  profile,
  activities,
  users,
  contents,
  categoryNames,
  defaultView = 'month',
  initialOpenCreate,
  onClearInitialOpen,
}) => {
  const [viewMode, setViewMode] = useState<CalendarViewMode>(defaultView);
  const [anchorDate, setAnchorDate] = useState<string>(todayISODate());
  const [filterKind, setFilterKind] = useState<string>('All');
  const [filterCategory, setFilterCategory] = useState<string>('All');

  // Modal state for Create / Edit
  const [modalOpen, setModalOpen] = useState(Boolean(initialOpenCreate));
  const [editingActivity, setEditingActivity] =
    useState<HeadCalendarActivityDoc | null>(null);
  const [title, setTitle] = useState('');
  const [activityKind, setActivityKind] =
    useState<HeadCalendarActivityKind>('Content Publication');
  const [date, setDate] = useState(todayISODate());
  const [deadlineDate, setDeadlineDate] = useState('');
  const [actualPublishDate, setActualPublishDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [category, setCategory] = useState(categoryNames[0] || 'Academic Announcements');
  const [locationOrLink, setLocationOrLink] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedAssigneeUids, setSelectedAssigneeUids] = useState<string[]>([
    profile.uid,
  ]);
  const [linkedContentId, setLinkedContentId] = useState('');
  const [approvalStatus, setApprovalStatus] = useState<
    'Scheduled' | 'Pending Review' | 'Approved'
  >('Approved');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<HeadCalendarActivityDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setViewMode(defaultView);
  }, [defaultView]);

  useEffect(() => {
    if (initialOpenCreate) {
      openCreateModal(anchorDate);
      onClearInitialOpen?.();
    }
  }, [initialOpenCreate]);

  const openCreateModal = (prefillDate?: string) => {
    setEditingActivity(null);
    setTitle('');
    setActivityKind('Content Publication');
    setDate(prefillDate || anchorDate || todayISODate());
    setDeadlineDate('');
    setActualPublishDate('');
    setStartTime('09:00');
    setEndTime('10:00');
    setCategory(categoryNames[0] || 'Academic Announcements');
    setLocationOrLink('');
    setNotes('');
    setSelectedAssigneeUids([profile.uid]);
    setLinkedContentId('');
    setApprovalStatus('Approved');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (act: HeadCalendarActivityDoc) => {
    setEditingActivity(act);
    setTitle(act.title);
    setActivityKind(act.activityKind);
    setDate(act.date);
    setDeadlineDate(act.deadlineDate || '');
    setActualPublishDate(act.actualPublishDate || '');
    setStartTime(act.startTime);
    setEndTime(act.endTime);
    setCategory(act.category);
    setLocationOrLink(act.locationOrLink || '');
    setNotes(act.notes || '');
    setSelectedAssigneeUids(
      act.assigneeUids && act.assigneeUids.length > 0
        ? act.assigneeUids
        : [act.createdByUid]
    );
    setLinkedContentId(act.linkedContentId || '');
    setApprovalStatus(act.approvalStatus);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const toggleAssignee = (uid: string) => {
    setSelectedAssigneeUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (title.trim().length < 2) {
      setErrorMsg('Activity title must be at least 2 characters.');
      return;
    }

    const assigneeNames = users
      .filter((u) => selectedAssigneeUids.includes(u.uid))
      .map((u) => u.fullName)
      .join(', ');

    setSaving(true);
    try {
      if (editingActivity) {
        await updateHeadCalendarActivity(profile, editingActivity.id, {
          title,
          activityKind,
          date,
          deadlineDate,
          actualPublishDate,
          startTime,
          endTime,
          category,
          locationOrLink,
          notes,
          assigneeNames: assigneeNames || editingActivity.assigneeNames,
          assigneeUids: selectedAssigneeUids,
          linkedContentId,
          approvalStatus,
        });
      } else {
        await createHeadCalendarActivity(profile, {
          title,
          activityKind,
          date,
          deadlineDate,
          actualPublishDate,
          startTime,
          endTime,
          category,
          locationOrLink,
          notes,
          assigneeNames: assigneeNames || profile.fullName,
          assigneeUids: selectedAssigneeUids,
          linkedContentId,
          approvalStatus,
        });
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save calendar activity.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCompleted = async (act: HeadCalendarActivityDoc) => {
    try {
      await updateHeadCalendarActivity(profile, act.id, {
        completed: !act.completed,
      });
    } catch {
      // handled silently
    }
  };

  const handleApproveActivity = async (act: HeadCalendarActivityDoc) => {
    try {
      await updateHeadCalendarActivity(profile, act.id, {
        approvalStatus: 'Approved',
      });
    } catch {
      // handled silently
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteHeadCalendarActivity(profile, deleteTarget);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      if (filterKind !== 'All' && a.activityKind !== filterKind) return false;
      if (filterCategory !== 'All' && a.category !== filterCategory)
        return false;
      return true;
    });
  }, [activities, filterKind, filterCategory]);

  const shiftPeriod = (direction: -1 | 1) => {
    const base = parseISODate(anchorDate);
    if (viewMode === 'month') {
      base.setMonth(base.getMonth() + direction);
    } else if (viewMode === 'week') {
      base.setDate(base.getDate() + 7 * direction);
    } else {
      base.setDate(base.getDate() + direction);
    }
    setAnchorDate(toISODate(base));
  };

  // Month Grid Days (Sunday - Saturday)
  const monthGridDays = useMemo(() => {
    const d = parseISODate(anchorDate);
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const startOffset = first.getDay();
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - startOffset);

    const days: { iso: string; inMonth: boolean; dayNum: number }[] = [];
    for (let i = 0; i < 42; i++) {
      const cur = new Date(gridStart);
      cur.setDate(gridStart.getDate() + i);
      days.push({
        iso: toISODate(cur),
        inMonth: cur.getMonth() === d.getMonth(),
        dayNum: cur.getDate(),
      });
    }
    return days;
  }, [anchorDate]);

  // Week Days (Sunday - Saturday around anchorDate)
  const weekDays = useMemo(() => {
    const d = parseISODate(anchorDate);
    const start = new Date(d);
    start.setDate(d.getDate() - d.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const cur = new Date(start);
      cur.setDate(start.getDate() + i);
      return {
        iso: toISODate(cur),
        label: cur.toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
      };
    });
  }, [anchorDate]);

  const anchorLabel = useMemo(() => {
    const d = parseISODate(anchorDate);
    if (viewMode === 'month') {
      return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
    if (viewMode === 'week') {
      return `Week of ${weekDays[0]?.label || anchorDate}`;
    }
    return d.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [anchorDate, viewMode, weekDays]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Content Calendar Management
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Shared CAS Social Media Team schedule distinguishing activity dates, deadlines, and actual Facebook publication dates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex min-h-[42px] items-center gap-1.5 self-start rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Calendar Activity</span>
        </button>
      </div>

      {/* Controls Bar: View Switcher + Date Nav + Filters */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#D5D4CB] bg-[#FAF9F5] p-0.5">
            {(['month', 'week', 'day'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  viewMode === mode
                    ? 'bg-[#0F401D] text-white'
                    : 'text-[#424E46] hover:text-[#141D17]'
                }`}
              >
                {mode === 'month'
                  ? 'Monthly'
                  : mode === 'week'
                  ? 'Weekly'
                  : 'Daily'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#D5D4CB] bg-white text-[#424E46] hover:bg-[#F3F2EC]"
              aria-label="Previous period"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(todayISODate())}
              className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#D5D4CB] bg-white text-[#424E46] hover:bg-[#F3F2EC]"
              aria-label="Next period"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="ml-2 font-editorial text-base font-semibold text-[#141D17]">
              {anchorLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterKind}
            onChange={(e) => setFilterKind(e.target.value)}
            aria-label="Filter by activity type"
            className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs text-[#141D17]"
          >
            <option value="All">All Activity Types</option>
            {TEAM_HEAD_CALENDAR_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filter by category"
            className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs text-[#141D17]"
          >
            <option value="All">All Categories</option>
            {categoryNames.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* MONTHLY VIEW */}
      {viewMode === 'month' && (
        <div className="overflow-hidden rounded-lg border border-[#E4E2D8] bg-white">
          <div className="grid grid-cols-7 border-b border-[#E4E2D8] bg-[#F3F2EC] text-center text-[11px] font-semibold text-[#424E46]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[#ECEAE2]">
            {monthGridDays.map((cell) => {
              const dayItems = filteredActivities.filter(
                (a) => a.date === cell.iso
              );
              const isToday = cell.iso === todayISODate();
              const isSelected = cell.iso === anchorDate;
              return (
                <div
                  key={cell.iso}
                  className={`min-h-[112px] p-2 ${
                    cell.inMonth ? 'bg-white' : 'bg-[#FAF9F5]/70 text-[#8D948F]'
                  } ${isSelected ? 'ring-1 ring-inset ring-[#0F401D]' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorDate(cell.iso);
                        setViewMode('day');
                      }}
                      className={`flex h-6 w-6 items-center justify-center rounded font-mono text-xs tabular-nums ${
                        isToday
                          ? 'bg-[#0F401D] font-semibold text-white'
                          : 'hover:bg-[#F3F2EC]'
                      }`}
                    >
                      {cell.dayNum}
                    </button>
                    <button
                      type="button"
                      onClick={() => openCreateModal(cell.iso)}
                      title={`Add activity on ${cell.iso}`}
                      className="rounded p-0.5 text-[#8D948F] hover:bg-[#F3F2EC] hover:text-[#0F401D]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {dayItems.slice(0, 3).map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => openEditModal(act)}
                        className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[11px] font-medium ${
                          KIND_ACCENTS[act.activityKind] ||
                          'border-[#E4E2D8] bg-[#FAF9F5] text-[#141D17]'
                        } ${act.completed ? 'line-through opacity-60' : ''}`}
                      >
                        {act.startTime} {act.title}
                      </button>
                    ))}
                    {dayItems.length > 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAnchorDate(cell.iso);
                          setViewMode('day');
                        }}
                        className="text-[11px] font-medium text-[#0F401D] hover:underline"
                      >
                        +{dayItems.length - 3} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEKLY VIEW */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {weekDays.map((day) => {
            const items = filteredActivities.filter((a) => a.date === day.iso);
            const isToday = day.iso === todayISODate();
            return (
              <div
                key={day.iso}
                className={`flex min-h-[260px] flex-col rounded-lg border bg-white p-3 ${
                  isToday ? 'border-[#0F401D]' : 'border-[#E4E2D8]'
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-2">
                  <span
                    className={`text-xs font-semibold ${
                      isToday ? 'text-[#0F401D]' : 'text-[#141D17]'
                    }`}
                  >
                    {day.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => openCreateModal(day.iso)}
                    className="rounded p-1 text-[#5B665F] hover:bg-[#F3F2EC] hover:text-[#0F401D]"
                    title={`Add on ${day.iso}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2.5 flex-1 space-y-2">
                  {items.length === 0 ? (
                    <p className="py-6 text-center text-[11px] text-[#8D948F]">
                      Open
                    </p>
                  ) : (
                    items.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => openEditModal(act)}
                        className={`w-full rounded border p-2 text-left text-xs ${
                          KIND_ACCENTS[act.activityKind] ||
                          'border-[#E4E2D8] bg-[#FAF9F5] text-[#141D17]'
                        }`}
                      >
                        <p className="font-mono text-[10px] tabular-nums opacity-80">
                          {act.startTime}–{act.endTime}
                        </p>
                        <p className="mt-0.5 font-semibold leading-snug">
                          {act.title}
                        </p>
                        <p className="mt-0.5 text-[10px] opacity-80">
                          {act.activityKind}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DAILY VIEW */}
      {viewMode === 'day' && (
        <div className="rounded-lg border border-[#E4E2D8] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE2] pb-4">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Daily Schedule · {anchorDate}
              </h2>
              <p className="text-xs text-[#5B665F]">
                Complete activity timeline, deadlines, and assigned team members for this date.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCreateModal(anchorDate)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#0F401D] bg-[#F2F7F3] px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add on {anchorDate}</span>
            </button>
          </div>

          {filteredActivities.filter((a) => a.date === anchorDate).length ===
          0 ? (
            <div className="py-12 text-center">
              <CalendarDays className="mx-auto h-7 w-7 text-[#9B9E9F]" />
              <p className="mt-2 text-sm font-medium text-[#141D17]">
                No activities scheduled for {anchorDate}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2]">
              {filteredActivities
                .filter((a) => a.date === anchorDate)
                .map((act) => (
                  <div
                    key={act.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#0F401D]">
                          {act.startTime} – {act.endTime}
                        </span>
                        <span className="text-xs font-medium text-[#6B1422]">
                          {act.activityKind}
                        </span>
                        <span className="text-xs text-[#5B665F]">
                          · {act.category}
                        </span>
                        <span className="text-[11px] font-semibold text-[#9A6B06]">
                          [{act.approvalStatus}]
                        </span>
                      </div>
                      <p
                        className={`text-sm font-semibold text-[#141D17] ${
                          act.completed ? 'line-through opacity-60' : ''
                        }`}
                      >
                        {act.title}
                      </p>
                      <div className="flex flex-wrap gap-4 text-xs text-[#5B665F]">
                        {act.assigneeNames && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {act.assigneeNames}
                          </span>
                        )}
                        {act.locationOrLink && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {act.locationOrLink}
                          </span>
                        )}
                        {act.deadlineDate && (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#6B1422]">
                            <Clock className="h-3.5 w-3.5" />
                            Deadline: {act.deadlineDate}
                          </span>
                        )}
                        {act.actualPublishDate && (
                          <span className="font-mono tabular-nums text-[#0F401D]">
                            Published: {act.actualPublishDate}
                          </span>
                        )}
                      </div>
                      {act.notes && (
                        <p className="text-xs leading-relaxed text-[#424E46]">
                          {act.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {act.approvalStatus === 'Pending Review' && (
                        <button
                          type="button"
                          onClick={() => void handleApproveActivity(act)}
                          className="rounded-md bg-[#0F401D] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14]"
                        >
                          Approve Schedule
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleToggleCompleted(act)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                          act.completed
                            ? 'border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]'
                            : 'border-[#D5D4CB] bg-white text-[#424E46]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{act.completed ? 'Completed' : 'Mark Done'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(act)}
                        className="rounded-md border border-[#D5D4CB] p-1.5 text-[#424E46] hover:bg-[#F3F2EC]"
                        aria-label="Edit activity"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(act)}
                        className="rounded-md border border-[#E6C4C8] p-1.5 text-[#6B1422] hover:bg-[#FDF4F4]"
                        aria-label="Delete activity"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Activity Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3">
              <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                {editingActivity
                  ? 'Edit Calendar Activity'
                  : 'Schedule Calendar Activity'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-[#5B665F] hover:bg-[#F3F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {errorMsg && (
                <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#141D17]">
                    Activity Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., CAS Week Opening Ceremony Pubmat"
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Activity Type
                  </label>
                  <select
                    value={activityKind}
                    onChange={(e) =>
                      setActivityKind(e.target.value as HeadCalendarActivityKind)
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    {TEAM_HEAD_CALENDAR_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Content Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    {categoryNames.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Distinct Dates: Activity Date, Deadline Date, Actual Publication Date */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Activity / Target Date
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Deadline Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Actual Publication Date
                  </label>
                  <input
                    type="date"
                    value={actualPublishDate}
                    onChange={(e) => setActualPublishDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs text-[#141D17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Approval Status
                  </label>
                  <select
                    value={approvalStatus}
                    onChange={(e) =>
                      setApprovalStatus(
                        e.target.value as
                          | 'Scheduled'
                          | 'Pending Review'
                          | 'Approved'
                      )
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    <option value="Approved">Approved</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Pending Review">Pending Review</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Location / Meeting Link
                  </label>
                  <input
                    type="text"
                    value={locationOrLink}
                    onChange={(e) => setLocationOrLink(e.target.value)}
                    placeholder="CAS Audio-Visual Room or Meet link"
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Link Content Entry (Optional)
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
                          {c.title} ({c.status})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Responsible Team Member(s)
                </label>
                <div className="mt-1.5 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-2.5">
                  {users.map((u) => {
                    const checked = selectedAssigneeUids.includes(u.uid);
                    return (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => toggleAssignee(u.uid)}
                        className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          checked
                            ? 'border-[#0F401D] bg-[#0F401D] text-white'
                            : 'border-[#D5D4CB] bg-white text-[#424E46]'
                        }`}
                      >
                        {u.fullName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Activity Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE2] pt-4">
                {editingActivity ? (
                  <button
                    type="button"
                    onClick={() => {
                      setModalOpen(false);
                      setDeleteTarget(editingActivity);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E6C4C8] px-3 py-2 text-xs font-medium text-[#6B1422] hover:bg-[#FDF4F4]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Activity</span>
                  </button>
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
                    <span>
                      {editingActivity ? 'Save Changes' : 'Create Activity'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete calendar activity?"
        description={`Remove "${deleteTarget?.title || ''}" from the shared CAS Content Calendar?`}
        confirmLabel="Delete Activity"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
