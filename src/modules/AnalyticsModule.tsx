import React, { useMemo } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useWorkspace } from '../store/useWorkspaceStore';

export const AnalyticsModule: React.FC = () => {
  const {
    contents,
    tasks,
    activities,
    members,
    categories,
    setActiveModule,
  } = useWorkspace();

  const publishedPosts = useMemo(
    () => contents.filter((c) => c.stage === 'Published (Manual)'),
    [contents]
  );

  const totals = useMemo(() => {
    const reach = publishedPosts.reduce(
      (sum, p) => sum + (p.metrics?.reach ?? 0),
      0
    );
    const interactions = publishedPosts.reduce(
      (sum, p) =>
        sum +
        (p.metrics?.reactions ?? 0) +
        (p.metrics?.comments ?? 0) +
        (p.metrics?.shares ?? 0),
      0
    );
    const engagementRate = reach > 0 ? (interactions / reach) * 100 : 0;
    const completedTasks = tasks.filter((t) => t.status === 'Done').length;
    const completedActivities = activities.filter((a) => a.completed).length;

    return {
      reach,
      interactions,
      engagementRate,
      completedTasks,
      totalTasks: tasks.length,
      completedActivities,
    };
  }, [publishedPosts, tasks, activities]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    categories.forEach((c) => map.set(c.name, 0));
    contents.forEach((c) => {
      map.set(c.category, (map.get(c.category) || 0) + 1);
    });
    const maxCount = Math.max(...Array.from(map.values()), 1);
    return Array.from(map.entries()).map(([name, count]) => ({
      name,
      count,
      pct: Math.round((count / maxCount) * 100),
    }));
  }, [contents, categories]);

  const memberProductivity = useMemo(() => {
    return members.map((m) => {
      const assigned = tasks.filter((t) => t.assigneeId === m.id);
      const done = assigned.filter((t) => t.status === 'Done').length;
      const ownedContent = contents.filter((c) => c.ownerId === m.id);
      const published = ownedContent.filter(
        (c) => c.stage === 'Published (Manual)'
      ).length;
      return {
        id: m.id,
        name: m.name,
        role: m.role,
        specialization: m.specialization,
        assignedCount: assigned.length,
        doneCount: done,
        contentCount: ownedContent.length,
        publishedCount: published,
      };
    });
  }, [members, tasks, contents]);

  const handleDownloadCsv = () => {
    const header = [
      'Title',
      'Category',
      'Format',
      'Published Date',
      'Manual Facebook URL',
      'Reach',
      'Reactions',
      'Comments',
      'Shares',
      'Clicks',
    ];
    const rows = publishedPosts.map((p) => [
      `"${p.title.replace(/"/g, '""')}"`,
      `"${p.category}"`,
      `"${p.format}"`,
      p.publishedAt || p.targetPublishDate,
      `"${p.manualPostUrl || ''}"`,
      p.metrics?.reach ?? 0,
      p.metrics?.reactions ?? 0,
      p.metrics?.comments ?? 0,
      p.metrics?.shares ?? 0,
      p.metrics?.clicks ?? 0,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cas-content-hub-report-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Analytics &amp; Reports
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Monitor content output, publication consistency, team productivity, and manually recorded CAS Facebook Page performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('settings')}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Sync to Google Sheets</span>
          </button>
        </div>
      </div>

      {/* Top Performance Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#E4E2D8] bg-white p-5">
          <p className="text-xs font-medium text-[#5B665F]">
            Published Facebook Posts
          </p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#141D17]">
            {publishedPosts.length}
          </p>
          <p className="mt-1.5 text-xs text-[#5B665F]">
            {contents.length} total items in hub pipeline
          </p>
        </div>

        <div className="rounded-lg border border-[#E4E2D8] bg-white p-5">
          <p className="text-xs font-medium text-[#5B665F]">
            Total Recorded Reach
          </p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#0F401D]">
            {totals.reach.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-[#5B665F]">
            Across archived CAS Page posts
          </p>
        </div>

        <div className="rounded-lg border border-[#E4E2D8] bg-white p-5">
          <p className="text-xs font-medium text-[#5B665F]">
            Avg. Engagement Rate
          </p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#141D17]">
            {totals.engagementRate.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-[#5B665F]">
            {totals.interactions.toLocaleString()} reactions, comments &amp; shares
          </p>
        </div>

        <div className="rounded-lg border border-[#E4E2D8] bg-white p-5">
          <p className="text-xs font-medium text-[#5B665F]">
            Team Task Completion
          </p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#141D17]">
            {totals.completedTasks}/{totals.totalTasks}
          </p>
          <p className="mt-1.5 text-xs text-[#5B665F]">
            {totals.completedActivities} calendar activities completed
          </p>
        </div>
      </div>

      {/* Category Distribution & Team Productivity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-5">
          <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
            Content Output by Category
          </h2>
          <p className="mt-0.5 text-xs text-[#5B665F]">
            Balance across academic announcements, research, events, and spotlights
          </p>

          <div className="mt-5 space-y-4">
            {categoryBreakdown.map((item) => (
              <div key={item.name}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#141D17]">
                    {item.name}
                  </span>
                  <span className="font-mono tabular-nums text-[#424E46]">
                    {item.count}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F2F1EA]">
                  <div
                    className="h-full rounded-full bg-[#0F401D]"
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-7">
          <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
            Team Productivity Summary
          </h2>
          <p className="mt-0.5 text-xs text-[#5B665F]">
            Live task completion and content ownership across the CAS team
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[500px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E2D8] text-[#5B665F]">
                  <th className="py-2.5 pr-3 font-semibold">Member</th>
                  <th className="py-2.5 px-3 text-right font-semibold">
                    Assigned Tasks
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold">
                    Completed
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold">
                    Content Led
                  </th>
                  <th className="py-2.5 pl-3 text-right font-semibold">
                    Published
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE2]">
                {memberProductivity.map((row) => (
                  <tr key={row.id}>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-[#141D17]">{row.name}</p>
                      <p className="text-[11px] text-[#5B665F]">
                        {row.specialization}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#141D17]">
                      {row.assignedCount}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#0F401D]">
                      {row.doneCount}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#141D17]">
                      {row.contentCount}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums text-[#141D17]">
                      {row.publishedCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Facebook Performance Table */}
      <section className="rounded-lg border border-[#E4E2D8] bg-white p-6">
        <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
          Published Facebook Post Performance Ledger
        </h2>
        <p className="mt-0.5 text-xs text-[#5B665F]">
          Performance metrics recorded manually from the official CAS Facebook Page
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E2D8] bg-[#F3F2EC] text-[#424E46]">
                <th className="px-3 py-2.5 font-semibold">Post Title</th>
                <th className="px-3 py-2.5 font-semibold">Published</th>
                <th className="px-3 py-2.5 text-right font-semibold">Reach</th>
                <th className="px-3 py-2.5 text-right font-semibold">
                  Reactions
                </th>
                <th className="px-3 py-2.5 text-right font-semibold">
                  Comments
                </th>
                <th className="px-3 py-2.5 text-right font-semibold">Shares</th>
                <th className="px-3 py-2.5 text-right font-semibold">
                  Eng. Rate
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE2]">
              {publishedPosts.map((post) => {
                const reach = post.metrics?.reach ?? 0;
                const eng =
                  (post.metrics?.reactions ?? 0) +
                  (post.metrics?.comments ?? 0) +
                  (post.metrics?.shares ?? 0);
                const rate = reach > 0 ? ((eng / reach) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={post.id}>
                    <td className="px-3 py-3 font-medium text-[#141D17]">
                      {post.title}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-[#5B665F]">
                      {post.publishedAt || post.targetPublishDate}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#141D17]">
                      {reach.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#141D17]">
                      {(post.metrics?.reactions ?? 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#141D17]">
                      {(post.metrics?.comments ?? 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#141D17]">
                      {(post.metrics?.shares ?? 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-[#0F401D]">
                      {rate}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
