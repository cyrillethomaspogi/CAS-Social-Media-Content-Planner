import React, { useEffect, useState } from 'react';
import { Loader2, Upload, UserCheck } from 'lucide-react';
import {
  CasProgram,
  composeFullName,
  deriveSuggestedNamesFromFullName,
  RegistrationFormInput,
} from '../services/firebaseClient';

interface FirstTimeRegistrationFormProps {
  portalKind: 'team_member' | 'team_head';
  verifiedEmail: string;
  initialFullName?: string;
  accountLabel?: string;
  submitting: boolean;
  serverError: string | null;
  onSubmit: (input: RegistrationFormInput) => Promise<void>;
  onSwitchAccount: () => void;
}

export const FirstTimeRegistrationForm: React.FC<
  FirstTimeRegistrationFormProps
> = ({
  portalKind,
  verifiedEmail,
  initialFullName = '',
  accountLabel = 'Signed in Google Account',
  submitting,
  serverError,
  onSubmit,
  onSwitchAccount,
}) => {
  const suggested = deriveSuggestedNamesFromFullName(initialFullName);
  const [firstName, setFirstName] = useState(suggested.firstName);
  const [lastName, setLastName] = useState(suggested.lastName);
  const [nickname, setNickname] = useState('');
  const [program, setProgram] = useState<CasProgram>('BACOMM');
  const [section, setSection] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(
    null
  );
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const isHead = portalKind === 'team_head';

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValidationError(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setProfilePictureFile(null);
      setPreviewUrl('');
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setValidationError('Please upload a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setValidationError('Profile picture must be 2 MB or smaller.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setProfilePictureFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedNickname = nickname.trim();
    const trimmedSection = section.trim();
    const trimmedSchoolId = schoolId.trim();

    if (trimmedFirst.length < 1 || trimmedFirst.length > 60) {
      setValidationError('First Name must be between 1 and 60 characters.');
      return;
    }
    if (trimmedLast.length < 1 || trimmedLast.length > 60) {
      setValidationError('Last Name must be between 1 and 60 characters.');
      return;
    }
    if (trimmedNickname.length < 1 || trimmedNickname.length > 40) {
      setValidationError('Nickname must be between 1 and 40 characters.');
      return;
    }
    if (composeFullName(trimmedFirst, trimmedLast).length < 2) {
      setValidationError('First Name and Last Name combined must be at least 2 characters.');
      return;
    }
    if (program !== 'BACOMM' && program !== 'BSSW') {
      setValidationError('Please select either BACOMM or BSSW.');
      return;
    }
    if (trimmedSection.length < 1 || trimmedSection.length > 40) {
      setValidationError('Please enter your section (1 to 40 characters).');
      return;
    }
    if (
      !/^[a-zA-Z0-9-]+$/.test(trimmedSchoolId) ||
      trimmedSchoolId.length < 2 ||
      trimmedSchoolId.length > 40
    ) {
      setValidationError(
        'School ID must be 2 to 40 letters, numbers, or hyphens.'
      );
      return;
    }

    await onSubmit({
      firstName: trimmedFirst,
      lastName: trimmedLast,
      nickname: trimmedNickname,
      program,
      section: trimmedSection,
      schoolId: trimmedSchoolId,
      profilePictureFile,
    });
  };

  const activeError = validationError || serverError;

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-left">
      <div className="rounded-md border border-[#E4E2D8] bg-[#FAF9F5] px-3.5 py-2.5">
        <p className="text-[11px] font-medium text-[#5B665F]">
          {accountLabel}
        </p>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold text-[#141D17]">
            {verifiedEmail}
          </span>
          <button
            type="button"
            onClick={onSwitchAccount}
            disabled={submitting}
            className="shrink-0 text-[11px] font-medium text-[#0F401D] underline underline-offset-2 hover:text-[#0A2E14]"
          >
            Switch
          </button>
        </div>
      </div>

      {activeError && (
        <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
          {activeError}
        </div>
      )}

      {/* 1. First Name & Last Name */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="reg-first-name"
            className="block text-xs font-medium text-[#141D17]"
          >
            First Name
          </label>
          <input
            id="reg-first-name"
            type="text"
            required
            maxLength={60}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="e.g. Marco Antonio"
            disabled={submitting}
            className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          />
        </div>

        <div>
          <label
            htmlFor="reg-last-name"
            className="block text-xs font-medium text-[#141D17]"
          >
            Last Name
          </label>
          <input
            id="reg-last-name"
            type="text"
            required
            maxLength={60}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="e.g. Reyes"
            disabled={submitting}
            className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          />
        </div>
      </div>

      {/* Nickname */}
      <div>
        <label
          htmlFor="reg-nickname"
          className="block text-xs font-medium text-[#141D17]"
        >
          Nickname
        </label>
        <input
          id="reg-nickname"
          type="text"
          required
          maxLength={40}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="e.g. Marco"
          disabled={submitting}
          className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
        />
        <p className="mt-1 text-[11px] text-[#5B665F]">
          Used for your personalized dashboard greeting.
        </p>
      </div>

      {/* 2. Program & 3. Section */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="reg-program"
            className="block text-xs font-medium text-[#141D17]"
          >
            Program
          </label>
          <select
            id="reg-program"
            value={program}
            onChange={(e) => setProgram(e.target.value as CasProgram)}
            disabled={submitting}
            className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          >
            <option value="BACOMM">BACOMM</option>
            <option value="BSSW">BSSW</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="reg-section"
            className="block text-xs font-medium text-[#141D17]"
          >
            Section
          </label>
          <input
            id="reg-section"
            type="text"
            required
            maxLength={40}
            value={section}
            onChange={(e) => setSection(e.target.value)}
            placeholder="e.g. 3A"
            disabled={submitting}
            className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          />
        </div>
      </div>

      {/* 5. School ID */}
      <div>
        <label
          htmlFor="reg-school-id"
          className="block text-xs font-medium text-[#141D17]"
        >
          School ID
        </label>
        <input
          id="reg-school-id"
          type="text"
          required
          maxLength={40}
          value={schoolId}
          onChange={(e) => setSchoolId(e.target.value)}
          placeholder="e.g. 2024-00148"
          disabled={submitting}
          className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
        />
      </div>

      {/* 4. Profile Picture */}
      <div>
        <label
          htmlFor="reg-profile-picture"
          className="block text-xs font-medium text-[#141D17]"
        >
          Profile Picture
        </label>
        <div className="mt-1.5 flex items-center gap-3.5 rounded-md border border-dashed border-[#D5D4CB] bg-[#FAF9F5] p-3">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Profile preview"
              className="h-12 w-12 shrink-0 rounded-full border border-[#E4E2D8] object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E4E2D8] bg-white text-[#5B665F]">
              <Upload className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <input
              id="reg-profile-picture"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={submitting}
              className="block w-full text-xs text-[#424E46] file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-[#E4E2D8] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#141D17] hover:file:bg-[#F3F2EC]"
            />
            <p className="mt-1 text-[11px] text-[#5B665F]">
              JPG, PNG, or WEBP up to 2 MB.
            </p>
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className={`mt-2 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-medium text-white transition-colors disabled:opacity-60 ${
          isHead
            ? 'bg-[#6B1422] hover:bg-[#520F1A]'
            : 'bg-[#0F401D] hover:bg-[#0A2E14]'
        }`}
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Completing Registration...</span>
          </>
        ) : (
          <>
            <UserCheck className="h-4 w-4" />
            <span>Complete Registration &amp; Enter Portal</span>
          </>
        )}
      </button>
    </form>
  );
};
