import React, { useState } from 'react';
import { Mail, Plus, UserCheck, X } from 'lucide-react';
import { UserRole } from '../types';
import { useWorkspace } from '../store/useWorkspaceStore';

export const TeamModule: React.FC = () => {
  const {
    members,
    tasks,
    contents,
    currentRole,
    currentUser,
    addTeamMember,
    updateTeamMember,
    setActiveUserById,
  } = useWorkspace();

  const isTeamHead = currentRole === 'Team Head';
  const [modalOpen, setModalOpen] = useState(false);

  const [draft, setDraft] = useState({
    name: '',
    role: 'Team Member' as UserRole,
    specialization: '',
    department: '',
    email: '',
  });

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim() || !draft.email.trim()) return;
    addTeamMember({
      name: draft.name.trim(),
      role: draft.role,
      specialization: draft.specialization.trim() || 'Content Production',
      department: draft.department.trim() || 'College of Arts and Sciences',
      email: draft.email.trim(),
      active: true,
    });
    setDraft({
      name: '',
      role: 'Team Member',
      specialization: '',
      department: '',
      email: '',
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#E4E2D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
            Team Management
          </h1>
          <p className="mt-1 text-sm text-[#424E46]">
            Centralized directory of the CAS Social Media Team across two roles: Team Head and Team Members.
          </p>
        </div>

        {isTeamHead && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 self-start whitespace-nowrap rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Team Member</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {members.map((member) => {
          const openTasks = tasks.filter(
            (t) => t.assigneeId === member.id && t.status !== 'Done'
          ).length;
          const ownedContent = contents.filter(
            (c) => c.ownerId === member.id
          ).length;
          const isCurrent = member.id === currentUser.id;

          return (
            <article
              key={member.id}
              className={`flex flex-col justify-between rounded-lg border bg-white p-5 ${
                isCurrent ? 'border-[#0F401D]' : 'border-[#E4E2D8]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {member.avatarUrl ? (
                      <img
                        src={member.avatarUrl}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 shrink-0 rounded-full border border-[#E4E2D8] object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E6ECE5] text-sm font-semibold text-[#0F401D]">
                        {member.name
                          .split(' ')
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join('')}
                      </div>
                    )}
                    <div>
                      <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
                        {member.name}
                      </h2>
                      <p
                        className={`text-xs font-medium ${
                          member.role === 'Team Head'
                            ? 'text-[#6B1422]'
                            : 'text-[#0F401D]'
                        }`}
                      >
                        {member.role}
                        {!member.active ? ' · Inactive' : ''}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-[#424E46]">
                  <p>
                    <span className="font-medium text-[#141D17]">
                      Responsibility:
                    </span>{' '}
                    {member.specialization}
                  </p>
                  <p>
                    <span className="font-medium text-[#141D17]">
                      Department:
                    </span>{' '}
                    {member.department}
                  </p>
                  <p className="flex items-center gap-1.5 text-[#5B665F]">
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{member.email}</span>
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#ECEAE2] pt-3 text-xs">
                  <div>
                    <p className="text-[#5B665F]">Active Tasks</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-[#141D17]">
                      {openTasks}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5B665F]">Content Materials</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-[#141D17]">
                      {ownedContent}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEAE2] pt-3">
                <button
                  type="button"
                  onClick={() => setActiveUserById(member.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    isCurrent
                      ? 'bg-[#E6ECE5] text-[#0F401D]'
                      : 'border border-[#D5D4CB] text-[#141D17] hover:bg-[#F3F2EC]'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>{isCurrent ? 'Active Profile' : 'Preview as User'}</span>
                </button>

                {isTeamHead && member.id !== currentUser.id && (
                  <button
                    type="button"
                    onClick={() =>
                      updateTeamMember(member.id, { active: !member.active })
                    }
                    className="text-xs font-medium text-[#5B665F] hover:text-[#141D17] whitespace-nowrap"
                  >
                    {member.active ? 'Set Inactive' : 'Reactivate'}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Add Team Member Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddMember}
            className="w-full max-w-md rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#ECEAE2] pb-3">
              <h3 className="font-editorial text-lg font-semibold text-[#141D17]">
                Add CAS Social Media Team Member
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1.5 text-[#5B665F] hover:bg-[#F3F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Full Name
                </label>
                <input
                  required
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Platform Role
                </label>
                <select
                  value={draft.role}
                  onChange={(e) =>
                    setDraft({ ...draft, role: e.target.value as UserRole })
                  }
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
                >
                  <option value="Team Member">Team Member</option>
                  <option value="Team Head">Team Head</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Primary Responsibility
                </label>
                <input
                  required
                  type="text"
                  value={draft.specialization}
                  onChange={(e) =>
                    setDraft({ ...draft, specialization: e.target.value })
                  }
                  placeholder="e.g., Graphic Design & Event Photography"
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  CAS Department
                </label>
                <input
                  type="text"
                  value={draft.department}
                  onChange={(e) =>
                    setDraft({ ...draft, department: e.target.value })
                  }
                  placeholder="e.g., Communication Arts"
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141D17]">
                  Institutional Email
                </label>
                <input
                  required
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  placeholder="name@cas.edu"
                  className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-[#D5D4CB] px-4 py-2 text-xs font-medium text-[#141D17]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
              >
                Add Member
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
