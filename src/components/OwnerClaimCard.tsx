import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  claimOwnerAccount,
  fetchOwnerClaimStatus,
  formatFirebaseAuthError,
  isOwnerProfile,
  linkOrSignInGoogleForPromotedUser,
  OwnerClaimStatusResponse,
  UserProfile,
} from '../services/firebaseClient';

interface OwnerClaimCardProps {
  profile: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
}

const OWNER_ELIGIBLE_FULL_NAME = 'John Lloyd Romero';
const OWNER_ELIGIBLE_EMAIL = 'johnlloydyesha@gmail.com';

export const OwnerClaimCard: React.FC<OwnerClaimCardProps> = ({
  profile,
  onProfileUpdated,
}) => {
  const [status, setStatus] = useState<OwnerClaimStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifyingGoogle, setVerifyingGoogle] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isEligibleIdentity =
    profile.fullName.trim() === OWNER_ELIGIBLE_FULL_NAME &&
    (profile.email || '').trim().toLowerCase() === OWNER_ELIGIBLE_EMAIL;

  useEffect(() => {
    const user = auth.currentUser;
    if (!user || !isEligibleIdentity || isOwnerProfile(profile)) {
      return;
    }

    let active = true;
    setLoading(true);
    setErrorMsg(null);
    fetchOwnerClaimStatus(user)
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(formatFirebaseAuthError(err));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [profile, isEligibleIdentity]);

  if (!isEligibleIdentity || isOwnerProfile(profile) || loading) {
    return null;
  }

  if (status && (status.claimed || !status.callerEligible)) {
    return null;
  }

  if (!status && !errorMsg) {
    return null;
  }

  const handleVerifyGoogle = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setVerifyingGoogle(true);
    try {
      const verifiedUser = await linkOrSignInGoogleForPromotedUser(
        OWNER_ELIGIBLE_EMAIL
      );
      await verifiedUser.getIdToken(true).catch(() => undefined);
      const nextStatus = await fetchOwnerClaimStatus(verifiedUser);
      setStatus(nextStatus);
      if (nextStatus.claimed && !nextStatus.callerIsOwner) {
        setErrorMsg(
          'Owner privileges have already been permanently claimed by another UID.'
        );
      }
    } catch (err: unknown) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setVerifyingGoogle(false);
    }
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await user.getIdToken(true).catch(() => undefined);
      const updated = await claimOwnerAccount(user);
      setSuccessMsg(
        'Permanent Owner privileges have been bound to your Firebase UID.'
      );
      onProfileUpdated(updated);
    } catch (err: unknown) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-lg border border-[#C48F14]/50 bg-[#FCF9EE] p-6 space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#C48F14]/40 bg-[#FCF4DC] text-[#6F4D02]">
          <Crown className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-editorial text-lg font-semibold text-[#141D17]">
            Owner / Super Admin Initialization
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#424E46]">
            Your account ({OWNER_ELIGIBLE_EMAIL}) matches the designated initial Owner identity and can execute a one-time permanent Owner claim bound to your Firebase UID ({profile.uid.slice(0, 8)}…). Once claimed, no other account can claim Owner privileges.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-2.5 text-xs text-[#0F401D]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {status && !status.emailVerified ? (
        <div className="space-y-3 rounded-md border border-[#E7D8B0] bg-white p-4">
          <p className="text-xs leading-relaxed text-[#424E46]">
            Firestore Security Rules require a verified Google email token before binding the permanent Owner record. Verify your{' '}
            <strong className="text-[#141D17]">{OWNER_ELIGIBLE_EMAIL}</strong>{' '}
            Google account to unlock the one-time Owner claim.
          </p>
          <button
            type="button"
            onClick={() => void handleVerifyGoogle()}
            disabled={verifyingGoogle}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
          >
            {verifyingGoogle ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Verifying Google Account...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Verify with Google ({OWNER_ELIGIBLE_EMAIL})</span>
              </>
            )}
          </button>
        </div>
      ) : status ? (
        <form onSubmit={handleClaim} className="space-y-3">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#0F401D] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A2E14] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Binding Permanent Owner Role...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Claim Permanent Owner Role</span>
              </>
            )}
          </button>
        </form>
      ) : null}
    </section>
  );
};
