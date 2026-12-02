import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  FileText,
  Lightbulb,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { CasHubLogo } from '../components/CasHubLogo';
import { ResilientImage } from '../components/ResilientImage';

interface LandingPageProps {
  onNavigate: (path: '/teammember' | '/teamhead' | '/privacy' | '/terms') => void;
}

const FEATURES = [
  {
    number: '01',
    title: 'Content Calendar',
    description:
      'Organize publication schedules, deadlines, meetings, and other team activities.',
    icon: CalendarDays,
    accent: 'text-[#0F401D]',
  },
  {
    number: '02',
    title: 'Content Ideas',
    description:
      'Collect, organize, and develop creative ideas from team members.',
    icon: Lightbulb,
    accent: 'text-[#9A6B06]',
  },
  {
    number: '03',
    title: 'Task Management',
    description:
      'Track assigned responsibilities and monitor progress.',
    icon: CheckSquare,
    accent: 'text-[#0F401D]',
  },
  {
    number: '04',
    title: 'Content Management',
    description:
      'Organize captions, graphics, videos, and other content materials.',
    icon: FileText,
    accent: 'text-[#6B1422]',
  },
  {
    number: '05',
    title: 'Review and Approval',
    description:
      'Manage content checking and revisions.',
    icon: ClipboardCheck,
    accent: 'text-[#6B1422]',
  },
  {
    number: '06',
    title: 'Analytics and Reports',
    description:
      'Keep records of published content and its performance.',
    icon: BarChart3,
    accent: 'text-[#0F401D]',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div id="home" className="min-h-screen bg-[#FAF9F5] text-[#141D17]">
      {/* Responsive Navigation Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 border-b border-[#E4E2D8] bg-[#FAF9F5]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Lockup */}
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('home');
            }}
            className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          >
            <CasHubLogo size={42} className="shrink-0" />
            <span className="font-editorial text-lg font-semibold tracking-tight text-[#0F401D] whitespace-nowrap">
              CAS Content Hub
            </span>
          </a>

          {/* Zone 2: Clean Desktop Navigation Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#424E46]"
          >
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('home');
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F401D] hover:underline underline-offset-4"
            >
              Home
            </a>
            <a
              href="#about"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('about');
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F401D] hover:underline underline-offset-4"
            >
              About
            </a>
            <a
              href="#features"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('features');
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F401D] hover:underline underline-offset-4"
            >
              Features
            </a>
          </nav>

          {/* Zone 3: Primary Action & Mobile Menu Button */}
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="#login-selection"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('login-selection');
              }}
              className="hidden md:inline-flex min-h-[40px] items-center justify-center whitespace-nowrap shrink-0 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0A2E14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F401D]"
            >
              Sign In
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex h-11 w-11 items-center justify-center rounded-md border border-[#E4E2D8] bg-white text-[#141D17] hover:bg-[#F3F2EC] md:hidden"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Hamburger Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-[#E4E2D8] bg-[#FAF9F5] px-4 py-4 md:hidden">
            <nav
              aria-label="Mobile Navigation"
              className="flex flex-col space-y-1"
            >
              <a
                href="#home"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('home');
                }}
                className="flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium text-[#141D17] hover:bg-[#F2F1EA]"
              >
                Home
              </a>
              <a
                href="#about"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('about');
                }}
                className="flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium text-[#141D17] hover:bg-[#F2F1EA]"
              >
                About
              </a>
              <a
                href="#features"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('features');
                }}
                className="flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium text-[#141D17] hover:bg-[#F2F1EA]"
              >
                Features
              </a>
              <a
                href="#login-selection"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('login-selection');
                }}
                className="mt-2 flex min-h-[44px] items-center justify-center rounded-md bg-[#0F401D] px-4 text-sm font-medium text-white hover:bg-[#0A2E14]"
              >
                Sign In
              </a>
            </nav>
          </div>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="border-b border-[#E4E2D8] py-14 sm:py-20 lg:py-24">
          <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-stretch gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            {/* Left Copy & Role Entry Actions */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-[#6B1422]">
                College of Arts and Sciences · Social Media Team
              </p>

              <h1
                className="mt-4 font-editorial font-semibold tracking-tight text-[#141D17]"
                style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.75rem)', lineHeight: 1.08 }}
              >
                Where Ideas Become Content.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#424E46] sm:text-lg">
                A centralized workspace for the CAS Social Media Team to plan,
                organize, create, and manage meaningful content and activities.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <a
                  href="/teammember"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/teammember');
                  }}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#0F401D] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#0A2E14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F401D]"
                >
                  <span>Team Member Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </a>

                <a
                  href="/teamhead"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/teamhead');
                  }}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-md border border-[#6B1422] bg-white px-6 py-3 text-sm font-medium text-[#6B1422] transition-colors hover:bg-[#FDF4F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B1422]"
                >
                  <span>Team Head Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>

            {/* Right Editorial Creative Workspace Visual */}
            <div className="lg:col-span-6">
              <div className="flex h-full flex-col justify-between rounded-lg border border-[#E4E2D8] bg-white p-5 sm:p-6">
                <div className="aspect-[16/10] w-full overflow-hidden rounded-md border border-[#E4E2D8]">
                  <ResilientImage
                    src="/src/assets/images/cas_science_studio_1796168920843.jpg"
                    alt="College of Arts and Sciences media team collaborating around creative materials and camera gear"
                    title="CAS Editorial Studio"
                    className="h-full w-full object-cover"
                  />
                </div>

                {/* Tasteful Planning & Content Illustration Strip (conceptual workflow, no private data) */}
                <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#ECEAE2] pt-5 sm:grid-cols-3">
                  <div className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#0F401D]">
                      <span>Editorial Calendar</span>
                      <CalendarDays className="h-4 w-4" />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5B665F]">
                      Align shoots, captions, reviews, and publication dates.
                    </p>
                  </div>

                  <div className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#9A6B06]">
                      <span>Creative Assets</span>
                      <FileText className="h-4 w-4" />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5B665F]">
                      Prepare copy, graphics, and video drafts in one place.
                    </p>
                  </div>

                  <div className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#6B1422]">
                      <span>Quality Review</span>
                      <ClipboardCheck className="h-4 w-4" />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5B665F]">
                      Structured feedback and approval before release.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* About Section */}
        <section id="about" className="border-b border-[#E4E2D8] bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="flex justify-center lg:col-span-4 lg:justify-start">
                <div className="flex flex-col items-center rounded-lg border border-[#E4E2D8] bg-[#FAF9F5] p-8 text-center">
                  <CasHubLogo size={148} />
                  <p className="mt-4 text-xs font-semibold tracking-wide text-[#0F401D]">
                    City College of Cagayan de Oro
                  </p>
                  <p className="mt-1 text-xs text-[#5B665F]">
                    College of Arts and Sciences
                  </p>
                </div>
              </div>

              <div className="lg:col-span-8">
                <p className="text-xs font-semibold tracking-wide text-[#9A6B06]">
                  About the Platform
                </p>
                <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#141D17] sm:text-4xl">
                  Everything Starts With an Idea.
                </h2>
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#424E46]">
                  CAS Content Hub brings the CAS Social Media Team together in
                  one organized workspace. From brainstorming ideas to
                  scheduling activities and preparing content, the platform helps
                  the team collaborate and keep track of its work.
                </p>

                <div className="mt-8 grid grid-cols-1 gap-6 border-t border-[#ECEAE2] pt-6 sm:grid-cols-3">
                  <div>
                    <p className="font-mono text-xs font-medium text-[#0F401D]">
                      01. Ideation
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#141D17]">
                      Shared Brainstorming
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B665F]">
                      Capture campus stories, academic advisories, and feature concepts collaboratively.
                    </p>
                  </div>

                  <div>
                    <p className="font-mono text-xs font-medium text-[#9A6B06]">
                      02. Coordination
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#141D17]">
                      Unified Schedule
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B665F]">
                      Track production tasks, event coverage, and submission deadlines side by side.
                    </p>
                  </div>

                  <div>
                    <p className="font-mono text-xs font-medium text-[#6B1422]">
                      03. Stewardship
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#141D17]">
                      Editorial Standards
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B665F]">
                      Ensure every graphic, caption, and video passes review before manual release.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="border-b border-[#E4E2D8] py-16 sm:py-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#0F401D]">
                Platform Capabilities
              </p>
              <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#141D17] sm:text-4xl">
                Built for Every Stage of CAS Content Operations.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#424E46] sm:text-base">
                Six integrated modules designed to keep editorial planning, creative production, and publication records structured.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className="flex flex-col justify-between rounded-lg border border-[#E4E2D8] bg-white p-6 transition-colors hover:border-[#C8C5B8]"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E2D8] bg-[#FAF9F5]">
                          <Icon className={`h-5 w-5 ${feature.accent}`} />
                        </div>
                        <span className="font-mono text-xs font-medium tabular-nums text-[#5B665F]">
                          {feature.number}
                        </span>
                      </div>

                      <h3 className="mt-5 font-editorial text-xl font-semibold text-[#141D17]">
                        {feature.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#424E46]">
                        {feature.description}
                      </p>
                    </div>

                    <div className="mt-6 h-0.5 w-10 bg-[#E5AF28]" aria-hidden="true" />
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Login Selection Section */}
        <section
          id="login-selection"
          className="border-b border-[#E4E2D8] bg-white py-16 sm:py-20"
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold tracking-wide text-[#6B1422]">
                Portal Access
              </p>
              <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#141D17] sm:text-4xl">
                Ready to Get Started?
              </h2>
              <p className="mt-3 text-base text-[#424E46]">
                Choose your designated account to access CAS Content Hub.
              </p>
            </div>

            <div className="mx-auto mt-10 grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
              {/* TEAM MEMBER CARD */}
              <article className="flex flex-col justify-between rounded-lg border border-[#E4E2D8] bg-[#FAF9F5] p-7">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-md border border-[#D5DED6] bg-[#E6ECE5] text-[#0F401D]">
                      <Users className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-semibold tracking-wide text-[#0F401D]">
                      TEAM MEMBER
                    </span>
                  </div>

                  <h3 className="mt-5 font-editorial text-2xl font-semibold text-[#141D17]">
                    Team Member Portal
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#424E46]">
                    Collaborate, share ideas, manage tasks, and contribute to
                    the team&apos;s content.
                  </p>
                </div>

                <div className="mt-8">
                  <a
                    href="/teammember"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/teammember');
                    }}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#0F401D] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#0A2E14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F401D]"
                  >
                    <span>Continue as Team Member</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </div>
              </article>

              {/* TEAM HEAD CARD */}
              <article className="flex flex-col justify-between rounded-lg border border-[#E4E2D8] bg-[#FAF9F5] p-7">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-md border border-[#E6C4C8] bg-[#FDF4F4] text-[#6B1422]">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-semibold tracking-wide text-[#6B1422]">
                      TEAM HEAD
                    </span>
                  </div>

                  <h3 className="mt-5 font-editorial text-2xl font-semibold text-[#141D17]">
                    Team Head Portal
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#424E46]">
                    Oversee team activities, manage schedules, organize content,
                    and coordinate the team.
                  </p>
                </div>

                <div className="mt-8">
                  <a
                    href="/teamhead"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/teamhead');
                    }}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#6B1422] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#520F1A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B1422]"
                  >
                    <span>Continue as Team Head</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </div>
              </article>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#F3F2EC] py-10">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="flex items-center gap-3.5">
            <CasHubLogo size={48} className="shrink-0" />
            <div>
              <p className="font-editorial text-base font-semibold text-[#0F401D]">
                CAS Content Hub
              </p>
              <p className="mt-0.5 text-xs text-[#424E46]">
                A collaborative workspace for the College of Arts and Sciences Social Media Team.
              </p>
            </div>
          </div>

          <div className="text-xs text-[#5B665F] md:text-right">
            <p className="font-medium text-[#141D17]">
              College of Arts and Sciences · City College of Cagayan de Oro
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 md:justify-end">
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/privacy');
                }}
                className="font-medium text-[#0F401D] underline-offset-4 hover:underline"
              >
                Privacy Policy
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/terms');
                }}
                className="font-medium text-[#0F401D] underline-offset-4 hover:underline"
              >
                Terms of Service
              </a>
            </div>
            <p className="mt-1">
              &copy; {new Date().getFullYear()} CAS Content Hub. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
