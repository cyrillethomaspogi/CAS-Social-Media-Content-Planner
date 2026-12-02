import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { CalendarActivity, CalendarActivityType } from '../types';
import { useWorkspace } from '../store/useWorkspaceStore';

const ALL_ACTIVITY_TYPES: CalendarActivityType[] = [
  'Brainstorming',
  'Content Planning',
  'Caption Writing',
  'Graphic Design',
  'Video Editing',
  'Content Submission',
  'Review & Approval',
  'Facebook Publication',
  'Team Meeting',
  'Event Coverage',
  'Internal Activity',
];

const TYPE_STYLES: Record<CalendarActivityType, { bg: string; text: string; border: string }> = {
  Brainstorming: { bg: 'bg-[#F5F2FA]', text: 'text-[#5B3E7A]', border: 'border-[#DFD5EC]' },
  'Content Planning': { bg: 'bg-[#F2F5FA]', text: 'text-[#2B4162]', border: 'border-[#D4DCEB]' },
  'Caption Writing': { bg: 'bg-[#F3F6F4]', text: 'text-[#1E6B43]', border: 'border-[#CFE0D5]' },
  'Graphic Design': { bg: 'bg-[#FBF6EE]', text: 'text-[#9A5B13]', border: 'border-[#ECD9BA]' },
  'Video Editing': { bg: 'bg-[#FBF6EE]', text: 'text-[#9A5B13]', border: 'border-[#ECD9BA]' },
  'Content Submission': { bg: 'bg-[#F2F5FA]', text: 'text-[#2B4162]', border: 'border-[#D4DCEB]' },
  'Review & Approval': { bg: 'bg-[#FDF4F4]', text: 'text-[#0F401D]', border: 'border-[#EAD0D3]' },
  'Facebook Publication': { bg: 'bg-[#FDF4F4]', text: 'text-[#0F401D]', border: 'border-[#E6C4C8]' },
  'Team Meeting': { bg: 'bg-[#F3F1EC]', text: 'text-[#4A4E5A]', border: 'border-[#DDD9CE]' },
  'Event Coverage': { bg: 'bg-[#F3F6F4]', text: 'text-[#1E6B43]', border: 'border-[#CFE0D5]' },
  'Internal Activity': { bg: 'bg-[#F3F1EC]', text: 'text-[#4A4E5A]', border: 'border-[#DDD9CE]' },
};

function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CalendarModule: React.FC<{ externalOpenTrigger?: number }> = ({
  externalOpenTrigger = 0,
}) => {
  const {
    activities,
    categories,
    members,
    settings,
    currentRole,
    addActivity,
    toggleActivityCompleted,
    deleteActivity,
  } = useWorkspace();

  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>(
    settings.defaultCalendarView
  );
  const [anchorDate, setAnchorDate] = useState<Date>(new Date(2026, 11, 1));
  const [filterType, setFilterType] = useState<CalendarActivityType | 'ALL'>('ALL');
  const [selectedActivity, setSelectedActivity] = useState<CalendarActivity | null>(
    null
  );
  const [modalOpen, setModalOpen] = useState(false);

  // Sync quick-add trigger from top bar
  React.useEffect(() => {
    if (externalOpenTrigger > 0) {
      setDraft((prev) => ({ ...prev, date: formatISODate(anchorDate) }));
      setModalOpen(true);
    }
  }, [externalOpenTrigger]);

  const [draft, setDraft] = useState({
    title: '',
    type: 'Content Planning' as CalendarActivityType,
    date: '2026-12-01',
    startTime: '10:00',
    endTime: '11:00',
    category: categories[0]?.name || 'Academic Announcements',
    assigneeIds: members[0]?.id ? [members[0].id] : [],
    locationOrLink: 'CAS Media Room 204',
    notes: '',
  });

  const filteredActivities = useMemo(() => {
    return activities.filter(
      (a) => filterType === 'ALL' || a.type === filterType
    );
  }, [activities, filterType]);

  const navigatePeriod = (direction: -1 | 1) => {
    const next = new Date(anchorDate);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() + direction);
    } else if (viewMode === 'week') {
      next.setDate(next.getDate() + direction * 7);
    } else {
      next.setDate(next.getDate() + direction);
    }
    setAnchorDate(next);
  };

  const monthDays = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    const days: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      days.push(d);
    }
    return days;
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const start = new Date(anchorDate);
    start.setDate(anchorDate.getDate() - anchorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const openNewForDate = (isoDate: string) => {
    setDraft((prev) => ({ ...prev, date: isoDate }));
    setModalOpen(true);
  };

  const handleCreateActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    addActivity({
      ...draft,
      title: draft.title.trim(),
      completed: false,
    });
    setDraft({
      ...draft,
      title: '',
      notes: '',
    });
    setModalOpen(false);
  };

  const getMemberNames = (ids: string[]) =>
    ids
      .map((id) => members.find((m) => m.id === id)?.name || '')
      .filter(Boolean)
      .join(', ');

  const periodLabel = useMemo(() => {
    if (viewMode === 'month') {
      return anchorDate.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });
    }
    if (viewMode === 'week') {
      const first = weekDays[0];
      const last = weekDays[6];
      return `${first.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })} – ${last.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}`;
    }
    return anchorDate.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [anchorDate, viewMode, weekDays]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-[#E6E4DD] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#181A20] sm:text-3xl">
            Shared Content &amp; Team Calendar
          </h1>
          <p className="mt-1 text-sm text-[#4A4E5A]">
            Coordinate brainstorming, shoots, writing, design, reviews, and manual Facebook publication dates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter calendar by activity type"
            value={filterType}
            onChange={(e) =>
              setFilterType(e.target.value as CalendarActivityType | 'ALL')
            }
            className="min-h-[40px] rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-xs font-medium text-[#181A20] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          >
            <option value="ALL">All Activity Types</option>
            {ALL_ACTIVITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => openNewForDate(formatISODate(anchorDate))}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Activity</span>
          </button>
        </div>
      </div>

      {/* Calendar Toolbar: Period Navigation + Monthly / Weekly / Daily switcher */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E6E4DD] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigatePeriod(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-[#E6E4DD] text-[#4A4E5A] hover:bg-[#F3F1EC]"
            aria-label="Previous period"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(new Date(2026, 11, 1))}
            className="rounded-md border border-[#E6E4DD] px-3 py-1.5 text-xs font-medium text-[#181A20] hover:bg-[#F3F1EC] whitespace-nowrap"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigatePeriod(1)}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-[#E6E4DD] text-[#4A4E5A] hover:bg-[#F3F1EC]"
            aria-label="Next period"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <h2 className="ml-2 font-editorial text-lg font-semibold text-[#181A20]">
            {periodLabel}
          </h2>
        </div>

        <div className="flex items-center gap-1 self-start rounded-md bg-[#F3F1EC] p-1 sm:self-auto">
          {(['month', 'week', 'day'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                viewMode === mode
                  ? 'bg-white text-[#181A20] shadow-xs'
                  : 'text-[#686B74] hover:text-[#181A20]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* MONTHLY VIEW */}
      {viewMode === 'month' && (
        <div className="overflow-hidden rounded-lg border border-[#E6E4DD] bg-white">
          <div className="grid grid-cols-7 border-b border-[#E6E4DD] bg-[#F5F3EE] text-center text-[11px] font-semibold text-[#686B74]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[#ECEAE3]">
            {monthDays.map((day) => {
              const iso = formatISODate(day);
              const isCurrentMonth = day.getMonth() === anchorDate.getMonth();
              const isToday = iso === '2026-12-01';
              const dayItems = filteredActivities
                .filter((a) => a.date === iso)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));

              return (
                <div
                  key={iso}
                  className={`min-h-[118px] p-2 transition-colors ${
                    isCurrentMonth ? 'bg-white' : 'bg-[#FAF9F6] text-[#9B9E9F]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isToday
                          ? 'inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0F401D] font-semibold text-white'
                          : isCurrentMonth
                          ? 'font-medium text-[#181A20]'
                          : 'text-[#9B9E9F]'
                      }`}
                    >
                      {day.getDate()}
                    </span>
                    <button
                      type="button"
                      onClick={() => openNewForDate(iso)}
                      className="rounded p-1 text-[#9B9E9F] hover:bg-[#F3F1EC] hover:text-[#181A20]"
                      title={`Add activity on ${iso}`}
                      aria-label={`Add activity on ${iso}`}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {dayItems.slice(0, 3).map((item) => {
                      const st = TYPE_STYLES[item.type];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedActivity(item)}
                          className={`block w-full rounded border px-1.5 py-1 text-left text-[11px] leading-tight transition-opacity ${st.bg} ${st.border} ${st.text} ${
                            item.completed ? 'opacity-55 line-through' : ''
                          }`}
                        >
                          <span className="block truncate font-medium">
                            {item.startTime} {item.title}
                          </span>
                        </button>
                      );
                    })}
                    {dayItems.length > 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAnchorDate(day);
                          setViewMode('day');
                        }}
                        className="px-1 text-[11px] font-medium text-[#0F401D] hover:underline"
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
            const iso = formatISODate(day);
            const dayItems = filteredActivities
              .filter((a) => a.date === iso)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));

            return (
              <div
                key={iso}
                className="flex min-h-[260px] flex-col rounded-lg border border-[#E6E4DD] bg-white p-3"
              >
                <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-2">
                  <div>
                    <p className="text-[11px] font-medium text-[#686B74]">
                      {day.toLocaleDateString('en-US', { weekday: 'short' })}
                    </p>
                    <p className="font-mono text-sm font-semibold tabular-nums text-[#181A20]">
                      {day.getDate()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewForDate(iso)}
                    className="rounded p-1 text-[#686B74] hover:bg-[#F3F1EC] hover:text-[#181A20]"
                    aria-label={`Schedule on ${iso}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2.5 flex-1 space-y-2">
                  {dayItems.length === 0 ? (
                    <p className="text-[11px] text-[#9B9E9F]">No activities</p>
                  ) : (
                    dayItems.map((item) => {
                      const st = TYPE_STYLES[item.type];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedActivity(item)}
                          className={`block w-full rounded border p-2 text-left text-xs ${st.bg} ${st.border} ${st.text} ${
                            item.completed ? 'opacity-60 line-through' : ''
                          }`}
                        >
                          <p className="font-mono text-[10px] tabular-nums">
                            {item.startTime}–{item.endTime}
                          </p>
                          <p className="mt-0.5 font-medium leading-snug">
                            {item.title}
                          </p>
                          <p className="mt-1 text-[10px] opacity-80">
                            {item.type}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DAILY VIEW */}
      {viewMode === 'day' && (
        <div className="rounded-lg border border-[#E6E4DD] bg-white p-6">
          <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-4">
            <div>
              <h3 className="font-editorial text-lg font-semibold text-[#181A20]">
                Daily Schedule · {formatISODate(anchorDate)}
              </h3>
              <p className="text-xs text-[#686B74]">
                Chronological team activities, production blocks, and manual postings
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewForDate(formatISODate(anchorDate))}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D5D2CA] px-3 py-1.5 text-xs font-medium text-[#181A20] hover:bg-[#F3F1EC]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add to Day</span>
            </button>
          </div>

          {(() => {
            const iso = formatISODate(anchorDate);
            const items = filteredActivities
              .filter((a) => a.date === iso)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));

            if (items.length === 0) {
              return (
                <div className="py-12 text-center text-sm text-[#686B74]">
                  No activities scheduled for {iso}.
                </div>
              );
            }

            return (
              <div className="divide-y divide-[#ECEAE3]">
                {items.map((item) => {
                  const st = TYPE_STYLES[item.type];
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-28 shrink-0 font-mono text-xs tabular-nums text-[#4A4E5A]">
                          {item.startTime} – {item.endTime}
                        </div>
                        <div>
                          <p
                            className={`text-sm font-semibold ${
                              item.completed
                                ? 'text-[#686B74] line-through'
                                : 'text-[#181A20]'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-1 text-xs text-[#686B74]">
                            <span className={`font-medium ${st.text}`}>
                              {item.type}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{item.category}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{item.locationOrLink}</span>
                          </p>
                          <p className="mt-1 text-xs text-[#4A4E5A]">
                            Assigned: {getMemberNames(item.assigneeIds) || 'Unassigned'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleActivityCompleted(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] px-3 py-1.5 text-xs font-medium text-[#181A20] hover:bg-[#F3F1EC]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#1E6B43]" />
                          <span>{item.completed ? 'Reopen' : 'Complete'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedActivity(item)}
                          className="rounded-md border border-[#E6E4DD] px-3 py-1.5 text-xs font-medium text-[#4A4E5A] hover:bg-[#F3F1EC]"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* Activity Details Drawer/Modal */}
      {selectedActivity && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E6E4DD] bg-white p-6 shadow-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#0F401D]">
                  {selectedActivity.type} · {selectedActivity.category}
                </p>
                <h3 className="mt-1 font-editorial text-xl font-semibold text-[#181A20]">
                  {selectedActivity.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedActivity(null)}
                className="rounded-md p-1.5 text-[#686B74] hover:bg-[#F3F1EC]"
                aria-label="Close activity details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 border-y border-[#ECEAE3] py-4 text-xs text-[#4A4E5A]">
              <p>
                <strong className="text-[#181A20]">Date &amp; Time:</strong>{' '}
                <span className="font-mono tabular-nums">
                  {selectedActivity.date} ({selectedActivity.startTime} –{' '}
                  {selectedActivity.endTime})
                </span>
              </p>
              <p>
                <strong className="text-[#181A20]">Location / Channel:</strong>{' '}
                {selectedActivity.locationOrLink}
              </p>
              <p>
                <strong className="text-[#181A20]">Assigned Team:</strong>{' '}
                {getMemberNames(selectedActivity.assigneeIds) || 'Unassigned'}
              </p>
              <p>
                <strong className="text-[#181A20]">Notes:</strong>{' '}
                {selectedActivity.notes || 'No notes recorded.'}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              {currentRole === 'Team Head' ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteActivity(selectedActivity.id);
                    setSelectedActivity(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#F2CCCC] px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FDF4F4]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              ) : (
                <span className="text-[11px] text-[#686B74]">
                  Shared CAS Team Calendar
                </span>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    toggleActivityCompleted(selectedActivity.id);
                    setSelectedActivity(null);
                  }}
                  className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
                >
                  {selectedActivity.completed ? 'Mark Pending' : 'Mark Completed'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Calendar Activity Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateActivity}
            className="w-full max-w-lg rounded-lg border border-[#E6E4DD] bg-white p-6 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-3">
              <h3 className="font-editorial text-lg font-semibold text-[#181A20]">
                Schedule Shared Team Activity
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
                  Activity Title
                </label>
                <input
                  required
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="e.g., Biology Dept Feature Shoot or Manual Post Release"
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Activity Type
                  </label>
                  <select
                    value={draft.type}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        type: e.target.value as CalendarActivityType,
                      })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                  >
                    {ALL_ACTIVITY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Content Category
                  </label>
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft({ ...draft, category: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                  >
                    {categories
                      .filter((c) => c.active)
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Date
                  </label>
                  <input
                    required
                    type="date"
                    value={draft.date}
                    onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 font-mono text-xs text-[#181A20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Start Time
                  </label>
                  <input
                    required
                    type="time"
                    value={draft.startTime}
                    onChange={(e) =>
                      setDraft({ ...draft, startTime: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 font-mono text-xs text-[#181A20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    End Time
                  </label>
                  <input
                    required
                    type="time"
                    value={draft.endTime}
                    onChange={(e) =>
                      setDraft({ ...draft, endTime: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 font-mono text-xs text-[#181A20]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Lead Assignee
                  </label>
                  <select
                    value={draft.assigneeIds[0] || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, assigneeIds: [e.target.value] })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] bg-white px-3 py-2 text-sm text-[#181A20]"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#181A20]">
                    Location / Workspace Link
                  </label>
                  <input
                    type="text"
                    value={draft.locationOrLink}
                    onChange={(e) =>
                      setDraft({ ...draft, locationOrLink: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#181A20]">
                  Planning Notes
                </label>
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  placeholder="Optional logistics, shot list, or manual Facebook posting instructions..."
                  className="mt-1 w-full rounded-md border border-[#D5D2CA] px-3 py-2 text-sm text-[#181A20]"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-[#D5D2CA] px-4 py-2 text-xs font-medium text-[#181A20] hover:bg-[#F3F1EC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
              >
                Add to Shared Calendar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
