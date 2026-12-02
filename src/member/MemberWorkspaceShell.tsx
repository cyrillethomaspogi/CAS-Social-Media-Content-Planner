import React, { useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { CasHubLogo } from '../components/CasHubLogo';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { UserProfile } from '../services/firebaseClient';

export type MemberNavSection =
  | 'overview'
  | 'calendar'
  | 'tasks'
  | 'ideas'
  | 'content'
  | 'files'
  | 'account';

interface MemberWorkspaceShellProps {
  profile: UserProfile;
  activeSection: MemberNavSection;
  onSelectSection: (section: MemberNavSection) => void;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  workspaceNotice?: string | null;
  onConnectWorkspace: () => Promise<void>;
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: MemberNavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
  { id: 'tasks', label: 'My Tasks', icon: CheckSquare },
  { id: 'ideas', label: 'Content Ideas', icon: Lightbulb },
  { id: 'content', label: 'My Content', icon: FileText },
  { id: 'files', label: 'Shared Files', icon: FolderOpen },
];

const SECTION_TITLES: Record<MemberNavSection, string> = {
  overview: 'Overview',
  calendar: 'Content Calendar',
  tasks: 'My Tasks',
  ideas: 'Content Ideas',
  content: 'My Content',
  files: 'Shared Files',
  account: 'Account Settings',
};

export const MemberWorkspaceShell: React.FC<MemberWorkspaceShellProps> = ({
  profile,
  activeSection,
  onSelectSection,
  workspaceConnected,
  workspaceConnecting,
  workspaceNotice,
  onConnectWorkspace,
  onSignOut,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initials = profile.fullName
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleNavClick = (section: MemberNavSection) => {
    onSelectSection(section);
    setMobileMenuOpen(false);
  };

  const renderSidebarBody = () => (
    <div className="flex h-full flex-col justify-between overflow-hidden">
      <div className="overflow-y-auto px-3 py-5">
        <p className="mb-2.5 px-2.5 text-[11px] font-semibold tracking-wide text-[#5B665F]">
          Team Member Workspace
        </p>
        <nav aria-label="Team Member Navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#0F401D] ${
                  active
                    ? 'bg-[#E6ECE5] text-[#0F401D]'
                    : 'text-[#424E46] hover:bg-[#ECEBE3] hover:text-[#141D17]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[#0F401D]' : 'text-[#5B665F]'
                  }`}
                />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile Card: Picture, Full Name, Program & Section, Account Settings, Sign Out */}
      <div className="border-t border-[#E4E2D8] p-3">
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
                {initials || 'CM'}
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

          <div className="mt-3 space-y-1.5 border-t border-[#ECEAE2] pt-2.5">
            <button
              type="button"
              onClick={() => handleNavClick('account')}
              className={`flex min-h-[36px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                activeSection === 'account'
                  ? 'bg-[#E6ECE5] text-[#0F401D]'
                  : 'text-[#424E46] hover:bg-[#FAF9F5] hover:text-[#141D17]'
              }`}
            >
              <Settings className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">Account settings</span>
            </button>

            <button
              type="button"
              onClick={() => void onSignOut()}
              className="flex min-h-[36px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-[#6B1422] transition-colors hover:bg-[#FDF4F4]"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">Sign out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#141D17] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[264px] shrink-0 border-r border-[#E4E2D8] bg-[#F3F2EC] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="flex h-16 items-center gap-2.5 border-b border-[#E4E2D8] px-4">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          >
            <CasHubLogo size={38} className="shrink-0" />
            <span className="font-editorial truncate text-base font-semibold tracking-tight text-[#0F401D] whitespace-nowrap">
              CAS Content Hub
            </span>
          </button>
        </div>
        {renderSidebarBody()}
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
            {renderSidebarBody()}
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
                Team Member
              </span>
              <span className="hidden text-[#C4C2B7] sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-[#141D17] whitespace-nowrap">
                {SECTION_TITLES[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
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
            <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-2">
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

        <main className="mx-auto w-full max-w-[1260px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};
