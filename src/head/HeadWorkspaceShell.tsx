import React, { useState } from 'react';
import {
  Archive,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { CasHubLogo } from '../components/CasHubLogo';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { UserProfile } from '../services/firebaseClient';

export type HeadNavSection =
  | 'overview'
  | 'calendar'
  | 'tasks'
  | 'ideas'
  | 'content'
  | 'reviews'
  | 'team'
  | 'files'
  | 'analytics'
  | 'archive'
  | 'settings';

interface HeadWorkspaceShellProps {
  profile: UserProfile;
  activeSection: HeadNavSection;
  onSelectSection: (section: HeadNavSection, settingsTab?: 'workspace' | 'account') => void;
  pendingReviewCount: number;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  workspaceNotice?: string | null;
  onConnectWorkspace: () => Promise<void>;
  onSyncToGoogleSheets?: () => void;
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
}

const HEAD_NAV_ITEMS: {
  id: HeadNavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
  { id: 'tasks', label: 'Task Management', icon: CheckSquare },
  { id: 'ideas', label: 'Content Ideas', icon: Lightbulb },
  { id: 'content', label: 'Content Management', icon: FileText },
  { id: 'reviews', label: 'Review and Approval', icon: CheckCircle2 },
  { id: 'team', label: 'Team Management', icon: Users },
  { id: 'files', label: 'Shared Files', icon: FolderOpen },
  { id: 'analytics', label: 'Analytics and Reports', icon: BarChart3 },
  { id: 'archive', label: 'Content Archive', icon: Archive },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const HEAD_SECTION_TITLES: Record<HeadNavSection, string> = {
  overview: 'Overview',
  calendar: 'Content Calendar',
  tasks: 'Task Management',
  ideas: 'Content Ideas',
  content: 'Content Management',
  reviews: 'Review and Approval',
  team: 'Team Management',
  files: 'Shared Files',
  analytics: 'Analytics and Reports',
  archive: 'Content Archive',
  settings: 'Settings',
};

export const HeadWorkspaceShell: React.FC<HeadWorkspaceShellProps> = ({
  profile,
  activeSection,
  onSelectSection,
  pendingReviewCount,
  workspaceConnected,
  workspaceConnecting,
  workspaceNotice,
  onConnectWorkspace,
  onSyncToGoogleSheets,
  onSignOut,
  children,
}) => {
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initials = profile.fullName
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleNavClick = (
    section: HeadNavSection,
    settingsTab?: 'workspace' | 'account'
  ) => {
    onSelectSection(section, settingsTab);
    setMobileMenuOpen(false);
  };

  const renderSidebarBody = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between overflow-hidden">
      <div className="overflow-y-auto px-3 py-4">
        {!collapsed && (
          <p className="mb-2 px-2.5 text-[11px] font-semibold tracking-wide text-[#6B1422]">
            Team Head Workspace
          </p>
        )}
        <nav aria-label="Team Head Navigation" className="space-y-1">
          {HEAD_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const showReviewCount =
              item.id === 'reviews' && pendingReviewCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={() => handleNavClick(item.id)}
                className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#0F401D] ${
                  active
                    ? 'bg-[#E6ECE5] text-[#0F401D]'
                    : 'text-[#424E46] hover:bg-[#ECEBE3] hover:text-[#141D17]'
                } ${collapsed ? 'justify-center px-2' : 'justify-between'}`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[#0F401D]' : 'text-[#5B665F]'
                    }`}
                  />
                  {!collapsed && (
                    <span className="truncate whitespace-nowrap">
                      {item.label}
                    </span>
                  )}
                </span>
                {!collapsed && showReviewCount && (
                  <span className="shrink-0 rounded border border-[#C48F14]/40 bg-[#FCF7E8] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#6F4D02]">
                    {pendingReviewCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile Card */}
      <div className="border-t border-[#E4E2D8] p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavClick('settings', 'account')}
              title={`${profile.fullName} — Account settings`}
              className="rounded-full border border-[#E4E2D8] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
            >
              {profile.profilePicture ? (
                <img
                  src={profile.profilePicture}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E6ECE5] text-xs font-semibold text-[#0F401D]">
                  {initials || 'TH'}
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#6B1422] hover:bg-[#FDF4F4]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="rounded-md border border-[#E4E2D8] bg-white p-3.5">
            <div className="flex items-center gap-3">
              {profile.profilePicture ? (
                <img
                  src={profile.profilePicture}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 shrink-0 rounded-full border border-[#E4E2D8] object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E6ECE5] text-xs font-semibold text-[#0F401D]">
                  {initials || 'TH'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#141D17]">
                  {profile.fullName}
                </p>
                <p className="truncate text-[11px] font-medium text-[#0F401D]">
                  {profile.program} · Section {profile.section}
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-1 border-t border-[#ECEAE2] pt-2.5">
              <button
                type="button"
                onClick={() => handleNavClick('settings', 'account')}
                className="flex min-h-[34px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-[#424E46] transition-colors hover:bg-[#FAF9F5] hover:text-[#141D17]"
              >
                <Settings className="h-3.5 w-3.5 shrink-0" />
                <span className="whitespace-nowrap">Account settings</span>
              </button>

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="flex min-h-[34px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-[#6B1422] transition-colors hover:bg-[#FDF4F4]"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="whitespace-nowrap">Sign out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#141D17] lg:flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[#E4E2D8] bg-[#F3F2EC] transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col ${
          desktopCollapsed ? 'lg:w-[76px]' : 'lg:w-[272px]'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-[#E4E2D8] ${
            desktopCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!desktopCollapsed && (
            <button
              type="button"
              onClick={() => handleNavClick('overview')}
              className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#0F401D]"
            >
              <CasHubLogo size={36} className="shrink-0" />
              <span className="font-editorial truncate text-base font-semibold tracking-tight text-[#0F401D] whitespace-nowrap">
                CAS Content Hub
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDesktopCollapsed((v) => !v)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E4E2D8] bg-white text-[#424E46] hover:bg-[#FAF9F5] hover:text-[#141D17]"
            aria-label={
              desktopCollapsed ? 'Expand sidebar' : 'Collapse sidebar'
            }
            title={desktopCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {desktopCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>
        {renderSidebarBody(desktopCollapsed)}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#E4E2D8] bg-[#F3F2EC]">
            <div className="flex h-14 items-center justify-between border-b border-[#E4E2D8] px-4">
              <div className="flex items-center gap-2.5">
                <CasHubLogo size={34} className="shrink-0" />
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
            {renderSidebarBody(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-[#E4E2D8] bg-[#FAF9F5]/95 px-4 py-2 backdrop-blur-xs sm:flex-nowrap sm:py-0 lg:min-h-16 lg:px-8">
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
              <span className="hidden text-[#6B1422] font-medium sm:inline whitespace-nowrap">
                Team Head
              </span>
              <span
                className="hidden text-[#C4C2B7] sm:inline"
                aria-hidden="true"
              >
                /
              </span>
              <span className="truncate font-semibold text-[#141D17] whitespace-nowrap">
                {HEAD_SECTION_TITLES[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-2.5">
            {onSyncToGoogleSheets && (
              <button
                type="button"
                onClick={onSyncToGoogleSheets}
                title="Export current content plans as a CSV file for Google Sheets"
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D5D4CB] bg-white px-3 py-1.5 text-xs font-medium text-[#141D17] transition-colors hover:border-[#0F401D] hover:bg-[#F2F7F3] hover:text-[#0F401D] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#0F401D]" />
                <span>Sync to Google Sheets</span>
              </button>
            )}
            {workspaceConnected ? (
              <button
                type="button"
                onClick={() => void onConnectWorkspace()}
                disabled={workspaceConnecting}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3 py-1.5 text-xs font-medium text-[#0F401D] hover:bg-[#E6ECE5]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    workspaceConnecting ? 'animate-spin' : ''
                  }`}
                />
                <span className="hidden sm:inline">Docs &amp; Drive Ready</span>
                <span className="sm:hidden">Drive Ready</span>
              </button>
            ) : (
              <GoogleSignInButton
                onClick={() => void onConnectWorkspace()}
                disabled={workspaceConnecting}
                label={
                  workspaceConnecting
                    ? 'Connecting...'
                    : 'Connect Docs & Drive'
                }
              />
            )}
          </div>
        </header>

        {workspaceNotice && (
          <div className="border-b border-[#E6C4C8] bg-[#FDF4F4] px-4 py-2.5 text-xs text-[#6B1422] lg:px-8">
            <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-2">
              <span>{workspaceNotice}</span>
              <button
                type="button"
                onClick={() => void onConnectWorkspace()}
                disabled={workspaceConnecting}
                className="font-semibold underline underline-offset-2 hover:text-[#520F1A]"
              >
                Reconnect Google Account
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};
