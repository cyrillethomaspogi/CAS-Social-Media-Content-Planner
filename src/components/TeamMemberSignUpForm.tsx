import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Upload, UserPlus } from 'lucide-react';
import {
  CasProgram,
  composeFullName,
  EMAIL_ADDRESS_REGEX,
  ManualRegistrationInput,
  SCHOOL_ID_REGEX,
} from '../services/firebaseClient';

interface TeamMemberSignUpFormProps {
  submitting: boolean;
  serverError: string | null;
  onSubmit: (input: ManualRegistrationInput) => Promise<void>;
  onBackToSignIn: () => void;
}

export const TeamMemberSignUpForm: React.FC<TeamMemberSignUpFormProps> = ({
  submitting,
  serverError,
  onSubmit,
  onBackToSignIn,
}) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [nickname, setNickname] = useState('');
  const [program, setProgram] = useState<CasProgram>('BACOMM');
  const [section, setSection] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(
    null
  );
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);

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
    const trimmedEmail = email.trim();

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
      !SCHOOL_ID_REGEX.test(trimmedSchoolId) ||
      trimmedSchoolId.length < 2 ||
      trimmedSchoolId.length > 40
    ) {
      setValidationError(
        'School ID must be 2 to 40 letters, numbers, or hyphens.'
      );
      return;
    }
    if (!EMAIL_ADDRESS_REGEX.test(trimmedEmail)) {
      setValidationError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setValidationError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setValidationError('Password and Confirm Password do not match.');
      return;
    }

    await onSubmit({
      firstName: trimmedFirst,
      lastName: trimmedLast,
      nickname: trimmedNickname,
      program,
      section: trimmedSection,
      schoolId: trimmedSchoolId,
      email: trimmedEmail,
      password,
      confirmPassword,
      profilePictureFile,
    });
  };

  const activeError = validationError || serverError;

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4 text-left">
      {activeError && (
        <div
          role="alert"
          className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs leading-relaxed text-[#6B1422]"
        >
          {activeError}
        </div>
      )}

      {/* 1. First Name & Last Name */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="signup-first-name"
            className="block text-xs font-medium text-[#141D17]"
          >
            First Name
          </label>
          <input
            id="signup-first-name"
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
            htmlFor="signup-last-name"
            className="block text-xs font-medium text-[#141D17]"
          >
            Last Name
          </label>
          <input
            id="signup-last-name"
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
          htmlFor="signup-nickname"
          className="block text-xs font-medium text-[#141D17]"
        >
          Nickname
        </label>
        <input
          id="signup-nickname"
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
            htmlFor="signup-program"
            className="block text-xs font-medium text-[#141D17]"
          >
            Program
          </label>
          <select
            id="signup-program"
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
            htmlFor="signup-section"
            className="block text-xs font-medium text-[#141D17]"
          >
            Section
          </label>
          <input
            id="signup-section"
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

      {/* 4. Profile Picture */}
      <div>
        <label
          htmlFor="signup-profile-picture"
          className="block text-xs font-medium text-[#141D17]"
        >
          Profile Picture <span className="font-normal text-[#5B665F]">(Optional)</span>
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
              id="signup-profile-picture"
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

      {/* 5. School ID */}
      <div>
        <label
          htmlFor="signup-school-id"
          className="block text-xs font-medium text-[#141D17]"
        >
          School ID
        </label>
        <input
          id="signup-school-id"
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

      {/* 6. Email Address */}
      <div>
        <label
          htmlFor="signup-email"
          className="block text-xs font-medium text-[#141D17]"
        >
          Email Address
        </label>
        <input
          id="signup-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          disabled={submitting}
          className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
        />
      </div>

      {/* 7. Password */}
      <div>
        <label
          htmlFor="signup-password"
          className="block text-xs font-medium text-[#141D17]"
        >
          Password
        </label>
        <div className="relative mt-1">
          <input
            id="signup-password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            disabled={submitting}
            className="w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] py-2.5 pl-3 pr-10 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-[#5B665F] hover:text-[#141D17]"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* 8. Confirm Password */}
      <div>
        <label
          htmlFor="signup-confirm-password"
          className="block text-xs font-medium text-[#141D17]"
        >
          Confirm Password
        </label>
        <div className="relative mt-1">
          <input
            id="signup-confirm-password"
            type={showConfirmPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            disabled={submitting}
            className="w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] py-2.5 pl-3 pr-10 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={
              showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
            }
            className="absolute inset-y-0 right-0 flex items-center px-3 text-[#5B665F] hover:text-[#141D17]"
          >
            {showConfirmPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-2 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md bg-[#0F401D] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0A2E14] disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Creating Team Member Account...</span>
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" />
            <span>Create Account &amp; Enter Workspace</span>
          </>
        )}
      </button>

      <p className="pt-1 text-center text-xs text-[#424E46]">
        Already registered?{' '}
        <button
          type="button"
          onClick={onBackToSignIn}
          disabled={submitting}
          className="font-semibold text-[#0F401D] underline-offset-4 hover:underline"
        >
          Sign In
        </button>
      </p>
    </form>
  );
};
