import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { UserProfile } from '../services/firebaseClient';
import {
  CalendarActivityDoc,
  CalendarActivityKind,
  CAS_CONTENT_CATEGORIES,
  createCalendarActivityDoc,
  deleteOwnCalendarActivity,
  todayISODate,
  updateOwnCalendarActivity,
} from '../services/memberFirestore';

interface MemberCalendarModuleProps {
  profile: UserProfile;
  activities: CalendarActivityDoc[];
}

type CalendarViewMode = 'month' | 'week' | 'day';

const ACTIVITY_KINDS: CalendarActivityKind[] = [
  'Activity Deadline',
  'Publication Schedule',
  'Team Meeting',
  'Event Coverage',
  'Internal Activity',
  'Production Session',
];

function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getStartOfWeekMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export const MemberCalendarModule: React.FC<MemberCalendarModuleProps> = ({
  profile,
  activities,
}) => {
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [selectedDate, setSelectedDate] = useState<string>(todayISODate());
  const [kindFilter, setKindFilter] = useState<'All' | CalendarActivityKind>('All');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Activity Form State
  const [title, setTitle] = useState('');
  const [activityKind, setActivityKind] =
    useState<CalendarActivityKind>('Activity Deadline');
  const [date, setDate] = useState(todayISODate());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [category, setCategory] = useState<string>(CAS_CONTENT_CATEGORIES[0]);
  const [locationOrLink, setLocationOrLink] = useState('');
  const [assigneeNames, setAssigneeNames] = useState(profile.fullName);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<CalendarActivityDoc | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const filteredActivities = useMemo(() => {
    return activities.filter((a) =>
      kindFilter === 'All' ? true : a.activityKind === kindFilter
    );
  }, [activities, kindFilter]);

  const activitiesByDate = useMemo(() => {
    const map = new Map<string, CalendarActivityDoc[]>();
    filteredActivities.forEach((a) => {
      const list = map.get(a.date) || [];
      list.push(a);
      map.set(a.date, list);
    });
    return map;
  }, [filteredActivities]);

  const anchorDate = useMemo(() => parseISO(selectedDate), [selectedDate]);

  const monthGridDays = useMemo(() => {
    const firstOfMonth = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth(),
      1
    );
    const gridStart = getStartOfWeekMonday(firstOfMonth);
    const cells: { iso: string; dayNum: number; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      cells.push({
        iso: toISO(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === anchorDate.getMonth(),
      });
    }
    return cells;
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const monday = getStartOfWeekMonday(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return {
        iso: toISO(d),
        label: d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
      };
    });
  }, [anchorDate]);

  const shiftPeriod = (direction: -1 | 1) => {
    const d = parseISO(selectedDate);
    if (viewMode === 'month') {
      d.setMonth(d.getMonth() + direction);
    } else if (viewMode === 'week') {
      d.setDate(d.getDate() + direction * 7);
    } else {
      d.setDate(d.getDate() + direction);
    }
    setSelectedDate(toISO(d));
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (title.trim().length < 2) {
      setErrorMsg('Activity Title must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const created = await createCalendarActivityDoc(profile, {
        title,
        activityKind,
        date,
        startTime,
        endTime,
        category,
        locationOrLink,
        notes,
        assigneeNames,
      });
      setTitle('');
      setLocationOrLink('');
      setNotes('');
      setSelectedDate(created.date);
      setShowAddForm(false);
      setSuccessMsg(
        created.activityKind === 'Publication Schedule'
          ? 'Publication schedule submitted with "Pending Review" status for Team Head approval.'
          : `${created.activityKind} added to the CAS Content Calendar.`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save calendar activity.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCompleted = async (activity: CalendarActivityDoc) => {
    if (activity.createdByUid !== profile.uid) return;
    setErrorMsg(null);
    try {
      await updateOwnCalendarActivity(activity.id, {
        completed: !activity.completed,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update activity.'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteOwnCalendarActivity(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMsg('Calendar activity removed.');
    } catch (err: unknown) {
      setDeleteTarget(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete calendar activity.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const selectedDayActivities = activitiesByDate.get(selectedDate) || [];
  const monthLabel = anchorDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Content Calendar
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Coordinate production deadlines, team meetings, event coverage, and scheduled Facebook publications.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDate(selectedDate);
            setShowAddForm((v) => !v);
            setErrorMsg(null);
            setSuccessMsg(null);
          }}
          className="inline-flex min-h-[42px] items-center gap-1.5 self-start whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
        >
          {showAddForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Add Activity</span>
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

      {/* Add Activity Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateActivity}
          className="space-y-4 rounded-lg border border-[#D5DED6] bg-white p-6"
        >
          <div className="border-b border-[#ECEAE2] pb-3">
            <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
              Schedule Team Activity or Deadline
            </h2>
            <p className="text-xs text-[#5B665F]">
              Distinguish clearly between internal deadlines and proposed Facebook publication schedules.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#141D17]">
                Activity Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., CAS Week Opening Ceremony Photo Coverage"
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
                  setActivityKind(e.target.value as CalendarActivityKind)
                }
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
              >
                {ACTIVITY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activityKind === 'Publication Schedule' && (
            <div className="rounded-md border border-[#E9D7A5] bg-[#FCF7E8] px-3.5 py-2.5 text-xs text-[#6F4D02]">
              Publication schedules proposed by Team Members enter{' '}
              <strong>Pending Review</strong> status until reviewed and approved by the Team Head.
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Start Time
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                End Time
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
              >
                {CAS_CONTENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Location or Meeting Link
              </label>
              <input
                type="text"
                value={locationOrLink}
                onChange={(e) => setLocationOrLink(e.target.value)}
                placeholder="e.g., CAS Audio-Visual Room or Google Meet"
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Assigned / Participating Members
              </label>
              <input
                type="text"
                value={assigneeNames}
                onChange={(e) => setAssigneeNames(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Activity Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Equipment needed, deliverables, or coordination notes..."
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
            />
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
              disabled={saving}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F401D] px-5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CalendarDays className="h-3.5 w-3.5" />
              )}
              <span>Save Activity</span>
            </button>
          </div>
        </form>
      )}

      {/* Calendar Controls */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-[#D5D4CB] bg-white text-[#141D17] hover:bg-[#FAF9F5]"
            aria-label="Previous period"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayISODate())}
            className="rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-[#D5D4CB] bg-white text-[#141D17] hover:bg-[#FAF9F5]"
            aria-label="Next period"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <h2 className="ml-2 font-editorial text-lg font-semibold text-[#141D17]">
            {viewMode === 'day'
              ? anchorDate.toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })
              : monthLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={kindFilter}
            onChange={(e) =>
              setKindFilter(e.target.value as 'All' | CalendarActivityKind)
            }
            className="rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs text-[#141D17]"
            aria-label="Filter activity type"
          >
            <option value="All">All Activity Types</option>
            {ACTIVITY_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          <div className="inline-flex overflow-hidden rounded-md border border-[#D5D4CB]">
            {(
              [
                { id: 'month', label: 'Monthly' },
                { id: 'week', label: 'Weekly' },
                { id: 'day', label: 'Daily' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === mode.id
                    ? 'bg-[#0F401D] text-white'
                    : 'bg-white text-[#424E46] hover:bg-[#FAF9F5]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Calendar Views */}
      {viewMode === 'month' && (
        <div className="overflow-hidden rounded-lg border border-[#E4E2D8] bg-white">
          <div className="grid grid-cols-7 border-b border-[#E4E2D8] bg-[#F3F2EC] text-center text-[11px] font-semibold text-[#424E46]">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-2.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthGridDays.map((cell) => {
              const dayItems = activitiesByDate.get(cell.iso) || [];
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayISODate();

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso)}
                  className={`min-h-[92px] border-r border-b border-[#ECEAE2] p-2 text-left align-top transition-colors hover:bg-[#FAF9F5] ${
                    isSelected ? 'bg-[#F2F7F3]' : ''
                  } ${!cell.inMonth ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isToday
                          ? 'font-bold text-[#6B1422] underline underline-offset-4'
                          : isSelected
                          ? 'font-semibold text-[#0F401D]'
                          : 'text-[#141D17]'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {dayItems.length > 0 && (
                      <span className="font-mono text-[10px] tabular-nums text-[#5B665F]">
                        {dayItems.length}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {dayItems.slice(0, 2).map((act) => (
                      <div
                        key={act.id}
                        className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          act.activityKind === 'Publication Schedule'
                            ? 'bg-[#FDF4F4] text-[#6B1422]'
                            : act.activityKind === 'Activity Deadline'
                            ? 'bg-[#FCF7E8] text-[#6F4D02]'
                            : 'bg-[#E6ECE5] text-[#0F401D]'
                        }`}
                      >
                        {act.title}
                      </div>
                    ))}
                    {dayItems.length > 2 && (
                      <p className="text-[10px] font-medium text-[#5B665F]">
                        +{dayItems.length - 2} more
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'week' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {weekDays.map((day) => {
            const dayItems = activitiesByDate.get(day.iso) || [];
            const isSelected = day.iso === selectedDate;
            return (
              <div
                key={day.iso}
                className={`rounded-lg border bg-white p-3 ${
                  isSelected ? 'border-[#0F401D]' : 'border-[#E4E2D8]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedDate(day.iso)}
                  className="w-full border-b border-[#ECEAE2] pb-2 text-left text-xs font-semibold text-[#141D17]"
                >
                  {day.label}
                </button>
                <div className="mt-2.5 space-y-2">
                  {dayItems.length === 0 ? (
                    <p className="text-[11px] text-[#9B9E9F]">No items</p>
                  ) : (
                    dayItems.map((act) => (
                      <div
                        key={act.id}
                        className="rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-2"
                      >
                        <p className="font-mono text-[10px] tabular-nums text-[#5B665F]">
                          {act.startTime}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-[#141D17]">
                          {act.title}
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-[#6B1422]">
                          {act.activityKind}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Day Agenda (always shown below Month/Week, and primary view for Daily) */}
      <section className="rounded-lg border border-[#E4E2D8] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE2] pb-3.5">
          <div>
            <h3 className="font-editorial text-lg font-semibold text-[#141D17]">
              Schedule for{' '}
              <span className="font-mono tabular-nums">{selectedDate}</span>
            </h3>
            <p className="text-xs text-[#5B665F]">
              Distinguishes internal CAS team activities, deadlines, and publication schedules
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#424E46]">
            {selectedDayActivities.length}{' '}
            {selectedDayActivities.length === 1 ? 'activity' : 'activities'}
          </span>
        </div>

        {selectedDayActivities.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#5B665F]">
            No activities scheduled for {selectedDate}.
          </p>
        ) : (
          <div className="divide-y divide-[#ECEAE2]">
            {selectedDayActivities.map((act) => {
              const isCreator = act.createdByUid === profile.uid;
              const canDelete = isCreator && act.approvalStatus !== 'Approved';

              return (
                <div
                  key={act.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          act.activityKind === 'Publication Schedule'
                            ? 'text-[#6B1422]'
                            : act.activityKind === 'Activity Deadline'
                            ? 'text-[#9A6B06]'
                            : 'text-[#0F401D]'
                        }`}
                      >
                        {act.activityKind}
                      </span>
                      <span className="text-[#C4C2B7]" aria-hidden="true">
                        |
                      </span>
                      <span className="text-[#424E46]">{act.category}</span>
                      <span className="text-[#C4C2B7]" aria-hidden="true">
                        |
                      </span>
                      <span className="font-medium text-[#141D17]">
                        {act.approvalStatus}
                      </span>
                    </div>

                    <p
                      className={`text-sm font-semibold ${
                        act.completed
                          ? 'text-[#5B665F] line-through'
                          : 'text-[#141D17]'
                      }`}
                    >
                      {act.title}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#5B665F]">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="h-3.5 w-3.5" />
                        {act.startTime} – {act.endTime}
                      </span>
                      {act.locationOrLink && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {act.locationOrLink}
                        </span>
                      )}
                      <span>By {act.createdByName}</span>
                    </div>

                    {act.notes && (
                      <p className="text-xs leading-relaxed text-[#424E46]">
                        {act.notes}
                      </p>
                    )}
                  </div>

                  {isCreator && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleCompleted(act)}
                        className="rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#FAF9F5]"
                      >
                        {act.completed ? 'Reopen' : 'Mark Done'}
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(act)}
                          className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] p-1.5 text-[#6B1422] hover:bg-[#F9E3E5]"
                          aria-label="Remove activity"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove scheduled activity?"
        description="This removes the activity entry from the shared CAS Content Calendar."
        details={
          deleteTarget
            ? [
                `Activity: ${deleteTarget.title}`,
                `Date: ${deleteTarget.date} (${deleteTarget.startTime})`,
              ]
            : undefined
        }
        confirmLabel="Remove Activity"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
