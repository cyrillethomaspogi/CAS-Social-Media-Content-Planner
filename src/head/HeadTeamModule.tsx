import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPlus,
  Loader2,
  Mail,
  Save,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  CasProgram,
  normalizeTeamRoles,
  UserProfile,
} from '../services/firebaseClient';
import {
  formatFirestoreTimestamp,
  HeadContentEntryDoc,
  HeadIdeaDoc,
  HeadTaskDoc,
  ManagedUserProfile,
  updateMemberAdminMetadata,
} from '../services/teamHeadFirestore';

interface HeadTeamModuleProps {
  profile: UserProfile;
  users: ManagedUserProfile[];
  tasks: HeadTaskDoc[];
  contents: HeadContentEntryDoc[];
  ideas: HeadIdeaDoc[];
  onAssignTaskToMember: () => void;
}

export const HeadTeamModule: React.FC<HeadTeamModuleProps> = ({
  profile,
  users,
  tasks,
  contents,
  ideas,
  onAssignTaskToMember,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [programFilter, setProgramFilter] = useState<'All' | CasProgram>('All');
  const [roleView, setRoleView] = useState<'members' | 'all'>('members');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  // Admin metadata edit state for Team Members
  const [editProgram, setEditProgram] = useState<CasProgram>('BACOMM');
  const [editSection, setEditSection] = useState('');
  const [editPosition, setEditPosition] = useState('');
  const [editStatus, setEditStatus] = useState<'Active' | 'Suspended'>('Active');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const memberStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        assignedTasks: number;
        completedTasks: number;
        contentCount: number;
        ideaCount: number;
      }
    >();

    users.forEach((u) => {
      const userTasks = tasks.filter(
        (t) =>
          !t.archived &&
          (t.assigneeUid === u.uid || (t.assigneeUids || []).includes(u.uid))
      );
      const completedTasks = userTasks.filter(
        (t) => t.status === 'Completed'
      ).length;
      const contentCount = contents.filter((c) => c.ownerUid === u.uid).length;
      const ideaCount = ideas.filter((i) => i.authorUid === u.uid).length;
      map.set(u.uid, {
        assignedTasks: userTasks.length,
        completedTasks,
        contentCount,
        ideaCount,
      });
    });
    return map;
  }, [users, tasks, contents, ideas]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return users.filter((u) => {
      if (roleView === 'members' && u.role !== 'team_member') return false;
      if (programFilter !== 'All' && u.program !== programFilter) return false;
      if (q) {
        return (
          u.fullName.toLowerCase().includes(q) ||
          (u.nickname || '').toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.section.toLowerCase().includes(q) ||
          u.schoolId.toLowerCase().includes(q) ||
          normalizeTeamRoles(u.teamRoles).join(' ').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, roleView, programFilter, searchTerm]);

  const selectedMember = useMemo(
    () => users.find((u) => u.uid === selectedUid) || null,
    [users, selectedUid]
  );

  useEffect(() => {
    if (!selectedMember) return;
    setEditProgram(selectedMember.program);
    setEditSection(selectedMember.section);
    setEditPosition(selectedMember.teamPosition || '');
    setEditStatus(selectedMember.accountStatus || 'Active');
    setSaveMsg(null);
    setSaveErr(null);
  }, [selectedMember?.uid]);

  const handleSaveAdminInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || selectedMember.role !== 'team_member') return;
    if (!editSection.trim()) {
      setSaveErr('Section cannot be empty.');
      return;
    }
    setSaving(true);
    setSaveErr(null);
    setSaveMsg(null);
    try {
      await updateMemberAdminMetadata(profile, selectedMember, {
        program: editProgram,
        section: editSection,
        teamPosition: editPosition,
        accountStatus: editStatus,
      });
      setSaveMsg('Updated member administrative record.');
    } catch (err: unknown) {
      setSaveErr(
        err instanceof Error
          ? err.message
          : 'Unable to update member record.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Team Management
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Directory of registered CAS Social Media Team accounts, contribution counts, and member supervision.
          </p>
        </div>

        <button
          type="button"
          onClick={onAssignTaskToMember}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
        >
          <ClipboardPlus className="h-3.5 w-3.5" />
          <span>Assign Task</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E4E2D8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#D5D4CB] bg-[#FAF9F5] p-0.5">
            <button
              type="button"
              onClick={() => setRoleView('members')}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                roleView === 'members'
                  ? 'bg-[#0F401D] text-white'
                  : 'text-[#424E46]'
              }`}
            >
              Team Members (
              {users.filter((u) => u.role === 'team_member').length})
            </button>
            <button
              type="button"
              onClick={() => setRoleView('all')}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                roleView === 'all'
                  ? 'bg-[#0F401D] text-white'
                  : 'text-[#424E46]'
              }`}
            >
              All Accounts ({users.length})
            </button>
          </div>

          <select
            value={programFilter}
            onChange={(e) =>
              setProgramFilter(e.target.value as 'All' | CasProgram)
            }
            className="rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs text-[#141D17]"
          >
            <option value="All">All Programs</option>
            <option value="BACOMM">BACOMM</option>
            <option value="BSSW">BSSW</option>
          </select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#5B665F]" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search name, email, section, or ID..."
            className="w-full rounded-md border border-[#D5D4CB] py-2 pr-3 pl-9 text-xs text-[#141D17]"
          />
        </div>
      </div>

      {/* Directory + Inspector Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Table / Cards */}
        <div className="overflow-x-auto rounded-lg border border-[#E4E2D8] bg-white lg:col-span-7">
          {filteredUsers.length === 0 ? (
            <div className="p-10 text-center">
              <Users className="mx-auto h-7 w-7 text-[#9B9E9F]" />
              <p className="mt-2 text-sm font-medium text-[#141D17]">
                No registered members match this filter
              </p>
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E2D8] bg-[#F3F2EC] text-[#424E46]">
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Program &amp; Section</th>
                  <th className="px-4 py-3 font-semibold">School ID</th>
                  <th className="px-4 py-3 font-semibold">Joined</th>
                  <th className="px-4 py-3 font-semibold text-right">Stats</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE2]">
                {filteredUsers.map((u) => {
                  const st = memberStatsMap.get(u.uid);
                  const active = u.uid === selectedUid;
                  const initials = u.fullName
                    .split(' ')
                    .map((p) => p[0])
                    .filter(Boolean)
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();
                  return (
                    <tr
                      key={u.uid}
                      onClick={() => setSelectedUid(u.uid)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-[#F2F7F3]' : 'hover:bg-[#FAF9F5]'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {u.profilePicture ? (
                            <img
                              src={u.profilePicture}
                              alt={u.fullName}
                              referrerPolicy="no-referrer"
                              className="h-8 w-8 shrink-0 rounded-full border border-[#E4E2D8] object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E6ECE5] text-[11px] font-semibold text-[#0F401D]">
                              {initials || 'CM'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#141D17]">
                              {u.fullName}
                              {u.role === 'owner' && (
                                <span className="ml-1.5 text-[10px] font-semibold text-[#6F4D02]">
                                  (Owner)
                                </span>
                              )}
                              {u.role === 'team_head' && (
                                <span className="ml-1.5 text-[10px] font-semibold text-[#6B1422]">
                                  (Team Head)
                                </span>
                              )}
                            </p>
                            <p className="truncate text-[11px] text-[#5B665F]">
                              {u.email}
                            </p>
                            {normalizeTeamRoles(u.teamRoles).length > 0 && (
                              <p className="mt-0.5 truncate text-[11px] font-medium text-[#0F401D]">
                                {normalizeTeamRoles(u.teamRoles).join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#424E46]">
                        {u.program} · {u.section}
                        {u.accountStatus === 'Suspended' && (
                          <span className="block text-[10px] font-semibold text-[#6B1422]">
                            Suspended
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] tabular-nums text-[#424E46]">
                        {u.schoolId}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] tabular-nums text-[#5B665F]">
                        {formatFirestoreTimestamp(u.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] tabular-nums text-[#424E46]">
                        <div>
                          {st?.completedTasks ?? 0}/{st?.assignedTasks ?? 0} tasks
                        </div>
                        <div className="text-[#0F401D]">
                          {st?.contentCount ?? 0} content
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Member Inspector */}
        <div className="lg:col-span-5">
          {!selectedMember ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center rounded-lg border border-dashed border-[#D5D4CB] bg-white p-8 text-center">
              <UserCheck className="h-8 w-8 text-[#9B9E9F]" />
              <p className="mt-3 font-editorial text-lg font-semibold text-[#141D17]">
                Select a team member
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#5B665F]">
                Inspect member tasks, content contributions, and authorized academic/status details.
              </p>
            </div>
          ) : (
            <div className="space-y-5 rounded-lg border border-[#E4E2D8] bg-white p-6">
              <div className="flex items-start gap-3 border-b border-[#ECEAE2] pb-4">
                {selectedMember.profilePicture ? (
                  <img
                    src={selectedMember.profilePicture}
                    alt={selectedMember.fullName}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-full border border-[#E4E2D8] object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E6ECE5] text-sm font-semibold text-[#0F401D]">
                    {selectedMember.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                    {selectedMember.fullName}
                    {selectedMember.nickname?.trim() ? (
                      <span className="ml-1.5 text-xs font-normal text-[#5B665F]">
                        ({selectedMember.nickname.trim()})
                      </span>
                    ) : null}
                  </h2>
                  <p className="flex items-center gap-1 truncate text-xs text-[#5B665F]">
                    <Mail className="h-3 w-3 shrink-0" />
                    <span>{selectedMember.email}</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#424E46]">
                    School ID: {selectedMember.schoolId} · Joined{' '}
                    {formatFirestoreTimestamp(selectedMember.createdAt)}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {normalizeTeamRoles(selectedMember.teamRoles).length > 0 ? (
                      normalizeTeamRoles(selectedMember.teamRoles).map((r) => (
                        <span
                          key={r}
                          className="inline-flex items-center rounded border border-[#C7DEC9] bg-[#F2F7F3] px-2 py-0.5 text-[11px] font-medium text-[#0F401D]"
                        >
                          {r}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-[#5B665F]">
                        No professional team roles assigned (Owner-managed)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Contribution Numbers */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-2.5">
                  <p className="text-[10px] text-[#5B665F]">Tasks Done</p>
                  <p className="mt-0.5 font-editorial text-lg font-semibold tabular-nums text-[#0F401D]">
                    {memberStatsMap.get(selectedMember.uid)?.completedTasks ??
                      0}
                    /
                    {memberStatsMap.get(selectedMember.uid)?.assignedTasks ?? 0}
                  </p>
                </div>
                <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-2.5">
                  <p className="text-[10px] text-[#5B665F]">Content</p>
                  <p className="mt-0.5 font-editorial text-lg font-semibold tabular-nums text-[#141D17]">
                    {memberStatsMap.get(selectedMember.uid)?.contentCount ?? 0}
                  </p>
                </div>
                <div className="rounded border border-[#ECEAE2] bg-[#FAF9F5] p-2.5">
                  <p className="text-[10px] text-[#5B665F]">Ideas</p>
                  <p className="mt-0.5 font-editorial text-lg font-semibold tabular-nums text-[#9A6B06]">
                    {memberStatsMap.get(selectedMember.uid)?.ideaCount ?? 0}
                  </p>
                </div>
              </div>

              {/* Recent Member Tasks */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-[#141D17]">
                  Recent Assigned Tasks
                </h3>
                {tasks.filter(
                  (t) =>
                    !t.archived &&
                    (t.assigneeUid === selectedMember.uid ||
                      (t.assigneeUids || []).includes(selectedMember.uid))
                ).length === 0 ? (
                  <p className="text-xs text-[#5B665F]">
                    No active tasks assigned.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {tasks
                      .filter(
                        (t) =>
                          !t.archived &&
                          (t.assigneeUid === selectedMember.uid ||
                            (t.assigneeUids || []).includes(selectedMember.uid))
                      )
                      .slice(0, 4)
                      .map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-2 rounded border border-[#ECEAE2] px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium text-[#141D17]">
                            {t.title}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-[#0F401D]">
                            {t.status}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Authorized Administrative Info Update (Team Members Only, Role Immutable) */}
              {selectedMember.role === 'team_member' && (
                <form
                  onSubmit={handleSaveAdminInfo}
                  className="space-y-3 border-t border-[#ECEAE2] pt-4"
                >
                  <h3 className="text-xs font-semibold text-[#141D17]">
                    Administrative Member Details
                  </h3>
                  {saveErr && (
                    <p className="text-xs text-[#6B1422]">{saveErr}</p>
                  )}
                  {saveMsg && (
                    <p className="flex items-center gap-1.5 text-xs text-[#0F401D]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{saveMsg}</span>
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#141D17]">
                        Program
                      </label>
                      <select
                        value={editProgram}
                        onChange={(e) =>
                          setEditProgram(e.target.value as CasProgram)
                        }
                        className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="BACOMM">BACOMM</option>
                        <option value="BSSW">BSSW</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#141D17]">
                        Section
                      </label>
                      <input
                        type="text"
                        required
                        value={editSection}
                        onChange={(e) => setEditSection(e.target.value)}
                        className="mt-1 w-full rounded border border-[#D5D4CB] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#141D17]">
                        Team Responsibility Note
                      </label>
                      <input
                        type="text"
                        value={editPosition}
                        onChange={(e) => setEditPosition(e.target.value)}
                        placeholder="e.g., Layout & Captions"
                        className="mt-1 w-full rounded border border-[#D5D4CB] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#141D17]">
                        Account Status
                      </label>
                      <select
                        value={editStatus}
                        onChange={(e) =>
                          setEditStatus(
                            e.target.value as 'Active' | 'Suspended'
                          )
                        }
                        className="mt-1 w-full rounded border border-[#D5D4CB] bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="Active">Active</option>
                        <option value="Suspended">Suspended</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Save Member Details</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
