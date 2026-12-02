import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  claimOwnerAccount,
  fetchOwnerClaimStatus,
  isOwnerProfile,
  OwnerClaimStatusResponse,
  UserProfile,
} from '../services/firebaseClient';

interface OwnerClaimCardProps {
  profile: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
}

export const OwnerClaimCard: React.FC<OwnerClaimCardProps> = ({
  profile,
  onProfileUpdated,
}) => {
  const [status, setStatus] = useState<OwnerClaimStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [secretInput, setSecretInput] = useState('');
  const [passphraseInput, setPassphraseInput] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isEligibleName = profile.fullName.trim() === 'John Lloyd Romero';

  useEffect(() => {
    const user = auth.currentUser;
    if (!user || !isEligibleName || isOwnerProfile(profile)) {
      return;
    }

    let active = true;
    setLoading(true);
    fetchOwnerClaimStatus(user)
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch(() => {
        // Non-blocking check
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [profile, isEligibleName]);

  if (!isEligibleName || isOwnerProfile(profile) || loading || !status) {
    return null;
  }

  if (status.claimed || !status.callerEligible) {
    return null;
  }

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    if (status.secretConfigured) {
      if (!secretInput.trim()) {
        setErrorMsg('Enter the Owner claim verification secret.');
        return;
      }
    } else {
      if (passphraseInput.trim().length < 10) {
        setErrorMsg(
          'Initialization passphrase must be at least 10 characters.'
        );
        return;
      }
      if (passphraseInput.trim() !== confirmPassphrase.trim()) {
        setErrorMsg('Passphrase and confirmation do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const updated = await claimOwnerAccount(
        user,
        status.secretConfigured
          ? { claimSecret: secretInput.trim() }
          : { setupPassphrase: passphraseInput.trim() }
      );
      setSuccessMsg(
        'Permanent Owner privileges have been bound to your Firebase UID.'
      );
      onProfileUpdated(updated);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete Owner claim.'
      );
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
            Your verified account matches the initial Owner identity and can perform a one-time permanent Owner claim bound to your Firebase UID ({profile.uid.slice(0, 8)}…). Once claimed, no other account can claim Owner privileges.
          </p>
        </div>
      </div>

      {!status.iamReady && (
        <div className="flex items-start gap-2 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Server-side Firestore &amp; Auth IAM permissions must be enabled on this project before the one-time Owner claim transaction can execute.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#6B1422]">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-2.5 text-xs text-[#0F401D]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleClaim} className="space-y-3">
        {status.secretConfigured ? (
          <div>
            <label className="block text-xs font-medium text-[#141D17]">
              Owner Claim Verification Secret
            </label>
            <input
              type="password"
              required
              value={secretInput}
              onChange={(e) => setSecretInput(e.target.value)}
              placeholder="Enter configured OWNER_CLAIM_SECRET"
              disabled={submitting}
              className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                One-Time Owner Setup Passphrase
              </label>
              <input
                type="password"
                required
                minLength={10}
                value={passphraseInput}
                onChange={(e) => setPassphraseInput(e.target.value)}
                placeholder="Minimum 10 characters"
                disabled={submitting}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141D17]">
                Confirm Setup Passphrase
              </label>
              <input
                type="password"
                required
                minLength={10}
                value={confirmPassphrase}
                onChange={(e) => setConfirmPassphrase(e.target.value)}
                placeholder="Re-enter passphrase"
                disabled={submitting}
                className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-white px-3 py-2 text-xs text-[#141D17]"
              />
            </div>
          </div>
        )}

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
              {status.secretConfigured ? (
                <KeyRound className="h-3.5 w-3.5" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Claim Permanent Owner Role</span>
            </>
          )}
        </button>
      </form>
    </section>
  );
};
