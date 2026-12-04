import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  CasProgram,
  deleteUserAccountAsOwner,
  deriveSuggestedNamesFromFullName,
  fetchOwnerAdminOverview,
  formatFirestoreErrorMessage,
  OperationType,
  OwnerAdminOverviewResponse,
  updateTeamHeadLimit,
  updateUserProfileAsOwner,
  updateUserRoleAsOwner,
  updateUserStatusAdmin,
  UserProfile,
} from '../services/firebaseClient';

interface OwnerAdminModuleProps {
  profile: UserProfile;
}

const LIMIT_PRESETS = [3, 5, 10, 20] as const;

export const OwnerAdminModule: React.FC<OwnerAdminModuleProps> = ({
  profile,
}) => {
  const [overview, setOverview] = useState<OwnerAdminOverviewResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [limitInput, setLimitInput] = useState<string>('5');
  const [savingLimit, setSavingLimit] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionWarning, setActionWarning] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<
    'all' | 'team_head' | 'team_member' | 'owner'
  >('all');

  // Edit Role modal state
  const [editRoleTarget, setEditRoleTarget] = useState<UserProfile | null>(
    null
  );
  const [editRoleSelection, setEditRoleSelection] = useState<
    'team_member' | 'team_head'
  >('team_member');

  // Option A: Share Google Sign-In Link modal after promotion
  const [promotedShareTarget, setPromotedShareTarget] =
    useState<UserProfile | null>(null);
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);

  // Delete Account modal state
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);

  // Edit Authorized Profile modal state (Owner-only)
  const [editProfileTarget, setEditProfileTarget] =
    useState<UserProfile | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [editProgram, setEditProgram] = useState<CasProgram>('BACOMM');
  const [editSection, setEditSection] = useState('');
  const [editSchoolId, setEditSchoolId] = useState('');
  const [editTeamPosition, setEditTeamPosition] = useState('');

  const formatActionError = (
    err: unknown,
    fallback: string,
    op: OperationType = OperationType.UPDATE,
    path = 'users'
  ) =>
    formatFirestoreErrorMessage(err, {
      operationType: op,
      path,
      currentRole: 'owner',
    }) || fallback;

  const loadOverview = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchOwnerAdminOverview(user);
      setOverview(data);
      setLimitInput(String(data.maxTeamHeads));
    } catch (err: unknown) {
      setLoadError(
        formatActionError(
          err,
          'Unable to load Owner administration overview.',
          OperationType.LIST,
          'users'
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;

    setActionError(null);
    setActionNotice(null);
    setActionWarning(null);

    const parsed = Number(limitInput);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      setActionError(
        'Team Head account limit must be a positive whole integer between 1 and 100.'
      );
      return;
    }

    setSavingLimit(true);
    try {
      const res = await updateTeamHeadLimit(user, parsed);
      setActionNotice(
        `Team Head account limit updated to ${res.maxTeamHeads} (currently ${res.activeTeamHeadCount} active).`
      );
      if (res.warning) {
        setActionWarning(res.warning);
      }
      await loadOverview();
    } catch (err: unknown) {
      setActionError(
        formatActionError(
          err,
          'Unable to update Team Head account limit.',
          OperationType.WRITE,
          'system_config/team_head_limit'
        )
      );
    } finally {
      setSavingLimit(false);
    }
  };

  const openEditRoleModal = (target: UserProfile) => {
    setActionError(null);
    setActionNotice(null);
    setActionWarning(null);
    setEditRoleTarget(target);
    setEditRoleSelection(
      target.role === 'team_head' ? 'team_head' : 'team_member'
    );
  };

  const handleConfirmEditRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !editRoleTarget) return;

    if (editRoleSelection === editRoleTarget.role) {
      setEditRoleTarget(null);
      return;
    }

    setActionError(null);
    setActionNotice(null);
    setActionWarning(null);
    setBusyUid(editRoleTarget.uid);
    try {
      const updated = await updateUserRoleAsOwner(
        user,
        editRoleTarget.uid,
        editRoleSelection
      );
      const targetSnapshot = editRoleTarget;
      setEditRoleTarget(null);

      if (editRoleSelection === 'team_head') {
        setActionNotice(
          `${targetSnapshot.fullName} has been promoted to Team Head. Share the Team Head Google Sign-In link or have them sign in to their account to complete Google verification.`
        );
        setCopiedPortalLink(false);
        setPromotedShareTarget(updated);
      } else {
        setActionNotice(
          `${targetSnapshot.fullName} has been reverted to Team Member. Their profile and content records remain intact.`
        );
      }
      await loadOverview();
    } catch (err: unknown) {
      setActionError(
        formatActionError(
          err,
          'Unable to update user role.',
          OperationType.UPDATE,
          `users/${editRoleTarget.uid}`
        )
      );
    } finally {
      setBusyUid(null);
    }
  };

  const openEditProfileModal = (target: UserProfile) => {
    setActionError(null);
    setActionNotice(null);
    setActionWarning(null);
    const suggested = deriveSuggestedNamesFromFullName(target.fullName);
    setEditProfileTarget(target);
    setEditFirstName(target.firstName?.trim() || suggested.firstName);
    setEditLastName(target.lastName?.trim() || suggested.lastName);
    setEditNickname(target.nickname?.trim() || '');
    setEditProgram(target.program === 'BSSW' ? 'BSSW' : 'BACOMM');
    setEditSection(target.section || '');
    setEditSchoolId(target.schoolId || '');
    setEditTeamPosition(target.teamPosition || '');
  };

  const handleSaveUserProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !editProfileTarget) return;

    setActionError(null);
    setActionNotice(null);
    setActionWarning(null);
    setBusyUid(editProfileTarget.uid);
    try {
      const updated = await updateUserProfileAsOwner(
        user,
        editProfileTarget.uid,
        {
          firstName: editFirstName,
          lastName: editLastName,
          nickname: editNickname,
          program: editProgram,
          section: editSection,
          schoolId: editSchoolId,
          teamPosition: editTeamPosition,
        }
      );
      setEditProfileTarget(null);
      setActionNotice(
        `Updated authorized profile details for ${updated.fullName}.`
      );
      await loadOverview();
    } catch (err: unknown) {
      setActionError(
        formatActionError(
          err,
          'Unable to update user profile.',
          OperationType.UPDATE,
          `users/${editProfileTarget.uid}`
        )
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    const user = auth.currentUser;
    if (!user || !deleteTarget) return;

    setActionError(null);
    setActionNotice(null);
    setActionWarning(null);
    setBusyUid(deleteTarget.uid);
    try {
      const res = await deleteUserAccountAsOwner(user, deleteTarget.uid);
      setDeleteTarget(null);
      setActionNotice(
        `Account for ${res.fullName} (${res.email}) has been deleted. Shared content, tasks, ideas, calendar activities, and historical records were preserved.`
      );
      await loadOverview();
    } catch (err: unknown) {
      setActionError(
        formatActionError(
          err,
          'Unable to delete user account.',
          OperationType.DELETE,
          `users/${deleteTarget.uid}`
        )
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleCopyTeamHeadLink = async (textToCopy: string) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedPortalLink(true);
      setTimeout(() => setCopiedPortalLink(false), 2500);
    } catch {
      setActionError('Unable to copy link to clipboard.');
    }
  };

  const handleToggleStatus = async (
    target: UserProfile,
    nextStatus: 'Active' | 'Suspended'
  ) => {
    const user = auth.currentUser;
    if (!user) return;

    setActionError(null);
    setActionNotice(null);
    setActionWarning(null);
    setBusyUid(target.uid);
    try {
      await updateUserStatusAdmin(user, target.uid, nextStatus);
      setActionNotice(
        `${target.fullName} account has been ${
          nextStatus === 'Active' ? 'reactivated' : 'disabled'
        }.`
      );
      await loadOverview();
    } catch (err: unknown) {
      setActionError(
        formatActionError(
          err,
          'Unable to update account status.',
          OperationType.UPDATE,
          `users/${target.uid}`
        )
      );
    } finally {
      setBusyUid(null);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!overview) return [];
    const q = searchTerm.trim().toLowerCase();
    return overview.users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        (u.nickname || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.schoolId.toLowerCase().includes(q) ||
        u.section.toLowerCase().includes(q)
      );
    });
  }, [overview, roleFilter, searchTerm]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-[#9A6B06]" />
            <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
              Owner Governance &amp; Access Control
            </h1>
          </div>
          <p className="mt-1 text-sm text-[#424E46]">
            Manage the configurable Team Head account limit, promote or remove Team Head roles, and oversee account status across CAS Content Hub.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D5D4CB] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Governance</span>
        </button>
      </div>

      {loadError && (
        <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
          {loadError}
        </div>
      )}

      {actionError && (
        <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-4 py-3 text-xs text-[#6B1422]">
          {actionError}
        </div>
      )}

      {actionWarning && (
        <div className="flex items-start gap-2 rounded-md border border-[#C48F14]/40 bg-[#FCF9EE] px-4 py-3 text-xs text-[#6F4D02]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionWarning}</span>
        </div>
      )}

      {actionNotice && (
        <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-4 py-3 text-xs text-[#0F401D]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {loading && !overview ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-lg border border-[#E4E2D8] bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-[#0F401D]" />
          <p className="mt-2 text-xs text-[#5B665F]">
            Loading Owner governance data...
          </p>
        </div>
      ) : overview ? (
        <>
          {/* Summary + Team Head Account Limit Configuration */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-4 rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                    Team Head Account Limit
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#424E46]">
                    Configure how many active Team Head accounts may exist concurrently. Your Owner account ({profile.fullName}) never counts toward this Team Head limit.
                  </p>
                </div>
                <div className="shrink-0 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] px-3 py-2 text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5B665F]">
                    Active Slots
                  </p>
                  <p
                    className={`font-mono text-lg font-semibold tabular-nums ${
                      overview.overLimit
                        ? 'text-[#6B1422]'
                        : overview.activeTeamHeadCount >= overview.maxTeamHeads
                        ? 'text-[#9A6B06]'
                        : 'text-[#0F401D]'
                    }`}
                  >
                    {overview.activeTeamHeadCount} / {overview.maxTeamHeads}
                  </p>
                </div>
              </div>

              {overview.overLimit && (
                <div className="flex items-start gap-2 rounded-md border border-[#C48F14]/40 bg-[#FCF9EE] px-3.5 py-2.5 text-xs text-[#6F4D02]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Active Team Head accounts ({overview.activeTeamHeadCount}) exceed the configured limit ({overview.maxTeamHeads}). Existing accounts remain intact; new registrations, promotions, and Team Head reactivations are blocked until slots open or the limit is raised.
                  </span>
                </div>
              )}

              <form onSubmit={handleSaveLimit} className="space-y-3">
                <div>
                  <span className="block text-xs font-medium text-[#141D17]">
                    Quick Limit Presets
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {LIMIT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setLimitInput(String(preset))}
                        className={`rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                          Number(limitInput) === preset
                            ? 'border-[#0F401D] bg-[#E6ECE5] text-[#0F401D]'
                            : 'border-[#D5D4CB] bg-[#FAF9F5] text-[#424E46] hover:bg-white'
                        }`}
                      >
                        {preset} Team Heads
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="sm:w-48">
                    <label
                      htmlFor="team-head-limit-input"
                      className="block text-xs font-medium text-[#141D17]"
                    >
                      Custom Positive Integer (1–100)
                    </label>
                    <input
                      id="team-head-limit-input"
                      type="number"
                      min={1}
                      max={100}
                      step={1}
                      required
                      value={limitInput}
                      onChange={(e) => setLimitInput(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 font-mono text-sm text-[#141D17]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingLimit}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                  >
                    {savingLimit ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Save Team Head Limit</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Permanent Owner Anchor Card */}
            <section className="space-y-3 rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#0F401D]" />
                <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                  Verified Owner Security Anchor
                </h2>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between border-b border-[#ECEAE2] pb-2">
                  <span className="text-[#5B665F]">Owner Name</span>
                  <span className="font-semibold text-[#141D17]">
                    {overview.ownerConfig?.ownerName || profile.fullName}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#ECEAE2] pb-2">
                  <span className="text-[#5B665F]">Bound Firebase UID</span>
                  <span className="font-mono text-[11px] text-[#141D17]">
                    {overview.ownerConfig?.ownerUid || profile.uid}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#ECEAE2] pb-2">
                  <span className="text-[#5B665F]">Total Team Head Accounts</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {overview.totalTeamHeadCount} ({overview.activeTeamHeadCount}{' '}
                    active)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B665F]">Total Registered Users</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {overview.users.length}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Account Role & Status Governance Table */}
          <section className="space-y-4 rounded-lg border border-[#E4E2D8] bg-white p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                  Account Roles &amp; Team Head Access
                </h2>
                <p className="text-xs text-[#5B665F]">
                  Edit user roles between Team Member and Team Head (within the configured limit), disable/reactivate access, or remove accounts while preserving team records.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={roleFilter}
                  onChange={(e) =>
                    setRoleFilter(
                      e.target.value as
                        | 'all'
                        | 'team_head'
                        | 'team_member'
                        | 'owner'
                    )
                  }
                  className="rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs text-[#141D17]"
                >
                  <option value="all">All Roles</option>
                  <option value="team_head">Team Heads</option>
                  <option value="team_member">Team Members</option>
                  <option value="owner">Owner</option>
                </select>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-2 left-3 h-3.5 w-3.5 text-[#5B665F]" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search user, email, ID..."
                    className="w-full rounded-md border border-[#D5D4CB] py-1.5 pr-3 pl-8 text-xs text-[#141D17]"
                  />
                </div>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="py-10 text-center">
                <Users className="mx-auto h-7 w-7 text-[#9B9E9F]" />
                <p className="mt-2 text-xs font-medium text-[#5B665F]">
                  No user accounts match the current filter.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-md border border-[#E4E2D8]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E2D8] bg-[#F3F2EC] text-[#424E46]">
                      <th className="px-4 py-3 font-semibold">Account</th>
                      <th className="px-4 py-3 font-semibold">Portal Access</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">
                        Owner Governance Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE2]">
                    {filteredUsers.map((u) => {
                      const isTargetOwner =
                        u.role === 'owner' || u.isOwner === true;
                      const isSuspended = u.accountStatus === 'Suspended';
                      const isBusy = busyUid === u.uid;

                      return (
                        <tr key={u.uid} className="hover:bg-[#FAF9F5]">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#141D17]">
                              {u.fullName}
                              {u.nickname?.trim() ? (
                                <span className="ml-1.5 font-normal text-[#5B665F]">
                                  ({u.nickname.trim()})
                                </span>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-[#5B665F]">
                              {u.email} · {u.program} {u.section} ({u.schoolId})
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            {isTargetOwner ? (
                              <span className="inline-flex items-center gap-1 rounded border border-[#C48F14]/50 bg-[#FCF9EE] px-2 py-0.5 text-[11px] font-semibold text-[#6F4D02]">
                                <Crown className="h-3 w-3" />
                                <span>Owner</span>
                              </span>
                            ) : u.role === 'team_head' ? (
                              <span className="inline-flex items-center gap-1 rounded border border-[#E6C4C8] bg-[#FDF4F4] px-2 py-0.5 text-[11px] font-semibold text-[#6B1422]">
                                <ShieldCheck className="h-3 w-3" />
                                <span>Team Head</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded border border-[#C7DEC9] bg-[#F2F7F3] px-2 py-0.5 text-[11px] font-medium text-[#0F401D]">
                                Team Member
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-[11px] font-semibold ${
                                isSuspended
                                  ? 'text-[#6B1422]'
                                  : 'text-[#0F401D]'
                              }`}
                            >
                              {u.accountStatus || 'Active'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              {isTargetOwner ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5B665F]">
                                  <Lock className="h-3 w-3" />
                                  <span>Protected Owner UID</span>
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openEditProfileModal(u)}
                                    className="inline-flex items-center gap-1 rounded border border-[#D5D4CB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#141D17] hover:border-[#0F401D] hover:text-[#0F401D] disabled:opacity-50"
                                  >
                                    <Edit3 className="h-3 w-3" />
                                    <span>Edit Profile</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openEditRoleModal(u)}
                                    className="inline-flex items-center gap-1 rounded border border-[#0F401D] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F401D] hover:bg-[#F2F7F3] disabled:opacity-50"
                                  >
                                    <ShieldCheck className="h-3 w-3" />
                                    <span>Edit Role</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleToggleStatus(
                                        u,
                                        isSuspended ? 'Active' : 'Suspended'
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium disabled:opacity-50 ${
                                      isSuspended
                                        ? 'border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D] hover:bg-[#E6ECE5]'
                                        : 'border-[#E7D8B0] bg-[#FCF7E8] text-[#6F4D02] hover:bg-[#F6EAC7]'
                                    }`}
                                  >
                                    <UserMinus className="h-3 w-3" />
                                    <span>
                                      {isSuspended ? 'Reactivate' : 'Disable'}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setActionError(null);
                                      setDeleteTarget(u);
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-[#E6C4C8] bg-[#FDF4F4] px-2.5 py-1 text-[11px] font-medium text-[#6B1422] hover:bg-[#FAE8E8] disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span>Delete Account</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {/* Edit User Role Modal */}
      {editRoleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-role-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="edit-role-modal-title"
                  className="font-editorial text-xl font-semibold text-[#141D17]"
                >
                  Edit User Role
                </h3>
                <p className="mt-0.5 text-xs text-[#5B665F]">
                  {editRoleTarget.fullName} · {editRoleTarget.email}
                </p>
              </div>
              <button
                type="button"
                disabled={busyUid === editRoleTarget.uid}
                onClick={() => setEditRoleTarget(null)}
                aria-label="Close edit role dialog"
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#FAF9F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmEditRole} className="mt-5 space-y-4">
              <div className="space-y-2.5">
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-md border p-3.5 transition-colors ${
                    editRoleSelection === 'team_member'
                      ? 'border-[#0F401D] bg-[#F2F7F3]'
                      : 'border-[#E4E2D8] bg-[#FAF9F5]'
                  }`}
                >
                  <input
                    type="radio"
                    name="user-role"
                    value="team_member"
                    checked={editRoleSelection === 'team_member'}
                    onChange={() => setEditRoleSelection('team_member')}
                    className="mt-0.5 accent-[#0F401D]"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#141D17]">
                      Team Member
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#424E46]">
                      Standard CAS member workspace access. Preserves existing profile and content records when reverting a Team Head.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-md border p-3.5 transition-colors ${
                    editRoleSelection === 'team_head'
                      ? 'border-[#6B1422] bg-[#FDF4F4]'
                      : 'border-[#E4E2D8] bg-[#FAF9F5]'
                  }`}
                >
                  <input
                    type="radio"
                    name="user-role"
                    value="team_head"
                    checked={editRoleSelection === 'team_head'}
                    onChange={() => setEditRoleSelection('team_head')}
                    className="mt-0.5 accent-[#6B1422]"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#141D17]">
                      Team Head
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#424E46]">
                      Grants Team Head Portal access (uses 1 slot of{' '}
                      {overview?.activeTeamHeadCount ?? 0}/
                      {overview?.maxTeamHeads ?? 5} active limit). User will sign in with Google to enter the Team Head Portal.
                    </p>
                  </div>
                </label>
              </div>

              {actionError && (
                <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3 py-2 text-xs text-[#6B1422]">
                  {actionError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 border-t border-[#ECEAE2] pt-4">
                <button
                  type="button"
                  disabled={busyUid === editRoleTarget.uid}
                  onClick={() => setEditRoleTarget(null)}
                  className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyUid === editRoleTarget.uid}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {busyUid === editRoleTarget.uid && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Save Role</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Option A: Share Team Head Google Sign-In Link After Promotion */}
      {promotedShareTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="promoted-share-title"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="promoted-share-title"
                    className="font-editorial text-xl font-semibold text-[#141D17]"
                  >
                    Team Head Access Granted
                  </h3>
                  <p className="mt-0.5 text-xs text-[#424E46]">
                    <strong>{promotedShareTarget.fullName}</strong> (
                    {promotedShareTarget.email}) has been promoted to Team Head.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPromotedShareTarget(null)}
                aria-label="Close confirmation"
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#FAF9F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-md border border-[#E7D8B0] bg-[#FCF7E8] px-4 py-3 text-xs leading-relaxed text-[#6F4D02]">
              Share the Team Head Google Sign-In link below via Messenger or the team group chat (GC). If they open their existing login access, CAS Content Hub will also automatically prompt them to sign in with Google.
            </div>

            <div className="mt-4 space-y-2">
              <label className="block text-xs font-medium text-[#141D17]">
                Team Head Google Sign-In Link
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/teamhead`}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 font-mono text-xs text-[#141D17]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyTeamHeadLink(
                      `${window.location.origin}/teamhead`
                    )
                  }
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
                >
                  {copiedPortalLink ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied Link!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#ECEAE2] pt-4">
              <a
                href="/teamhead"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F401D] hover:underline"
              >
                <span>Preview Portal Page</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => setPromotedShareTarget(null)}
                className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete User Account Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E6C4C8] bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E6C4C8] bg-[#FDF4F4] text-[#6B1422]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="delete-account-title"
                  className="font-editorial text-xl font-semibold text-[#6B1422]"
                >
                  Delete User Account
                </h3>
                <p className="mt-1 text-xs text-[#424E46]">
                  You are about to permanently remove login access for:
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3.5 text-xs">
              <p className="font-semibold text-[#141D17]">
                {deleteTarget.fullName}
              </p>
              <p className="mt-0.5 text-[#5B665F]">{deleteTarget.email}</p>
              <p className="mt-1 text-[11px] text-[#5B665F]">
                Current Role:{' '}
                <strong className="text-[#141D17]">
                  {deleteTarget.role === 'team_head'
                    ? 'Team Head'
                    : 'Team Member'}
                </strong>
              </p>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#424E46]">
              Deleting this account immediately removes their CAS Content Hub profile, personal preferences, and workspace access. All shared team content, tasks, ideas, calendar activities, and historical records created by this user will be preserved.
            </p>

            {actionError && (
              <div className="mt-3 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3 py-2 text-xs text-[#6B1422]">
                {actionError}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2.5 border-t border-[#ECEAE2] pt-4">
              <button
                type="button"
                disabled={busyUid === deleteTarget.uid}
                onClick={() => setDeleteTarget(null)}
                className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyUid === deleteTarget.uid}
                onClick={() => void handleConfirmDeleteAccount()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#6B1422] px-4 py-2 text-xs font-medium text-white hover:bg-[#520F1A] disabled:opacity-60"
              >
                {busyUid === deleteTarget.uid ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>Delete Account</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Only Edit Authorized User Profile Modal */}
      {editProfileTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-modal-title"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="edit-profile-modal-title"
                  className="font-editorial text-xl font-semibold text-[#141D17]"
                >
                  Edit User Profile
                </h3>
                <p className="mt-0.5 text-xs text-[#5B665F]">
                  {editProfileTarget.fullName} · {editProfileTarget.email}
                </p>
              </div>
              <button
                type="button"
                disabled={busyUid === editProfileTarget.uid}
                onClick={() => setEditProfileTarget(null)}
                aria-label="Close edit profile dialog"
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#FAF9F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUserProfile} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    First Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    disabled={busyUid === editProfileTarget.uid}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#141D17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Last Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={editLastName}
                    onChange={(e) => setEditLastName(e.target.value)}
                    disabled={busyUid === editProfileTarget.uid}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#141D17]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Nickname
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={editNickname}
                    onChange={(e) => setEditNickname(e.target.value)}
                    disabled={busyUid === editProfileTarget.uid}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#141D17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    School ID
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={editSchoolId}
                    onChange={(e) => setEditSchoolId(e.target.value)}
                    disabled={busyUid === editProfileTarget.uid}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 font-mono text-xs text-[#141D17]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Program
                  </label>
                  <select
                    value={editProgram}
                    onChange={(e) => setEditProgram(e.target.value as CasProgram)}
                    disabled={busyUid === editProfileTarget.uid}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
                  >
                    <option value="BACOMM">BACOMM</option>
                    <option value="BSSW">BSSW</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141D17]">
                    Section
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={editSection}
                    onChange={(e) => setEditSection(e.target.value)}
                    disabled={busyUid === editProfileTarget.uid}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#141D17]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Team Responsibility Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={editTeamPosition}
                  onChange={(e) => setEditTeamPosition(e.target.value)}
                  disabled={busyUid === editProfileTarget.uid}
                  placeholder="e.g. Publication Lead & Caption Review"
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-xs text-[#141D17]"
                />
              </div>

              {actionError && (
                <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3 py-2 text-xs text-[#6B1422]">
                  {actionError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 border-t border-[#ECEAE2] pt-4">
                <button
                  type="button"
                  disabled={busyUid === editProfileTarget.uid}
                  onClick={() => setEditProfileTarget(null)}
                  className="rounded-md border border-[#D5D4CB] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyUid === editProfileTarget.uid}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {busyUid === editProfileTarget.uid ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Save Profile</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
