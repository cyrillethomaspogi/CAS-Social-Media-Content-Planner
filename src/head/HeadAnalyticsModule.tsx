import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Save,
} from 'lucide-react';
import { UserProfile } from '../services/firebaseClient';
import { todayISODate } from '../services/memberFirestore';
import {
  buildAnalyticsCsvReport,
  HeadContentEntryDoc,
  HeadIdeaDoc,
  HeadTaskDoc,
  ManagedUserProfile,
  updateHeadContentEntry,
} from '../services/teamHeadFirestore';

interface HeadAnalyticsModuleProps {
  profile: UserProfile;
  contents: HeadContentEntryDoc[];
  tasks: HeadTaskDoc[];
  ideas: HeadIdeaDoc[];
  users: ManagedUserProfile[];
  categoryNames: string[];
}

export const HeadAnalyticsModule: React.FC<HeadAnalyticsModuleProps> = ({
  profile,
  contents,
  tasks,
  ideas,
  users,
  categoryNames,
}) => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [memberFilter, setMemberFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Manual Facebook Publication & Metrics Logger
  const [metricContentId, setMetricContentId] = useState('');
  const [pubDate, setPubDate] = useState(todayISODate());
  const [pubUrl, setPubUrl] = useState('');
  const [reach, setReach] = useState('0');
  const [reactions, setReactions] = useState('0');
  const [comments, setComments] = useState('0');
  const [shares, setShares] = useState('0');
  const [clicks, setClicks] = useState('0');
  const [savingMetrics, setSavingMetrics] = useState(false);
  const [metricsMsg, setMetricsMsg] = useState<string | null>(null);
  const [metricsErr, setMetricsErr] = useState<string | null>(null);

  const filteredContents = useMemo(() => {
    return contents.filter((c) => {
      if (memberFilter !== 'All' && c.ownerUid !== memberFilter) return false;
      if (categoryFilter !== 'All' && c.category !== categoryFilter)
        return false;
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      const compareDate = c.actualPublishDate || c.targetDate || '';
      if (dateFrom && compareDate && compareDate < dateFrom) return false;
      if (dateTo && compareDate && compareDate > dateTo) return false;
      return true;
    });
  }, [contents, memberFilter, categoryFilter, statusFilter, dateFrom, dateTo]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (memberFilter !== 'All') {
        const assignees = t.assigneeUids?.length
          ? t.assigneeUids
          : [t.assigneeUid];
        if (!assignees.includes(memberFilter)) return false;
      }
      if (dateFrom && t.deadline < dateFrom) return false;
      if (dateTo && t.deadline > dateTo) return false;
      return true;
    });
  }, [tasks, memberFilter, dateFrom, dateTo]);

  const today = todayISODate();

  // Content Breakdown
  const statusCounts = useMemo(() => {
    return {
      Draft: filteredContents.filter((c) => c.status === 'Draft').length,
      ForReview: filteredContents.filter((c) => c.status === 'For Review')
        .length,
      Approved: filteredContents.filter((c) => c.status === 'Approved').length,
      Published: filteredContents.filter((c) => c.status === 'Published')
        .length,
    };
  }, [filteredContents]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    filteredContents.forEach((c) => {
      counts.set(c.category, (counts.get(c.category) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [filteredContents]);

  // Task Breakdown
  const taskStats = useMemo(() => {
    const total = filteredTasks.length;
    const completed = filteredTasks.filter(
      (t) => t.status === 'Completed'
    ).length;
    const overdue = filteredTasks.filter(
      (t) => t.status !== 'Completed' && t.deadline < today
    ).length;
    const onTrack = total - completed - overdue;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, overdue, onTrack, rate };
  }, [filteredTasks, today]);

  // Published Performance Breakdown
  const publishedItems = useMemo(
    () => filteredContents.filter((c) => c.status === 'Published'),
    [filteredContents]
  );

  const pubTotals = useMemo(() => {
    return publishedItems.reduce(
      (acc, c) => {
        acc.reach += c.metrics?.reach ?? 0;
        acc.reactions += c.metrics?.reactions ?? 0;
        acc.comments += c.metrics?.comments ?? 0;
        acc.shares += c.metrics?.shares ?? 0;
        acc.clicks += c.metrics?.clicks ?? 0;
        return acc;
      },
      { reach: 0, reactions: 0, comments: 0, shares: 0, clicks: 0 }
    );
  }, [publishedItems]);

  const handleSelectMetricContent = (id: string) => {
    setMetricContentId(id);
    setMetricsMsg(null);
    setMetricsErr(null);
    const found = contents.find((c) => c.id === id);
    if (!found) return;
    setPubDate(found.actualPublishDate || todayISODate());
    setPubUrl(found.publishedUrl || '');
    setReach(String(found.metrics?.reach ?? 0));
    setReactions(String(found.metrics?.reactions ?? 0));
    setComments(String(found.metrics?.comments ?? 0));
    setShares(String(found.metrics?.shares ?? 0));
    setClicks(String(found.metrics?.clicks ?? 0));
  };

  const handleSavePublicationMetrics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metricContentId) return;
    setMetricsErr(null);
    setMetricsMsg(null);
    if (pubUrl.trim() && !pubUrl.trim().startsWith('https://')) {
      setMetricsErr('Facebook Post URL must start with https://');
      return;
    }

    setSavingMetrics(true);
    try {
      await updateHeadContentEntry(
        profile,
        metricContentId,
        {
          status: 'Published',
          actualPublishDate: pubDate,
          publishedUrl: pubUrl.trim(),
          metrics: {
            reach: Math.max(0, Number(reach) || 0),
            reactions: Math.max(0, Number(reactions) || 0),
            comments: Math.max(0, Number(comments) || 0),
            shares: Math.max(0, Number(shares) || 0),
            clicks: Math.max(0, Number(clicks) || 0),
          },
        },
        'Recorded manual Facebook publication & metrics'
      );
      setMetricsMsg('Published status and engagement figures saved.');
    } catch (err: unknown) {
      setMetricsErr(
        err instanceof Error ? err.message : 'Unable to save publication metrics.'
      );
    } finally {
      setSavingMetrics(false);
    }
  };

  const handleExportCsv = () => {
    const csv = buildAnalyticsCsvReport({
      contents: filteredContents,
      tasks: filteredTasks,
      users,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cas-content-hub-report-${todayISODate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const eligibleForMetrics = contents.filter(
    (c) => !c.archived && (c.status === 'Approved' || c.status === 'Published')
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Analytics and Reports
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Live metrics calculated directly from Firestore records and manually recorded CAS Facebook publication figures.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export CSV Report</span>
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="block text-[10px] font-semibold text-[#5B665F]">
            From Date
          </label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="mt-1 w-full rounded border border-[#D5D4CB] px-2.5 py-1.5 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-[#5B665F]">
            To Date
          </label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="mt-1 w-full rounded border border-[#D5D4CB] px-2.5 py-1.5 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-[#5B665F]">
            Team Member
          </label>
          <select
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Members</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.fullName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-[#5B665F]">
            Category
          </label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Categories</option>
            {categoryNames.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-[#5B665F]">
            Content Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="All">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="For Review">For Review</option>
            <option value="Approved">Approved</option>
            <option value="Published">Published</option>
          </select>
        </div>
      </div>

      {/* 4 Analytics Pillars */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Content Analytics */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-4">
          <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
            Content Analytics
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Draft</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums">
                {statusCounts.Draft}
              </p>
            </div>
            <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">For Review</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#9A6B06]">
                {statusCounts.ForReview}
              </p>
            </div>
            <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Approved</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#0F401D]">
                {statusCounts.Approved}
              </p>
            </div>
            <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Published</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#0F401D]">
                {statusCounts.Published}
              </p>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#ECEAE2] pt-3">
            <p className="text-xs font-semibold text-[#141D17]">
              Content by Category
            </p>
            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-[#5B665F]">
                No content entries recorded in this range.
              </p>
            ) : (
              categoryBreakdown.map(([cat, count]) => (
                <div
                  key={cat}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="text-[#424E46]">{cat}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#0F401D]">
                    {count}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Task & Team Analytics */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-4">
          <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
            Task &amp; Team Analytics
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Total Tasks</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums">
                {taskStats.total}
              </p>
            </div>
            <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Completion</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#0F401D]">
                {taskStats.rate}%
              </p>
            </div>
            <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">On Track</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums">
                {taskStats.onTrack}
              </p>
            </div>
            <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-3">
              <p className="text-[11px] text-[#5B665F]">Overdue</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#6B1422]">
                {taskStats.overdue}
              </p>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#ECEAE2] pt-3 text-xs">
            <div className="flex justify-between">
              <span className="text-[#424E46]">Active Team Accounts</span>
              <span className="font-mono font-semibold tabular-nums text-[#0F401D]">
                {
                  users.filter((u) => (u.accountStatus || 'Active') === 'Active')
                    .length
                }{' '}
                / {users.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#424E46]">Submitted Ideas</span>
              <span className="font-mono font-semibold tabular-nums text-[#141D17]">
                {ideas.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#424E46]">Ideas Converted to Content</span>
              <span className="font-mono font-semibold tabular-nums text-[#0F401D]">
                {ideas.filter((i) => i.status === 'Converted to Content').length}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Publication Performance & Manual Facebook Metrics Entry */}
      <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE2] pb-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#0F401D]" />
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                Publication Performance (Manual Facebook Metrics)
              </h2>
              <p className="text-xs text-[#5B665F]">
                Totals reflect only manually recorded metrics for published CAS Facebook posts.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Total Reach', val: pubTotals.reach },
            { label: 'Reactions', val: pubTotals.reactions },
            { label: 'Comments', val: pubTotals.comments },
            { label: 'Shares', val: pubTotals.shares },
            { label: 'Link Clicks', val: pubTotals.clicks },
          ].map((m) => (
            <div
              key={m.label}
              className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3"
            >
              <p className="text-[11px] text-[#5B665F]">{m.label}</p>
              <p className="mt-1 font-editorial text-xl font-semibold tabular-nums text-[#0F401D]">
                {m.val.toLocaleString()}
              </p>
            </div>
          ))}
        </div>

        {/* Log Manual Facebook Post & Metrics */}
        <form
          onSubmit={handleSavePublicationMetrics}
          className="space-y-4 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4"
        >
          <h3 className="text-xs font-semibold text-[#141D17]">
            Record Manual Facebook Publication &amp; Post Metrics
          </h3>
          {metricsErr && (
            <p className="text-xs text-[#6B1422]">{metricsErr}</p>
          )}
          {metricsMsg && (
            <p className="flex items-center gap-1.5 text-xs text-[#0F401D]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{metricsMsg}</span>
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="block text-[11px] font-medium text-[#141D17]">
                Select Approved / Published Content
              </label>
              <select
                value={metricContentId}
                onChange={(e) => handleSelectMetricContent(e.target.value)}
                className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Choose content entry...</option>
                {eligibleForMetrics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#141D17]">
                Actual Publication Date
              </label>
              <input
                type="date"
                value={pubDate}
                onChange={(e) => setPubDate(e.target.value)}
                className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-2 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#141D17]">
                Facebook Post URL (Manual)
              </label>
              <input
                type="url"
                value={pubUrl}
                onChange={(e) => setPubUrl(e.target.value)}
                placeholder="https://www.facebook.com/..."
                className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Reach', val: reach, set: setReach },
              { label: 'Reactions', val: reactions, set: setReactions },
              { label: 'Comments', val: comments, set: setComments },
              { label: 'Shares', val: shares, set: setShares },
              { label: 'Clicks', val: clicks, set: setClicks },
            ].map((f) => (
              <div key={f.label}>
                <label className="block text-[11px] font-medium text-[#141D17]">
                  {f.label}
                </label>
                <input
                  type="number"
                  min={0}
                  value={f.val}
                  onChange={(e) => f.set(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={!metricContentId || savingMetrics}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-50"
          >
            {savingMetrics ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>Save Publication Record</span>
          </button>
        </form>

        {/* Published Table */}
        {publishedItems.length > 0 && (
          <div className="overflow-x-auto rounded-md border border-[#E4E2D8]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E2D8] bg-[#F3F2EC] text-[#424E46]">
                  <th className="px-3 py-2.5 font-semibold">Published Title</th>
                  <th className="px-3 py-2.5 font-semibold">Category</th>
                  <th className="px-3 py-2.5 font-semibold">Publish Date</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Reach</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Engagement</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Post Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE2]">
                {publishedItems.map((c) => {
                  const eng =
                    (c.metrics?.reactions ?? 0) +
                    (c.metrics?.comments ?? 0) +
                    (c.metrics?.shares ?? 0);
                  return (
                    <tr key={c.id}>
                      <td className="px-3 py-2.5 font-medium text-[#141D17]">
                        {c.title}
                      </td>
                      <td className="px-3 py-2.5 text-[#5B665F]">{c.category}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[#424E46]">
                        {c.actualPublishDate || c.targetDate || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {(c.metrics?.reach ?? 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#0F401D]">
                        {eng.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {c.publishedUrl &&
                        c.publishedUrl.startsWith('https://') ? (
                          <a
                            href={c.publishedUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#0F401D] hover:underline"
                          >
                            <span>View</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-[#8D948F]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
