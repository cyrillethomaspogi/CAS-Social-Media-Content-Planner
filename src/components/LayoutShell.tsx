import React, { useState } from 'react';
import {
  Archive,
  BarChart3,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { ModuleId } from '../types';
import { useWorkspace } from '../store/useWorkspaceStore';
import { CasHubLogo } from './CasHubLogo';

interface NavGroup {
  label: string;
  items: {
    id: ModuleId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
      { id: 'ideas', label: 'Content Ideas', icon: Lightbulb },
    ],
  },
  {
    label: 'Production',
    items: [
      { id: 'tasks', label: 'Task Management', icon: CheckSquare },
      { id: 'content', label: 'Content Management', icon: FileText },
      { id: 'reviews', label: 'Review & Approval', icon: ClipboardCheck },
      { id: 'archive', label: 'Content Archive', icon: Archive },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
      { id: 'team', label: 'Team Management', icon: Users },
      { id: 'settings', label: 'Settings & Integrations', icon: Settings },
    ],
  },
];

const MODULE_TITLES: Record<ModuleId, string> = {
  dashboard: 'Dashboard',
  calendar: 'Content Calendar',
  ideas: 'Content Ideas',
  tasks: 'Task Management',
  content: 'Content Management',
  reviews: 'Content Review & Approval',
  archive: 'Content Archive',
  analytics: 'Analytics & Reports',
  team: 'Team Management',
  settings: 'Settings & Integrations',
};

interface LayoutShellProps {
  children: React.ReactNode;
  onQuickCreate: () => void;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  children,
  onQuickCreate,
}) => {
  const {
    activeModule,
    setActiveModule,
    currentUser,
    currentRole,
    authenticatedProfile,
    signOutWorkspace,
    switchRolePerspective,
    contents,
  } = useWorkspace();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const pendingReviewCount = contents.filter(
    (c) => c.stage === 'Submitted for Review'
  ).length;

  const handleSelectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col justify-between overflow-hidden">
      <div className="overflow-y-auto px-3 py-4">
        <div className="space-y-6">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!isCompact && (
                <div className="mb-2 px-2.5 text-[11px] font-semibold tracking-wide text-[#5B665F]">
                  {group.label}
                </div>
              )}
              <nav aria-label={group.label} className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  const showReviewCount =
                    item.id === 'reviews' && pendingReviewCount > 0;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectModule(item.id)}
                      title={isCompact ? item.label : undefined}
                      className={`flex min-h-[40px] w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#0F401D] ${
                        active
                          ? 'bg-[#E6ECE5] text-[#0F401D]'
                          : 'text-[#424E46] hover:bg-[#ECEBE3] hover:text-[#141D17]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-[#0F401D]' : 'text-[#5B665F]'
                          }`}
                        />
                        {!isCompact && (
                          <span className="truncate whitespace-nowrap">
                            {item.label}
                          </span>
                        )}
                      </span>
                      {!isCompact && showReviewCount && (
                        <span className="ml-2 font-mono text-[11px] font-semibold tabular-nums text-[#6B1422]">
                          {pendingReviewCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom User Identity & Role Card */}
      <div className="border-t border-[#E4E2D8] p-3">
        {!isCompact ? (
          <div className="rounded-md border border-[#E4E2D8] bg-white p-3">
            <div className="flex items-center gap-2.5">
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded-full object-cover border border-[#E4E2D8]"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E6ECE5] text-xs font-semibold text-[#0F401D]">
                  {currentUser.name
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#141D17]">
                  {currentUser.name}
                </p>
                <p
                  className={`truncate text-[11px] font-medium ${
                    currentRole === 'Team Head'
                      ? 'text-[#6B1422]'
                      : 'text-[#0F401D]'
                  }`}
                >
                  {authenticatedProfile
                    ? `${currentRole} · ${authenticatedProfile.program} ${authenticatedProfile.section}`
                    : `${currentRole} · CAS Media`}
                </p>
              </div>
            </div>

            {authenticatedProfile ? (
              <div className="mt-2.5 space-y-2 border-t border-[#ECEAE2] pt-2.5">
                <p className="truncate font-mono text-[11px] text-[#5B665F]">
                  ID: {authenticatedProfile.schoolId}
                </p>
                <button
                  type="button"
                  onClick={() => void signOutWorkspace()}
                  className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-medium text-[#141D17] transition-colors hover:bg-[#F3F2EC]"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#6B1422]" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-md bg-[#F2F1EA] p-0.5">
                <button
                  type="button"
                  onClick={() => switchRolePerspective('Team Head')}
                  className={`whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                    currentRole === 'Team Head'
                      ? 'bg-white text-[#0F401D] shadow-xs'
                      : 'text-[#5B665F] hover:text-[#141D17]'
                  }`}
                >
                  Team Head
                </button>
                <button
                  type="button"
                  onClick={() => switchRolePerspective('Team Member')}
                  className={`whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                    currentRole === 'Team Member'
                      ? 'bg-white text-[#0F401D] shadow-xs'
                      : 'text-[#5B665F] hover:text-[#141D17]'
                  }`}
                >
                  Team Member
                </button>
              </div>
            )}
          </div>
        ) : authenticatedProfile ? (
          <button
            type="button"
            onClick={() => void signOutWorkspace()}
            title={`Signed in as ${currentUser.name} (${currentRole}). Click to Sign Out.`}
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#E4E2D8] bg-white text-[#6B1422] hover:bg-[#FDF4F4]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              switchRolePerspective(
                currentRole === 'Team Head' ? 'Team Member' : 'Team Head'
              )
            }
            title={`Signed in as ${currentUser.name} (${currentRole}). Click to switch role.`}
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#E4E2D8] bg-white text-xs font-semibold text-[#0F401D] hover:bg-[#E6ECE5]"
          >
            {currentUser.name
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#141D17] lg:flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[#E4E2D8] bg-[#F3F2EC] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-[268px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#E4E2D8] px-3.5">
          <button
            type="button"
            onClick={() => handleSelectModule('dashboard')}
            className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#0F401D]"
            title="CAS Content Hub"
          >
            <CasHubLogo size={collapsed ? 36 : 40} className="shrink-0" />
            {!collapsed && (
              <span className="font-editorial truncate text-base font-semibold tracking-tight text-[#0F401D] whitespace-nowrap">
                CAS Content Hub
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#424E46] hover:bg-[#E6E5DC] hover:text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
            aria-label={
              collapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'
            }
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#E4E2D8] bg-[#F3F2EC]">
            <div className="flex h-14 items-center justify-between border-b border-[#E4E2D8] px-4">
              <div className="flex items-center gap-2.5">
                <CasHubLogo size={36} className="shrink-0" />
                <span className="font-editorial text-base font-semibold text-[#0F401D] whitespace-nowrap">
                  CAS Content Hub
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-md text-[#424E46] hover:bg-[#E6E5DC]"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#E4E2D8] bg-[#FAF9F5]/95 px-4 backdrop-blur-xs lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#E4E2D8] bg-white text-[#141D17] hover:bg-[#F3F2EC] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-[#5B665F] sm:inline whitespace-nowrap">
                City College of Cagayan de Oro · CAS
              </span>
              <span className="hidden text-[#C4C2B7] sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-[#141D17] whitespace-nowrap">
                {MODULE_TITLES[activeModule]}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden text-xs text-[#5B665F] md:inline whitespace-nowrap">
              {currentRole} View
            </span>
            <button
              type="button"
              onClick={onQuickCreate}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0A2E14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F401D]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Activity</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};
