import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  auth,
  fetchOwnerAdminOverview,
  OwnerAdminOverviewResponse,
  updateTeamHeadLimit,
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
        err instanceof Error
          ? err.message
          : 'Unable to load Owner administration overview.'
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
        err instanceof Error
          ? err.message
          : 'Unable to update Team Head account limit.'
      );
    } finally {
      setSavingLimit(false);
    }
  };

  const handleChangeRole = async (
    target: UserProfile,
    nextRole: 'team_head' | 'team_member'
  ) => {
    const user = auth.currentUser;
    if (!user) return;

    setActionError(null);
    setActionNotice(null);
    setActionWarning(null);
    setBusyUid(target.uid);
    try {
      await updateUserRoleAsOwner(user, target.uid, nextRole);
      setActionNotice(
        `${target.fullName} is now assigned the ${
          nextRole === 'team_head' ? 'Team Head' : 'Team Member'
        } role.`
      );
      await loadOverview();
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update user role.'
      );
    } finally {
      setBusyUid(null);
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
        err instanceof Error ? err.message : 'Unable to update account status.'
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
                  Promote verified Google accounts to Team Head (within the configured limit), revert Team Heads to Team Member, or disable/reactivate access.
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
                      <th className="px-4 py-3 font-semibold">Provider</th>
                      <th className="px-4 py-3 font-semibold">Role</th>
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
                            </p>
                            <p className="text-[11px] text-[#5B665F]">
                              {u.email} · {u.program} {u.section} ({u.schoolId})
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[11px] text-[#424E46]">
                            {u.authProvider === 'password'
                              ? 'Email & Password'
                              : 'Google Sign-In'}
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
                            {isTargetOwner ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5B665F]">
                                <Lock className="h-3 w-3" />
                                <span>Protected Owner UID</span>
                              </span>
                            ) : (
                              <div className="inline-flex flex-wrap items-center justify-end gap-2">
                                {u.role === 'team_head' ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleChangeRole(u, 'team_member')
                                    }
                                    className="rounded border border-[#D5D4CB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#141D17] hover:bg-[#F3F2EC] disabled:opacity-50"
                                  >
                                    Remove Team Head
                                  </button>
                                ) : u.authProvider === 'google.com' ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleChangeRole(u, 'team_head')
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-[#0F401D] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F401D] hover:bg-[#F2F7F3] disabled:opacity-50"
                                  >
                                    <UserCheck className="h-3 w-3" />
                                    <span>Assign Team Head</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-[#5B665F]">
                                    Google Sign-In required for Team Head
                                  </span>
                                )}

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
                                      : 'border-[#E6C4C8] bg-[#FDF4F4] text-[#6B1422] hover:bg-[#FAE8E8]'
                                  }`}
                                >
                                  <UserMinus className="h-3 w-3" />
                                  <span>
                                    {isSuspended ? 'Reactivate' : 'Disable'}
                                  </span>
                                </button>
                              </div>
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
        </>
      ) : null}
    </div>
  );
};
