import React, { useEffect, useState } from 'react';
import {
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useWorkspace } from '../store/useWorkspaceStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CasHubLogo } from '../components/CasHubLogo';
import {
  fetchTeamHeadRegistrationStatus,
  setTeamHeadRegistrationOpen,
} from '../services/firebaseClient';

export const SettingsModule: React.FC = () => {
  const {
    currentRole,
    authenticatedProfile,
    settings,
    categories,
    updateSettings,
    addCategory,
    toggleCategoryActive,
    resetDemoData,
  } = useWorkspace();

  const isTeamHead = currentRole === 'Team Head';

  const [headRegOpen, setHeadRegOpen] = useState<boolean>(true);
  const [headRegLoading, setHeadRegLoading] = useState<boolean>(false);
  const [headRegSaving, setHeadRegSaving] = useState<boolean>(false);
  const [headRegNotice, setHeadRegNotice] = useState<string | null>(null);
  const [headRegError, setHeadRegError] = useState<string | null>(null);

  useEffect(() => {
    if (!isTeamHead || !authenticatedProfile) return;
    let active = true;
    setHeadRegLoading(true);
    fetchTeamHeadRegistrationStatus()
      .then((open) => {
        if (active) setHeadRegOpen(open);
      })
      .catch(() => {
        // Non-fatal fallback
      })
      .finally(() => {
        if (active) setHeadRegLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isTeamHead, authenticatedProfile]);

  const handleToggleTeamHeadRegistration = async () => {
    if (!authenticatedProfile || authenticatedProfile.role !== 'team_head') {
      return;
    }
    setHeadRegSaving(true);
    setHeadRegError(null);
    setHeadRegNotice(null);
    const nextValue = !headRegOpen;
    try {
      const saved = await setTeamHeadRegistrationOpen(
        authenticatedProfile,
        nextValue
      );
      setHeadRegOpen(saved);
      setHeadRegNotice(
        saved
          ? 'Team Head account registration is now OPEN. New Google accounts can register at /teamhead.'
          : 'New Team Head account registration is now TURNED OFF. Existing Team Heads can still sign in.'
      );
    } catch (err: unknown) {
      setHeadRegError(
        err instanceof Error
          ? err.message
          : 'Unable to update Team Head registration setting.'
      );
    } finally {
      setHeadRegSaving(false);
    }
  };

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatColor, setNewCatColor] = useState('#0F401D');

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    addCategory({
      name: newCatName.trim(),
      description: newCatDesc.trim() || 'CAS Content category',
      colorHex: newCatColor,
      active: true,
    });
    setNewCatName('');
    setNewCatDesc('');
  };

  return (
    <div className="space-y-8">
      {/* Header with Unaltered Institutional Seal */}
      <div className="flex flex-col gap-5 border-b border-[#E4E2D8] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <CasHubLogo size={76} className="shrink-0" />
          <div>
            <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
              Settings &amp; Preferences
            </h1>
            <p className="mt-1 text-sm text-[#424E46]">
              College of Arts and Sciences · City College of Cagayan de Oro — Content categories, registration controls, and preferences.
            </p>
          </div>
        </div>
      </div>

      {/* Workspace Preferences & Content Categories */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Preferences */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-4 lg:col-span-5">
          <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
            Workspace Preferences
          </h2>

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Academic Term / Semester
            </label>
            <input
              type="text"
              disabled={!isTeamHead}
              value={settings.academicTerm}
              onChange={(e) =>
                updateSettings({ academicTerm: e.target.value })
              }
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17] disabled:bg-[#F3F2EC]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Official CAS Facebook Page Label
            </label>
            <input
              type="text"
              disabled={!isTeamHead}
              value={settings.pageName}
              onChange={(e) => updateSettings({ pageName: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17] disabled:bg-[#F3F2EC]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Default Calendar View
            </label>
            <select
              value={settings.defaultCalendarView}
              onChange={(e) =>
                updateSettings({
                  defaultCalendarView: e.target.value as
                    | 'month'
                    | 'week'
                    | 'day',
                })
              }
              className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
            >
              <option value="month">Monthly Grid</option>
              <option value="week">Weekly View</option>
              <option value="day">Daily Schedule</option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 pt-2 text-xs text-[#424E46]">
            <input
              type="checkbox"
              checked={settings.manualPublishReminder}
              onChange={(e) =>
                updateSettings({ manualPublishReminder: e.target.checked })
              }
              className="h-4 w-4 accent-[#0F401D]"
            />
            <span>
              Show manual Facebook publishing reminder banner in Content Management
            </span>
          </label>

          {isTeamHead && (
            <div className="space-y-4 border-t border-[#ECEAE2] pt-4">
              <div className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-[#6B1422]" />
                      <h3 className="text-xs font-semibold text-[#141D17]">
                        Team Head Account Registration
                      </h3>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#424E46]">
                      {headRegLoading
                        ? 'Checking registration status...'
                        : headRegOpen
                        ? 'Open: Any new Google account can register at /teamhead. Turn this off anytime to stop adding new Team Head accounts.'
                        : 'Turned Off: Adding new Team Head accounts at /teamhead is disabled. Existing Team Heads can still sign in.'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold whitespace-nowrap ${
                      headRegOpen ? 'text-[#0F401D]' : 'text-[#6B1422]'
                    }`}
                  >
                    {headRegOpen ? 'Open' : 'Turned Off'}
                  </span>
                </div>

                {headRegError && (
                  <p className="text-[11px] text-[#6B1422]">{headRegError}</p>
                )}
                {headRegNotice && (
                  <p className="text-[11px] font-medium text-[#0F401D]">
                    {headRegNotice}
                  </p>
                )}

                <button
                  type="button"
                  disabled={headRegLoading || headRegSaving}
                  onClick={() => void handleToggleTeamHeadRegistration()}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    headRegOpen
                      ? 'border-[#6B1422] bg-white text-[#6B1422] hover:bg-[#FDF4F4]'
                      : 'border-[#0F401D] bg-[#0F401D] text-white hover:bg-[#0A2E14]'
                  } disabled:opacity-60`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    {headRegSaving
                      ? 'Updating...'
                      : headRegOpen
                      ? 'Turn Off Team Head Registration'
                      : 'Enable Team Head Registration'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E6C4C8] px-3 py-2 text-xs font-medium text-[#6B1422] hover:bg-[#FDF4F4]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear Local Workspace Records</span>
              </button>
            </div>
          )}
        </section>

        {/* Content Categories */}
        <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-4 lg:col-span-7">
          <div>
            <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
              CAS Content Categories
            </h2>
            <p className="text-xs text-[#5B665F]">
              Subtle color-coded categories shared across Calendar, Ideas, Tasks, and Archive.
            </p>
          </div>

          <div className="divide-y divide-[#ECEAE2] border-y border-[#ECEAE2]">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{ backgroundColor: cat.colorHex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#141D17]">
                      {cat.name}
                    </p>
                    <p className="truncate text-xs text-[#5B665F]">
                      {cat.description}
                    </p>
                  </div>
                </div>

                {isTeamHead ? (
                  <button
                    type="button"
                    onClick={() => toggleCategoryActive(cat.id)}
                    className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium ${
                      cat.active
                        ? 'border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]'
                        : 'border-[#E4E2D8] bg-[#FAF9F5] text-[#5B665F]'
                    }`}
                  >
                    {cat.active ? 'Active' : 'Archived'}
                  </button>
                ) : (
                  <span className="text-xs text-[#5B665F]">
                    {cat.active ? 'Active' : 'Archived'}
                  </span>
                )}
              </div>
            ))}
          </div>

          {isTeamHead && (
            <form
              onSubmit={handleAddCategory}
              className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-12"
            >
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category name"
                className="rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17] sm:col-span-4"
              />
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Brief description"
                className="rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17] sm:col-span-5"
              />
              <input
                type="color"
                aria-label="Category color"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="h-9 w-full rounded-md border border-[#D5D4CB] bg-white p-1 sm:col-span-1"
              />
              <button
                type="submit"
                className="rounded-md bg-[#0F401D] px-3 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] sm:col-span-2 whitespace-nowrap"
              >
                Add Category
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Clear Workspace Data Confirmation */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="Clear local workspace records?"
        description="This clears locally stored calendar activities, tasks, ideas, and content records in your browser so the workspace starts empty."
        confirmLabel="Clear Records"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => {
          resetDemoData();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};
