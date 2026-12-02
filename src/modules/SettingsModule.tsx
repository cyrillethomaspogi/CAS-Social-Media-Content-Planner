import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useWorkspace } from '../store/useWorkspaceStore';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CasHubLogo } from '../components/CasHubLogo';
import {
  createCasSpreadsheet,
  extractSpreadsheetIdFromInput,
  getSpreadsheetMetadata,
  readSheetPreview,
  syncWorkspaceToSheets,
} from '../services/googleSheets';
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
    activities,
    tasks,
    contents,
    members,
    updateSettings,
    addCategory,
    toggleCategoryActive,
    resetDemoData,
    googleUser,
    sheetsConnected,
    sheetsAuthLoading,
    connectGoogleSheets,
    disconnectGoogleSheets,
    getAccessToken,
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

  const [sheetInput, setSheetInput] = useState(
    settings.linkedSpreadsheetId || ''
  );
  const [newSheetTitle, setNewSheetTitle] = useState(
    'CAS Content Hub — Team Records'
  );
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetSuccess, setSheetSuccess] = useState<string | null>(null);
  const [availableTabs, setAvailableTabs] = useState<string[]>([]);
  const [selectedPreviewTab, setSelectedPreviewTab] = useState<string>('');
  const [previewRows, setPreviewRows] = useState<string[][]>([]);

  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatColor, setNewCatColor] = useState('#0F401D');

  const ensureToken = async (): Promise<string> => {
    const existing = getAccessToken();
    if (existing) return existing;
    const fresh = await connectGoogleSheets();
    if (!fresh) {
      throw new Error('Please sign in with Google to authorize Google Sheets access.');
    }
    return fresh;
  };

  const handleGoogleSignIn = async () => {
    setSheetError(null);
    setSheetSuccess(null);
    try {
      await connectGoogleSheets();
      setSheetSuccess('Connected to Google Sheets.');
    } catch (err: unknown) {
      setSheetError(
        err instanceof Error ? err.message : 'Google sign-in could not be completed.'
      );
    }
  };

  const handleCreateSpreadsheet = async () => {
    setSheetError(null);
    setSheetSuccess(null);
    setSheetBusy(true);
    try {
      const token = await ensureToken();
      const meta = await createCasSpreadsheet(
        token,
        newSheetTitle.trim() || 'CAS Content Hub — Team Records'
      );
      setSheetInput(meta.spreadsheetId);
      setAvailableTabs(meta.sheetTitles);
      setSelectedPreviewTab(meta.sheetTitles[0] || '');
      updateSettings({
        linkedSpreadsheetId: meta.spreadsheetId,
        linkedSpreadsheetTitle: meta.title,
      });
      setSheetSuccess(
        `Created "${meta.title}". Click "Sync Workspace to Sheet" to write current records.`
      );
    } catch (err: unknown) {
      setSheetError(
        err instanceof Error ? err.message : 'Failed to create Google Spreadsheet.'
      );
    } finally {
      setSheetBusy(false);
    }
  };

  const handleConnectExistingSheet = async () => {
    const id = extractSpreadsheetIdFromInput(sheetInput);
    if (!id) {
      setSheetError('Enter a valid Google Spreadsheet ID or URL.');
      return;
    }
    setSheetError(null);
    setSheetSuccess(null);
    setSheetBusy(true);
    try {
      const token = await ensureToken();
      const meta = await getSpreadsheetMetadata(token, id);
      setSheetInput(meta.spreadsheetId);
      setAvailableTabs(meta.sheetTitles);
      setSelectedPreviewTab(meta.sheetTitles[0] || '');
      updateSettings({
        linkedSpreadsheetId: meta.spreadsheetId,
        linkedSpreadsheetTitle: meta.title,
      });
      setSheetSuccess(`Linked spreadsheet "${meta.title}" (${meta.sheetTitles.length} tabs).`);
    } catch (err: unknown) {
      setSheetError(
        err instanceof Error ? err.message : 'Unable to access that spreadsheet.'
      );
    } finally {
      setSheetBusy(false);
    }
  };

  const handlePreviewTab = async (tabName: string) => {
    if (!settings.linkedSpreadsheetId || !tabName) return;
    setSheetError(null);
    setSheetBusy(true);
    try {
      const token = await ensureToken();
      const rows = await readSheetPreview(
        token,
        settings.linkedSpreadsheetId,
        tabName
      );
      setSelectedPreviewTab(tabName);
      setPreviewRows(rows);
    } catch (err: unknown) {
      setSheetError(
        err instanceof Error ? err.message : 'Could not read sheet tab.'
      );
    } finally {
      setSheetBusy(false);
    }
  };

  const executeConfirmedSync = async () => {
    if (!settings.linkedSpreadsheetId) return;
    setSheetError(null);
    setSheetSuccess(null);
    setSheetBusy(true);
    try {
      const token = await ensureToken();
      const result = await syncWorkspaceToSheets(
        token,
        settings.linkedSpreadsheetId,
        { activities, tasks, contents, members }
      );
      updateSettings({ lastSheetSyncAt: result.syncedAt });
      setAvailableTabs([
        'Content Calendar',
        'Task Assignments',
        'Content Materials',
        'Published Archive',
      ]);
      setSheetSuccess(
        `Synchronized ${result.updatedCells} cells to "${result.title}".`
      );
      setConfirmSyncOpen(false);
      await handlePreviewTab('Content Calendar');
    } catch (err: unknown) {
      setSheetError(
        err instanceof Error ? err.message : 'Synchronization failed.'
      );
      setConfirmSyncOpen(false);
    } finally {
      setSheetBusy(false);
    }
  };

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
              Settings &amp; Integrations
            </h1>
            <p className="mt-1 text-sm text-[#424E46]">
              College of Arts and Sciences · City College of Cagayan de Oro — Google Sheets sync, content categories, and preferences.
            </p>
          </div>
        </div>
      </div>

      {/* Google Sheets Integration Panel */}
      <section className="rounded-lg border border-[#E4E2D8] bg-white p-6 space-y-6">
        <div className="flex flex-col gap-4 border-b border-[#ECEAE2] pb-5 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-[#0F401D]" />
              <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                Google Sheets Integration
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#424E46]">
              Connect a Google account to synchronize calendar activities, tasks, content records, and published Facebook reports directly with Google Sheets.
            </p>
          </div>

          <div className="shrink-0">
            {sheetsConnected && googleUser ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-right text-xs">
                  <p className="font-semibold text-[#141D17]">
                    {googleUser.displayName || 'Connected Account'}
                  </p>
                  <p className="text-[#5B665F]">{googleUser.email}</p>
                </div>
                <button
                  type="button"
                  onClick={disconnectGoogleSheets}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Disconnect</span>
                </button>
              </div>
            ) : (
              <GoogleSignInButton
                onClick={handleGoogleSignIn}
                disabled={sheetsAuthLoading}
                label={sheetsAuthLoading ? 'Signing in...' : 'Sign in with Google'}
              />
            )}
          </div>
        </div>

        {sheetError && (
          <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
            {sheetError}
          </div>
        )}

        {sheetSuccess && (
          <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{sheetSuccess}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Option A: Create New Spreadsheet */}
          <div className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#141D17]">
              Create New CAS Content Hub Spreadsheet
            </h3>
            <p className="text-xs text-[#5B665F]">
              Automatically creates tabs for Content Calendar, Task Assignments, Content Materials, and Published Archive.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                className="flex-1 rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                placeholder="Spreadsheet title"
              />
              <button
                type="button"
                disabled={sheetBusy}
                onClick={handleCreateSpreadsheet}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Sheet</span>
              </button>
            </div>
          </div>

          {/* Option B: Link Existing Spreadsheet */}
          <div className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#141D17]">
              Link Existing Google Spreadsheet
            </h3>
            <p className="text-xs text-[#5B665F]">
              Paste a Google Sheets URL or Spreadsheet ID to inspect tabs and synchronize records.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={sheetInput}
                onChange={(e) => setSheetInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
              />
              <button
                type="button"
                disabled={sheetBusy}
                onClick={handleConnectExistingSheet}
                className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC] disabled:opacity-60 whitespace-nowrap"
              >
                Link Sheet
              </button>
            </div>
          </div>
        </div>

        {/* Linked Sheet Controls */}
        {settings.linkedSpreadsheetId && (
          <div className="rounded-md border border-[#E4E2D8] bg-white p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-[#141D17]">
                  Linked Spreadsheet:{' '}
                  <span className="text-[#0F401D]">
                    {settings.linkedSpreadsheetTitle ||
                      settings.linkedSpreadsheetId}
                  </span>
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#5B665F]">
                  ID: {settings.linkedSpreadsheetId}
                  {settings.lastSheetSyncAt
                    ? ` · Last synced ${new Date(
                        settings.lastSheetSyncAt
                      ).toLocaleString()}`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://docs.google.com/spreadsheets/d/${settings.linkedSpreadsheetId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#D5D4CB] px-3 py-1.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  <span>Open in Sheets</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  disabled={sheetBusy}
                  onClick={() => setConfirmSyncOpen(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Sync Workspace to Sheet</span>
                </button>
              </div>
            </div>

            {availableTabs.length > 0 && (
              <div className="space-y-3 border-t border-[#ECEAE2] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-[#424E46]">
                    Read Sheet Tab:
                  </span>
                  {availableTabs.map((tabName) => (
                    <button
                      key={tabName}
                      type="button"
                      onClick={() => handlePreviewTab(tabName)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                        selectedPreviewTab === tabName
                          ? 'border-[#0F401D] bg-[#E6ECE5] text-[#0F401D]'
                          : 'border-[#E4E2D8] bg-[#FAF9F5] text-[#424E46] hover:bg-[#F3F2EC]'
                      }`}
                    >
                      {tabName}
                    </button>
                  ))}
                </div>

                {previewRows.length > 0 && (
                  <div className="overflow-x-auto rounded border border-[#E4E2D8]">
                    <table className="w-full border-collapse text-left text-xs">
                      <tbody>
                        {previewRows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={
                              rIdx === 0
                                ? 'border-b border-[#E4E2D8] bg-[#F3F2EC] font-semibold text-[#141D17]'
                                : 'border-b border-[#ECEAE2] last:border-b-0'
                            }
                          >
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="max-w-[220px] truncate px-3 py-2 text-[#424E46]"
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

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

      {/* Mandatory Confirmation Dialog Before Overwriting Google Sheets Data */}
      <ConfirmDialog
        open={confirmSyncOpen}
        title="Overwrite Google Sheet tabs with current CAS Content Hub records?"
        description={`This will update "${
          settings.linkedSpreadsheetTitle || settings.linkedSpreadsheetId
        }" with the current workspace data.`}
        details={[
          `Content Calendar: ${activities.length} scheduled activities`,
          `Task Assignments: ${tasks.length} team tasks`,
          `Content Materials: ${contents.length} content items`,
          `Published Archive: ${
            contents.filter((c) => c.stage === 'Published (Manual)').length
          } archived posts`,
        ]}
        confirmLabel="Confirm & Sync Sheets"
        cancelLabel="Cancel"
        busy={sheetBusy}
        onConfirm={executeConfirmedSync}
        onCancel={() => setConfirmSyncOpen(false)}
      />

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
