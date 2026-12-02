import React, { useMemo, useState } from 'react';
import {
  Archive,
  ExternalLink,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { UserProfile } from '../services/firebaseClient';
import {
  archiveOrRestoreContent,
  deleteArchivedContentMetadata,
  deleteIdeaDoc,
  formatFirestoreTimestamp,
  HeadContentEntryDoc,
  HeadIdeaDoc,
  updateHeadIdea,
} from '../services/teamHeadFirestore';

interface HeadArchiveModuleProps {
  profile: UserProfile;
  contents: HeadContentEntryDoc[];
  ideas: HeadIdeaDoc[];
  categoryNames: string[];
}

export const HeadArchiveModule: React.FC<HeadArchiveModuleProps> = ({
  profile,
  contents,
  ideas,
  categoryNames,
}) => {
  const [tab, setTab] = useState<'content' | 'ideas'>('content');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [busy, setBusy] = useState(false);
  const [deleteContentTarget, setDeleteContentTarget] =
    useState<HeadContentEntryDoc | null>(null);
  const [deleteIdeaTarget, setDeleteIdeaTarget] = useState<HeadIdeaDoc | null>(
    null
  );

  const archivedContents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return contents.filter((c) => {
      if (!c.archived) return false;
      if (categoryFilter !== 'All' && c.category !== categoryFilter)
        return false;
      if (q) {
        return (
          c.title.toLowerCase().includes(q) ||
          c.ownerName.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [contents, categoryFilter, searchTerm]);

  const archivedIdeas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return ideas.filter((i) => {
      if (i.status !== 'Archived') return false;
      if (categoryFilter !== 'All' && i.suggestedCategory !== categoryFilter)
        return false;
      if (q) {
        return (
          i.title.toLowerCase().includes(q) ||
          i.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [ideas, categoryFilter, searchTerm]);

  const handleRestoreContent = async (item: HeadContentEntryDoc) => {
    setBusy(true);
    try {
      await archiveOrRestoreContent(profile, item, false);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteContent = async () => {
    if (!deleteContentTarget) return;
    setBusy(true);
    try {
      await deleteArchivedContentMetadata(profile, deleteContentTarget);
      setDeleteContentTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreIdea = async (idea: HeadIdeaDoc) => {
    setBusy(true);
    try {
      await updateHeadIdea(
        profile,
        idea.id,
        { status: 'New Idea' },
        'Restored idea from archive'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteIdea = async () => {
    if (!deleteIdeaTarget) return;
    setBusy(true);
    try {
      await deleteIdeaDoc(profile, deleteIdeaTarget);
      setDeleteIdeaTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E4E2D8] pb-5">
        <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
          Content Archive
        </h1>
        <p className="mt-1 text-sm text-[#424E46]">
          Review archived content entries and ideas. Archiving or deleting hub metadata never deletes your Google Docs or Google Drive files.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-md border border-[#D5D4CB] bg-[#FAF9F5] p-0.5">
          <button
            type="button"
            onClick={() => setTab('content')}
            className={`rounded px-3 py-1.5 text-xs font-medium ${
              tab === 'content'
                ? 'bg-[#0F401D] text-white'
                : 'text-[#424E46]'
            }`}
          >
            Archived Content ({archivedContents.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ideas')}
            className={`rounded px-3 py-1.5 text-xs font-medium ${
              tab === 'ideas' ? 'bg-[#0F401D] text-white' : 'text-[#424E46]'
            }`}
          >
            Archived Ideas ({archivedIdeas.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-md border border-[#D5D4CB] bg-white px-2.5 py-2 text-xs"
          >
            <option value="All">All Categories</option>
            {categoryNames.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="relative w-60">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#5B665F]" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search archive..."
              className="w-full rounded-md border border-[#D5D4CB] py-2 pr-3 pl-9 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Archive List */}
      {tab === 'content' ? (
        archivedContents.length === 0 ? (
          <div className="rounded-lg border border-[#E4E2D8] bg-white p-10 text-center">
            <Archive className="mx-auto h-7 w-7 text-[#9B9E9F]" />
            <p className="mt-2 text-sm font-medium text-[#141D17]">
              No archived content entries
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#ECEAE2] rounded-lg border border-[#E4E2D8] bg-white">
            {archivedContents.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-[#141D17]">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#5B665F]">
                    {item.category} · Creator: {item.ownerName} · Status:{' '}
                    {item.status} · Archived{' '}
                    {item.archivedAt
                      ? new Date(item.archivedAt).toLocaleDateString()
                      : formatFirestoreTimestamp(item.updatedAt)}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {item.googleDocUrl && (
                      <a
                        href={item.googleDocUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#0F401D] hover:underline"
                      >
                        <span>Google Doc</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {item.driveAssets.length > 0 && (
                      <span className="text-[#424E46]">
                        {item.driveAssets.length} Google Drive file(s) preserved
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRestoreContent(item)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#0F401D] bg-white px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeleteContentTarget(item)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3 py-1.5 text-xs font-medium text-[#6B1422] hover:bg-[#F9E6E8]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : archivedIdeas.length === 0 ? (
        <div className="rounded-lg border border-[#E4E2D8] bg-white p-10 text-center">
          <Archive className="mx-auto h-7 w-7 text-[#9B9E9F]" />
          <p className="mt-2 text-sm font-medium text-[#141D17]">
            No archived ideas
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#ECEAE2] rounded-lg border border-[#E4E2D8] bg-white">
          {archivedIdeas.map((idea) => (
            <div
              key={idea.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#141D17]">
                  {idea.title}
                </p>
                <p className="text-xs text-[#5B665F]">
                  {idea.suggestedCategory} · By {idea.authorName} · Submitted{' '}
                  {idea.dateSubmitted}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRestoreIdea(idea)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#0F401D] bg-white px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restore</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setDeleteIdeaTarget(idea)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3 py-1.5 text-xs font-medium text-[#6B1422] hover:bg-[#F9E6E8]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteContentTarget)}
        title="Permanently delete content record?"
        description={`Delete "${deleteContentTarget?.title || ''}" from CAS Content Hub? Its Google Docs and Google Drive files will NOT be deleted.`}
        confirmLabel="Delete Metadata"
        destructive
        busy={busy}
        onConfirm={() => void handleConfirmDeleteContent()}
        onCancel={() => setDeleteContentTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteIdeaTarget)}
        title="Permanently delete archived idea?"
        description={`Delete "${deleteIdeaTarget?.title || ''}"? This cannot be undone.`}
        confirmLabel="Delete Idea"
        destructive
        busy={busy}
        onConfirm={() => void handleConfirmDeleteIdea()}
        onCancel={() => setDeleteIdeaTarget(null)}
      />
    </div>
  );
};
