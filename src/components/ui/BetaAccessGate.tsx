import { useState } from 'react';
import { Lock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';

interface BetaAccessGateProps {
  featureName: string;
}

export function BetaAccessGate({ featureName }: BetaAccessGateProps) {
  const { firebaseUser, betaAccess, refreshBetaAccess, signOutUser } = useAuth();
  const { navigate } = useWorkspace();
  const [checking, setChecking] = useState(false);

  const handleRecheck = async () => {
    setChecking(true);
    try {
      await refreshBetaAccess();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-amber-300/70 bg-white p-6 sm:p-8 shadow-sm dark:border-amber-500/35 dark:bg-[#15151B]">
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
          <Lock className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Private Closed Beta · Allowlist Required
          </p>
          <h2 className="font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            {featureName} is restricted to approved beta accounts
          </h2>
          <p className="text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
            {betaAccess.reason ||
              'Your Google account is signed in, but it is not currently on the server-enforced PIXORA STUDIO beta allowlist.'}
          </p>

          {(betaAccess.verifiedEmail || firebaseUser?.email) && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-1.5 text-xs text-[#3F3F46] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#D4D4D8]">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                Signed in as <strong>{betaAccess.verifiedEmail || firebaseUser?.email}</strong>
                {firebaseUser && !firebaseUser.emailVerified ? ' (email unverified)' : ''}
              </span>
            </div>
          )}

          <p className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            You can continue using the public Template Gallery and local browser editor, or ask the organizer to add your email to the private beta allowlist.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={checking}
              onClick={() => void handleRecheck()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3.5 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-60 dark:bg-[#7C3AED]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking...' : 'Re-check Access'}
            </button>
            <button
              type="button"
              onClick={() => navigate('templates')}
              className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            >
              Browse Public Templates
            </button>
            <button
              type="button"
              onClick={() => navigate('plans')}
              className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
            >
              Account &amp; Data Deletion
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#DC2626] hover:bg-red-50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
