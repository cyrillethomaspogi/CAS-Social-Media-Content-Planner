import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Loader2,
  Save,
  Upload,
} from 'lucide-react';
import { CasProgram, UserProfile } from '../services/firebaseClient';
import {
  extractDriveFolderId,
  getDriveFolderMetadata,
  WorkspaceApiError,
} from '../services/googleWorkspace';
import {
  MemberDrivePreference,
  saveMemberDrivePreference,
  updateMemberProfileSettings,
} from '../services/memberFirestore';
import { GoogleSignInButton } from '../components/GoogleSignInButton';

interface MemberAccountSettingsModuleProps {
  profile: UserProfile;
  drivePreference: MemberDrivePreference | null;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  getWorkspaceToken: () => string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onWorkspaceAuthExpired: (msg: string) => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onDrivePreferenceUpdated: (pref: MemberDrivePreference) => void;
}

export const MemberAccountSettingsModule: React.FC<
  MemberAccountSettingsModuleProps
> = ({
  profile,
  drivePreference,
  workspaceConnected,
  workspaceConnecting,
  getWorkspaceToken,
  onConnectWorkspace,
  onWorkspaceAuthExpired,
  onProfileUpdated,
  onDrivePreferenceUpdated,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [program, setProgram] = useState<CasProgram>(profile.program);
  const [section, setSection] = useState(profile.section);
  const [schoolId, setSchoolId] = useState(profile.schoolId);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [folderInput, setFolderInput] = useState(
    drivePreference?.designatedFolderId || ''
  );
  const [folderNameInput, setFolderNameInput] = useState(
    drivePreference?.designatedFolderName || ''
  );
  const [savingFolder, setSavingFolder] = useState(false);
  const [folderMsg, setFolderMsg] = useState<string | null>(null);
  const [folderErr, setFolderErr] = useState<string | null>(null);

  useEffect(() => {
    setFolderInput(drivePreference?.designatedFolderId || '');
    setFolderNameInput(drivePreference?.designatedFolderName || '');
  }, [drivePreference]);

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

  const handleVerifyAndSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFolderErr(null);
    setFolderMsg(null);

    const raw = folderInput.trim();
    if (!raw) {
      setSavingFolder(true);
      try {
        const saved = await saveMemberDrivePreference(profile.uid, '', '');
        onDrivePreferenceUpdated(saved);
        setFolderNameInput('');
        setFolderMsg(
          'Cleared designated folder. New Google Docs and Drive uploads will save to your Drive root until a folder is designated.'
        );
      } catch (err: unknown) {
        setFolderErr(
          err instanceof Error ? err.message : 'Unable to update folder setting.'
        );
      } finally {
        setSavingFolder(false);
      }
      return;
    }

    const extractedId = extractDriveFolderId(raw);
    if (!extractedId) {
      setFolderErr(
        'Enter a valid Google Drive folder URL or folder ID.'
      );
      return;
    }

    setSavingFolder(true);
    try {
      let token = getWorkspaceToken();
      if (!token) {
        token = await onConnectWorkspace();
      }
      if (!token) {
        throw new Error(
          'Connect Google Docs & Drive first to verify folder access.'
        );
      }

      const meta = await getDriveFolderMetadata(token, extractedId);
      const saved = await saveMemberDrivePreference(
        profile.uid,
        meta.id,
        meta.name
      );
      setFolderInput(meta.id);
      setFolderNameInput(meta.name);
      onDrivePreferenceUpdated(saved);
      setFolderMsg(
        `Verified and designated folder "${meta.name}" for Google Docs and Drive uploads.`
      );
    } catch (err: unknown) {
      if (err instanceof WorkspaceApiError && err.isAuthExpired) {
        onWorkspaceAuthExpired(
          'Google Drive authorization expired or was revoked. Please reconnect to verify the folder.'
        );
      }
      setFolderErr(
        err instanceof Error
          ? err.message
          : 'Could not verify the specified Google Drive folder.'
      );
    } finally {
      setSavingFolder(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E4E2D8] pb-5">
        <h1 className="font-editorial text-2xl font-semibold text-[#141D17] sm:text-3xl">
          Account Settings &amp; Drive Destination
        </h1>
        <p className="mt-1 text-sm text-[#424E46]">
          Manage your CAS member profile and configure your Google Docs &amp; Drive workspace destination.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Profile Settings */}
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6"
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
              <p className="text-[#5B665F]">Google Email</p>
              <p className="mt-0.5 truncate font-medium text-[#141D17]">
                {profile.email}
              </p>
            </div>
            <div>
              <p className="text-[#5B665F]">Assigned Role</p>
              <p className="mt-0.5 font-semibold text-[#0F401D]">Team Member</p>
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

        {/* Google Docs & Drive Authorization + Designated Folder */}
        <section className="space-y-5 rounded-lg border border-[#E4E2D8] bg-white p-6 lg:col-span-6">
          <div>
            <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
              Google Docs &amp; Drive Destination
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#424E46]">
              Authorize your Google account for Google Docs and Google Drive, and optionally designate the shared CAS Content Hub folder ID where new documents and images should be stored.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E4E2D8] bg-[#FAF9F5] p-4">
            <div>
              <p className="text-xs font-semibold text-[#141D17]">
                Workspace Authorization
              </p>
              <p className="mt-0.5 text-xs text-[#5B665F]">
                {workspaceConnected
                  ? 'Google Docs and Google Drive access is active for this session.'
                  : 'Authorization needed to create Docs, upload images, or browse Drive.'}
              </p>
            </div>
            <GoogleSignInButton
              onClick={() => void onConnectWorkspace()}
              disabled={workspaceConnecting}
              label={
                workspaceConnecting
                  ? 'Connecting...'
                  : workspaceConnected
                  ? 'Reconnect Google'
                  : 'Connect Google'
              }
            />
          </div>

          <form onSubmit={handleVerifyAndSaveFolder} className="space-y-4">
            {folderErr && (
              <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
                {folderErr}
              </div>
            )}
            {folderMsg && (
              <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-2.5 text-xs text-[#0F401D]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{folderMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Designated Google Drive Folder URL or ID
              </label>
              <input
                type="text"
                value={folderInput}
                onChange={(e) => setFolderInput(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/... or folder ID"
                className="mt-1 w-full rounded-md border border-[#D5D4CB] px-3 py-2 text-xs text-[#141D17]"
              />
              <p className="mt-1 text-[11px] text-[#5B665F]">
                Leave blank to save directly in your authorized Google Drive root until a shared CAS folder is configured.
              </p>
            </div>

            {drivePreference?.designatedFolderId && (
              <div className="flex items-center justify-between rounded-md border border-[#E4E2D8] bg-[#FAF9F5] px-3.5 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <FolderOpen className="h-4 w-4 shrink-0 text-[#0F401D]" />
                  <span className="truncate font-medium text-[#141D17]">
                    {folderNameInput || drivePreference.designatedFolderId}
                  </span>
                </div>
                <a
                  href={`https://drive.google.com/drive/folders/${drivePreference.designatedFolderId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-[#0F401D] hover:underline"
                >
                  <span>Open</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            <button
              type="submit"
              disabled={savingFolder}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[#0F401D] bg-white px-4 py-2 text-xs font-medium text-[#0F401D] hover:bg-[#F2F7F3] disabled:opacity-60"
            >
              {savingFolder ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FolderOpen className="h-3.5 w-3.5" />
              )}
              <span>Verify &amp; Save Folder Destination</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
