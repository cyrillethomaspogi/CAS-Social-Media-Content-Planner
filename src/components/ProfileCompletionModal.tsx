import React, { useState } from 'react';
import { Loader2, LogOut, UserCheck } from 'lucide-react';
import {
  completeLegacyUserProfile,
  composeFullName,
  deriveSuggestedNamesFromFullName,
  UserProfile,
} from '../services/firebaseClient';

interface ProfileCompletionModalProps {
  profile: UserProfile;
  onCompleted: (updated: UserProfile) => void;
  onSignOut: () => Promise<void>;
}

export const ProfileCompletionModal: React.FC<ProfileCompletionModalProps> = ({
  profile,
  onCompleted,
  onSignOut,
}) => {
  const suggested = deriveSuggestedNamesFromFullName(profile.fullName);

  const [firstName, setFirstName] = useState(
    profile.firstName?.trim() || suggested.firstName
  );
  const [lastName, setLastName] = useState(
    profile.lastName?.trim() || suggested.lastName
  );
  const [nickname, setNickname] = useState(profile.nickname?.trim() || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const f = firstName.trim();
    const l = lastName.trim();
    const n = nickname.trim();

    if (f.length < 1 || f.length > 60) {
      setErrorMsg('Please enter your First Name (1 to 60 characters).');
      return;
    }
    if (l.length < 1 || l.length > 60) {
      setErrorMsg('Please enter your Last Name (1 to 60 characters).');
      return;
    }
    if (n.length < 1 || n.length > 40) {
      setErrorMsg('Please enter your Nickname (1 to 40 characters).');
      return;
    }
    if (composeFullName(f, l).length < 2) {
      setErrorMsg('First Name and Last Name combined must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const updated = await completeLegacyUserProfile(profile, {
        firstName: f,
        lastName: l,
        nickname: n,
      });
      onCompleted(updated);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to save your profile details. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/60 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-completion-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[#E4E2D8] bg-white p-6 shadow-2xl sm:p-7">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <h2
              id="profile-completion-title"
              className="font-editorial text-xl font-semibold text-[#141D17]"
            >
              Complete Your Profile
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#424E46]">
              CAS Content Hub now uses First Name, Last Name, and Nickname for your profile and personalized dashboard greeting. Your existing account and records are preserved.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="complete-first-name"
                className="block text-xs font-medium text-[#141D17]"
              >
                First Name
              </label>
              <input
                id="complete-first-name"
                type="text"
                required
                maxLength={60}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. Marco Antonio"
                disabled={saving}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
              />
            </div>

            <div>
              <label
                htmlFor="complete-last-name"
                className="block text-xs font-medium text-[#141D17]"
              >
                Last Name
              </label>
              <input
                id="complete-last-name"
                type="text"
                required
                maxLength={60}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Reyes"
                disabled={saving}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="complete-nickname"
              className="block text-xs font-medium text-[#141D17]"
            >
              Nickname
            </label>
            <input
              id="complete-nickname"
              type="text"
              required
              maxLength={40}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="e.g. Marco"
              disabled={saving}
              className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
            />
            <p className="mt-1 text-[11px] text-[#5B665F]">
              Used for your dashboard greeting (e.g., &ldquo;Welcome, {nickname.trim() || 'Nickname'}!&rdquo;).
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-[#ECEAE2] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSignOut()}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-[#E4E2D8] bg-white px-3.5 py-2 text-xs font-medium text-[#5B665F] hover:bg-[#FAF9F5] hover:text-[#141D17]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-[#0F401D] px-5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving Profile...</span>
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Save &amp; Continue</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
