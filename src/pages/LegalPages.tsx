import React from 'react';
import { ArrowLeft, FileText, Lock, ShieldCheck } from 'lucide-react';
import { CasHubLogo } from '../components/CasHubLogo';

export type LegalDocKind = 'privacy' | 'terms';

interface LegalPagesProps {
  kind: LegalDocKind;
  onNavigate: (path: '/' | '/privacy' | '/terms' | '/teammember' | '/teamhead') => void;
}

export const LegalPages: React.FC<LegalPagesProps> = ({ kind, onNavigate }) => {
  const isPrivacy = kind === 'privacy';
  const effectiveDate = 'December 2026';

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#141D17]">
      <header className="sticky top-0 z-40 border-b border-[#E4E2D8] bg-[#FAF9F5]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1000px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="flex items-center gap-3 whitespace-nowrap"
          >
            <CasHubLogo size={40} className="shrink-0" />
            <span className="font-editorial text-lg font-semibold tracking-tight text-[#0F401D]">
              CAS Content Hub
            </span>
          </a>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(isPrivacy ? '/terms' : '/privacy')}
              className="rounded-md border border-[#E4E2D8] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
            >
              {isPrivacy ? 'Terms of Service' : 'Privacy Policy'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F401D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[900px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-[#E4E2D8] bg-white p-7 sm:p-10 space-y-8">
          <div className="border-b border-[#ECEAE2] pb-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#0F401D]">
              {isPrivacy ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>CAS CONTENT HUB · OFFICIAL POLICY DOCUMENTATION</span>
            </div>
            <h1 className="mt-3 font-editorial text-3xl font-semibold tracking-tight text-[#141D17] sm:text-4xl">
              {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
            </h1>
            <p className="mt-2 text-xs text-[#5B665F]">
              Effective Date: {effectiveDate} · Organization: College of Arts
              and Sciences (CAS) Social Media Team, City College of Cagayan de
              Oro
            </p>
          </div>

          {isPrivacy ? (
            <div className="space-y-6 text-sm leading-relaxed text-[#424E46]">
              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  1. Overview &amp; Application Identity
                </h2>
                <p>
                  <strong>CAS Content Hub</strong> is an editorial planning,
                  task coordination, and content review platform built for the
                  College of Arts and Sciences (CAS) Social Media Team at City
                  College of Cagayan de Oro. This Privacy Policy describes how
                  we collect, use, and protect user account information and
                  editorial records when you use the platform.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  2. Information We Collect
                </h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Account &amp; Profile Details:</strong> Full name,
                    email address, academic program (BACOMM or BSSW), section,
                    school ID, assigned team role, and optional profile photo
                    stored in Firebase Authentication and Cloud Firestore.
                  </li>
                  <li>
                    <strong>Editorial Workspace Records:</strong> Content
                    plans, calendar activities, team tasks, content ideas,
                    optional reference URLs, review feedback, and activity audit
                    logs created by authorized team members inside CAS Content
                    Hub.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  3. How We Use Information
                </h2>
                <p>
                  Collected data is used strictly to operate CAS Content Hub
                  workflows:
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    Authenticating Team Members (Email/Password or Google
                    Sign-In) and Team Heads/Owner accounts (Google Sign-In) via
                    Firebase Authentication.
                  </li>
                  <li>
                    Coordinating editorial schedules, task assignments, content
                    reviews, and CSV exports within authorized CAS team roles.
                  </li>
                </ul>
              </section>

              <section className="space-y-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F401D]">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>Data Handling &amp; Access Controls</span>
                </div>
                <p className="text-xs leading-relaxed text-[#141D17]">
                  CAS Content Hub does not sell user data, use it for
                  advertising, or share editorial records with third-party data
                  brokers. Role-based Firestore security rules restrict reads
                  and writes to authenticated CAS team accounts.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  4. Data Security &amp; Retention
                </h2>
                <p>
                  Workspace records stored in Cloud Firestore are protected by
                  authenticated, role-based security rules and encrypted in
                  transit over HTTPS. Users may update their profile details or
                  request account deactivation/deletion through their Team Head
                  or Owner administrator.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  5. Developer &amp; Administrator Contact
                </h2>
                <p>
                  For privacy inquiries or data deletion requests, contact the
                  CAS Content Hub maintainer at{' '}
                  <a
                    href="mailto:johnlloydyesha@gmail.com"
                    className="font-medium text-[#0F401D] underline underline-offset-2"
                  >
                    johnlloydyesha@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-6 text-sm leading-relaxed text-[#424E46]">
              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  1. Acceptance of Terms
                </h2>
                <p>
                  By accessing or using <strong>CAS Content Hub</strong>, you
                  agree to use the platform responsibly as a member or
                  administrator of the College of Arts and Sciences (CAS) Social
                  Media Team at City College of Cagayan de Oro.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  2. Authorized Accounts &amp; Roles
                </h2>
                <p>
                  Access to internal team workspaces requires an authenticated
                  Team Member, Team Head, or Owner account. You are responsible
                  for keeping your login credentials secure and ensuring that
                  registration details (name, program, section, and school ID)
                  are accurate.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  3. Editorial Content &amp; Publishing
                </h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    CAS Content Hub never automatically publishes posts to
                    Facebook or external social media platforms; final
                    publication remains manual by authorized team personnel.
                  </li>
                  <li>
                    All creative copy, graphics, and schedules uploaded or
                    linked remain the editorial property of the CAS Social Media
                    Team and respective contributors.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-xl font-semibold text-[#141D17]">
                  4. Account Governance &amp; Contact
                </h2>
                <p>
                  Administrators may suspend or restrict unauthorized or
                  inactive accounts to safeguard team content. For support or
                  terms inquiries, contact{' '}
                  <a
                    href="mailto:johnlloydyesha@gmail.com"
                    className="font-medium text-[#0F401D] underline underline-offset-2"
                  >
                    johnlloydyesha@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
