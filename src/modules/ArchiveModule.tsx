import React, { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { ContentMaterial, PostMetrics } from '../types';
import { useWorkspace } from '../store/useWorkspaceStore';
import { ResilientImage } from '../components/ResilientImage';

export const ArchiveModule: React.FC = () => {
  const { contents, activities, categories, members, updatePublishedMetrics } =
    useWorkspace();

  const [tab, setTab] = useState<'posts' | 'activities'>('posts');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [editingMetricsTarget, setEditingMetricsTarget] =
    useState<ContentMaterial | null>(null);
  const [metricsDraft, setMetricsDraft] = useState<PostMetrics>({
    reach: 0,
    reactions: 0,
    comments: 0,
    shares: 0,
    clicks: 0,
  });

  const getMemberName = (id: string) =>
    members.find((m) => m.id === id)?.name || 'Team Member';

  const publishedPosts = useMemo(() => {
    const q = query.toLowerCase().trim();
    return contents
      .filter((c) => c.stage === 'Published (Manual)')
      .filter((c) => categoryFilter === 'ALL' || c.category === categoryFilter)
      .filter(
        (c) =>
          !q ||
          c.title.toLowerCase().includes(q) ||
          c.caption.toLowerCase().includes(q) ||
          c.hashtags.toLowerCase().includes(q)
      )
      .sort((a, b) =>
        (b.publishedAt || b.targetPublishDate).localeCompare(
          a.publishedAt || a.targetPublishDate
        )
      );
  }, [contents, categoryFilter, query]);

  const completedActivities = useMemo(() => {
    const q = query.toLowerCase().trim();
    return activities
      .filter((a) => a.completed)
      .filter((a) => categoryFilter === 'ALL' || a.category === categoryFilter)
      .filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.type.toLowerCase().includes(q)
      );
  }, [activities, categoryFilter, query]);

  const openMetricsEditor = (post: ContentMaterial) => {
    setEditingMetricsTarget(post);
    setMetricsDraft(
      post.metrics || {
        reach: 0,
        reactions: 0,
        comments: 0,
        shares: 0,
        clicks: 0,
      }
    );
  };

  const handleSaveMetrics = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMetricsTarget) return;
    updatePublishedMetrics(editingMetricsTarget.id, metricsDraft);
    setEditingMetricsTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Content Archive
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Searchable repository of manually published CAS Facebook Page posts, permalinks, recorded metrics, and completed team activities.
          </p>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 rounded-md bg-[#F2F1EA] p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab('posts')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'posts'
                ? 'bg-white text-[#0F401D] shadow-xs'
                : 'text-[#5B665F] hover:text-[#141D17]'
            }`}
          >
            Published Facebook Posts ({publishedPosts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('activities')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'activities'
                ? 'bg-white text-[#0F401D] shadow-xs'
                : 'text-[#5B665F] hover:text-[#141D17]'
            }`}
          >
            Completed Activities ({completedActivities.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter archive by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[38px] rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17]"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B665F]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search archive..."
              className="w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] py-2 pl-9 pr-3 text-xs text-[#141D17]"
            />
          </div>
        </div>
      </div>

      {tab === 'posts' ? (
        publishedPosts.length === 0 ? (
          <div className="rounded-lg border border-[#E4E2D8] bg-white p-12 text-center text-sm text-[#5B665F]">
            No published Facebook posts match your filter yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {publishedPosts.map((post) => (
              <article
                key={post.id}
                className="flex flex-col justify-between rounded-lg border border-[#E4E2D8] bg-white p-5"
              >
                <div className="flex gap-4">
                  <div className="h-24 w-28 shrink-0 overflow-hidden rounded-md border border-[#E4E2D8]">
                    <ResilientImage
                      src={post.visualAssetUrl}
                      alt={post.title}
                      title={post.format}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-[#0F401D]">
                      {post.category} · {post.format}
                    </p>
                    <h2 className="mt-1 font-editorial text-lg font-semibold text-[#141D17]">
                      {post.title}
                    </h2>
                    <p className="mt-1 text-xs text-[#5B665F]">
                      Published{' '}
                      <span className="font-mono tabular-nums text-[#141D17]">
                        {post.publishedAt || post.targetPublishDate}
                      </span>{' '}
                      · By {getMemberName(post.ownerId)}
                    </p>
                  </div>
                </div>

                <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[#424E46]">
                  {post.caption}
                </p>

                {/* Metrics Strip */}
                <div className="mt-4 grid grid-cols-4 gap-2 border-y border-[#ECEAE2] py-2.5 text-center">
                  <div>
                    <p className="text-[10px] text-[#5B665F]">Reach</p>
                    <p className="font-mono text-xs font-semibold tabular-nums text-[#141D17]">
                      {(post.metrics?.reach ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#5B665F]">Reactions</p>
                    <p className="font-mono text-xs font-semibold tabular-nums text-[#141D17]">
                      {(post.metrics?.reactions ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#5B665F]">Comments</p>
                    <p className="font-mono text-xs font-semibold tabular-nums text-[#141D17]">
                      {(post.metrics?.comments ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#5B665F]">Shares</p>
                    <p className="font-mono text-xs font-semibold tabular-nums text-[#141D17]">
                      {(post.metrics?.shares ?? 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                  {post.manualPostUrl ? (
                    <a
                      href={post.manualPostUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F401D] hover:underline"
                    >
                      <span>Facebook Post Link</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="text-xs text-[#5B665F]">
                      No URL logged
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => openMetricsEditor(post)}
                    className="rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC] whitespace-nowrap"
                  >
                    Update Metrics
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : completedActivities.length === 0 ? (
        <div className="rounded-lg border border-[#E4E2D8] bg-white p-12 text-center text-sm text-[#5B665F]">
          Completed calendar activities will appear here once marked complete in the Content Calendar.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#E4E2D8] bg-white">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E2D8] bg-[#F3F2EC] font-semibold text-[#424E46]">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Location / Channel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE2]">
              {completedActivities.map((act) => (
                <tr key={act.id}>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#424E46]">
                    {act.date}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#141D17]">
                    {act.title}
                  </td>
                  <td className="px-4 py-3 text-[#424E46]">{act.type}</td>
                  <td className="px-4 py-3 text-[#424E46]">{act.category}</td>
                  <td className="px-4 py-3 text-[#5B665F]">
                    {act.locationOrLink}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Update Facebook Post Metrics Modal */}
      {editingMetricsTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveMetrics}
            className="w-full max-w-md rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3">
              <h3 className="font-editorial text-lg font-semibold text-[#141D17]">
                Record Facebook Post Performance
              </h3>
              <button
                type="button"
                onClick={() => setEditingMetricsTarget(null)}
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#F3F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs text-[#424E46]">
              Update manually observed Facebook Page insights for{' '}
              <strong className="text-[#141D17]">
                {editingMetricsTarget.title}
              </strong>
              .
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              {(
                [
                  ['reach', 'Reach'],
                  ['reactions', 'Reactions'],
                  ['comments', 'Comments'],
                  ['shares', 'Shares'],
                  ['clicks', 'Link Clicks'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-xs font-medium text-[#141D17]">
                    {label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={metricsDraft[field]}
                    onChange={(e) =>
                      setMetricsDraft({
                        ...metricsDraft,
                        [field]: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-xs tabular-nums text-[#141D17]"
                  />
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingMetricsTarget(null)}
                className="rounded-md border border-[#D5D4CB] px-4 py-2 text-xs font-medium text-[#141D17]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
              >
                Save Metrics
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
