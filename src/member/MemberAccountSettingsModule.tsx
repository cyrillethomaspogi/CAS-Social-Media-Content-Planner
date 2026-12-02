import React, { useState } from 'react';
import { CheckCircle2, Loader2, Save, Upload } from 'lucide-react';
import { OwnerClaimCard } from '../components/OwnerClaimCard';
import {
  CasProgram,
  isOwnerProfile,
  UserProfile,
} from '../services/firebaseClient';
import { updateMemberProfileSettings } from '../services/memberFirestore';

interface MemberAccountSettingsModuleProps {
  profile: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
}

export const MemberAccountSettingsModule: React.FC<
  MemberAccountSettingsModuleProps
> = ({ profile, onProfileUpdated }) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [program, setProgram] = useState<CasProgram>(profile.program);
  const [section, setSection] = useState(profile.section);
  const [schoolId, setSchoolId] = useState(profile.schoolId);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);

    if (fullName.trim().length < 2) {
      setProfileErr('Full Name must be at least 2 characters.');
      return;
    }
    if (!section.trim()) {
      setProfileErr('Section is required.');
      return;
    }
    if (!/^[a-zA-Z0-9-]+$/.test(schoolId.trim())) {
      setProfileErr('School ID may only contain letters, numbers, and hyphens.');
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await updateMemberProfileSettings(profile, {
        fullName,
        program,
        section,
        schoolId,
        profilePictureFile: avatarFile,
      });
      setAvatarFile(null);
      onProfileUpdated(updated);
      setProfileMsg('Profile details saved.');
    } catch (err: unknown) {
      setProfileErr(
        err instanceof Error ? err.message : 'Unable to save profile details.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E4E2D8] pb-5">
        <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
          Account Settings
        </h1>
        <p className="mt-1 text-sm text-[#424E46]">
          Manage your CAS Content Hub member profile details and avatar.
        </p>
      </div>

      <OwnerClaimCard profile={profile} onProfileUpdated={onProfileUpdated} />

      <form
        onSubmit={handleSaveProfile}
        className="max-w-2xl space-y-4 rounded-lg border border-[#E4E2D8] bg-white p-6"
      >
        <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
          Member Profile
        </h2>

        {profileErr && (
          <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
            {profileErr}
          </div>
        )}
        {profileMsg && (
          <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-2.5 text-xs text-[#0F401D]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{profileMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 rounded-md border border-[#ECEAE2] bg-[#FAF9F5] p-3.5 text-xs sm:grid-cols-2">
          <div>
            <p className="text-[#5B665F]">
              {profile.authProvider === 'password'
                ? 'Account Email (Email & Password)'
                : 'Account Email (Google)'}
            </p>
            <p className="mt-0.5 truncate font-medium text-[#141D17]">
              {profile.email}
            </p>
          </div>
          <div>
            <p className="text-[#5B665F]">Assigned Role</p>
            <p className="mt-0.5 font-semibold text-[#0F401D]">
              {isOwnerProfile(profile) ? 'Owner / Super Admin' : 'Team Member'}
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#141D17]">
            Full Name
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Program
            </label>
            <select
              value={program}
              onChange={(e) => setProgram(e.target.value as CasProgram)}
              className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-sm text-[#141D17]"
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
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-sm text-[#141D17]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#141D17]">
            School ID
          </label>
          <input
            type="text"
            required
            value={schoolId}
            onChange={(e) => setSchoolId(e.target.value)}
            className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 font-mono text-sm text-[#141D17]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#141D17]">
            Update Profile Picture
          </label>
          <div className="mt-1 flex items-center gap-3 rounded-md border border-dashed border-[#D5D4CB] bg-[#FAF9F5] p-3">
            <Upload className="h-4 w-4 shrink-0 text-[#5B665F]" />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#424E46] file:mr-3 file:rounded-md file:border file:border-[#E4E2D8] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-[#0F401D] px-5 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
        >
          {savingProfile ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          <span>Save Profile Changes</span>
        </button>
      </form>
    </div>
  );
};
