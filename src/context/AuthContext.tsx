import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { fetchBetaAccessStatus, requestAccountDeletion } from '../lib/aiClient';
import {
  auth,
  db,
  ensureAuthPersistenceReady,
  firebaseConfigStatus,
  getAuthHeaders,
  googleProvider,
} from '../lib/firebase';
import {
  createFeedbackSubmission,
  ensureUserProfile,
  fetchUserBillingHistory,
  fetchUserFeedback,
  fetchUserReferrals,
  fetchUserUsageLogs,
  logUserActivityEvent,
  mapUserProfileDoc,
  updateUserProfileFields,
} from '../lib/firestoreWorkspace';
import {
  buildQuotaSummary,
  detectBrowserTimezone,
  detectDefaultCurrency,
  getCurrentPeriodKey,
  isValidReferralCodeFormat,
} from '../lib/saas/plans';
import type {
  BetaAccessStatus,
  BillingRecord,
  CurrencyCode,
  FeedbackCategory,
  FeedbackRecord,
  QuotaSummary,
  ReferralRecord,
  UsageEventRecord,
  UsageEventType,
  UserProfile,
} from '../types/saas';
import type { WorkspaceLanguage } from '../types/workspace';

const PENDING_REF_STORAGE_KEY = 'pixora.pendingReferralCode.v1';
const PENDING_AUTH_REDIRECT_KEY = 'pixora.authRedirectPending.v1';

function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function setPendingRedirectFlag(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.sessionStorage.setItem(PENDING_AUTH_REDIRECT_KEY, String(Date.now()));
    } else {
      window.sessionStorage.removeItem(PENDING_AUTH_REDIRECT_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function hasPendingRedirectFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.sessionStorage.getItem(PENDING_AUTH_REDIRECT_KEY));
  } catch {
    return false;
  }
}

function formatGoogleAuthError(err: unknown): { code: string; message: string } {
  const code = (err as { code?: string })?.code || 'auth/unknown';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  const embedded = isEmbeddedIframe();

  if (code === 'auth/popup-closed-by-user') {
    return {
      code,
      message:
        'Google Sign-In popup was closed before completing login (auth/popup-closed-by-user). Please try again and complete the sign-in window.',
    };
  }
  if (code === 'auth/cancelled-popup-request') {
    return {
      code,
      message:
        'A previous sign-in window was superseded (auth/cancelled-popup-request). Please click Continue with Google once and wait for the popup.',
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      message: embedded
        ? 'Your browser blocked the Google Sign-In popup inside this embedded preview (auth/popup-blocked). Allow popups for this site or open PIXORA STUDIO in a standalone browser tab to sign in.'
        : 'Your browser blocked the Google Sign-In popup (auth/popup-blocked). Switching to redirect sign-in or allow popups for PIXORA STUDIO.',
    };
  }
  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      message: `Domain "${host}" is not authorized in Firebase Authentication (auth/unauthorized-domain). Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`,
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      message:
        'Google Sign-In provider is disabled in Firebase Authentication (auth/operation-not-allowed). Enable Google under Firebase Console -> Authentication -> Sign-in method.',
    };
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
    return {
      code,
      message: `Firebase Web App configuration was rejected (${code}). Verify your VITE_FIREBASE_* values match Firebase Console for pixora-studio-5b8dd.`,
    };
  }
  if (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
    return {
      code,
      message: embedded
        ? `This browser or embedded view restricted popup/storage access (${code}). Open PIXORA STUDIO directly in Chrome/Safari with cookies enabled and try again.`
        : `This browser restricted popup/storage access (${code}). Try redirect sign-in or enable cookies/storage for PIXORA STUDIO.`,
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      code,
      message:
        'Network error while contacting Google Sign-In (auth/network-request-failed). Check your internet connection and retry.',
    };
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return {
      code,
      message:
        'An account already exists with this email using a different sign-in provider (auth/account-exists-with-different-credential).',
    };
  }
  if (code === 'auth/internal-error') {
    return {
      code,
      message:
        'Google Authentication returned an internal error (auth/internal-error). Check OAuth consent screen/authorized domains or retry in a standalone tab.',
    };
  }
  return {
    code,
    message: `Google Sign-In failed (${code}). Please retry or open PIXORA STUDIO in a full browser tab.`,
  };
}

interface AuthContextValue {
  firebaseConfigured: boolean;
  missingFirebaseKeys: string[];
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  isAdmin: boolean;
  betaAccess: BetaAccessStatus;
  refreshBetaAccess: () => Promise<BetaAccessStatus>;
  signingIn: boolean;
  authError: string | null;
  authErrorCode: string | null;
  isEmbeddedPreview: boolean;
  clearAuthError: () => void;

  quotaSummary: QuotaSummary;
  recentUsageLogs: UsageEventRecord[];
  referrals: ReferralRecord[];
  billingHistory: BillingRecord[];
  userFeedback: FeedbackRecord[];
  pendingReferralCode: string | null;

  signInWithGoogle: () => Promise<boolean>;
  signInWithGoogleRedirect: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  refreshAccountData: () => Promise<void>;
  updateProfilePreferences: (patch: {
    displayName?: string;
    currency?: CurrencyCode;
    language?: WorkspaceLanguage;
    timezone?: string;
  }) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  recordActivityEvent: (params: {
    eventType: UsageEventType;
    feature: string;
    status: 'success' | 'quota_blocked' | 'error';
    errorCode?: string;
    isExport?: boolean;
  }) => Promise<void>;
  submitUserFeedback: (params: {
    category: FeedbackCategory;
    rating: number;
    title: string;
    message: string;
    pageContext: string;
  }) => Promise<FeedbackRecord>;
  deleteAccountAndAllData: (clearLocalWorkspace: () => void) => Promise<{ ok: boolean; message: string }>;

  showOnboardingModal: boolean;
  dismissOnboardingModal: () => void;
  openOnboardingModal: () => void;
}

const DEFAULT_BETA_ACCESS: BetaAccessStatus = {
  checked: false,
  allowed: false,
  isAdmin: false,
  mode: 'allowlist',
  source: 'none',
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [hasAdminClaim, setHasAdminClaim] = useState(false);
  const [betaAccess, setBetaAccess] = useState<BetaAccessStatus>(DEFAULT_BETA_ACCESS);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const signInInFlightRef = useRef<Promise<boolean> | null>(null);
  const authSessionSeqRef = useRef(0);
  const embeddedPreview = useMemo(() => isEmbeddedIframe(), []);

  const [recentUsageLogs, setRecentUsageLogs] = useState<UsageEventRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [billingHistory, setBillingHistory] = useState<BillingRecord[]>([]);
  const [userFeedback, setUserFeedback] = useState<FeedbackRecord[]>([]);
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);

  const [pendingReferralCode, setPendingReferralCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get('ref');
      if (fromUrl && isValidReferralCodeFormat(fromUrl)) {
        const normalized = fromUrl.trim().toUpperCase();
        window.sessionStorage.setItem(PENDING_REF_STORAGE_KEY, normalized);
        return normalized;
      }
      const cached = window.sessionStorage.getItem(PENDING_REF_STORAGE_KEY);
      return cached && isValidReferralCodeFormat(cached) ? cached : null;
    } catch {
      return null;
    }
  });

  const pendingReferralRef = useRef<string | null>(pendingReferralCode);
  useEffect(() => {
    pendingReferralRef.current = pendingReferralCode;
  }, [pendingReferralCode]);

  const loadAccountCollections = useCallback(async (uid: string, allowServerQuota = true) => {
    if (!db) return;
    const [logs, refs, billing, fb] = await Promise.all([
      fetchUserUsageLogs(uid, 20),
      fetchUserReferrals(uid),
      fetchUserBillingHistory(uid),
      fetchUserFeedback(uid),
    ]);
    setRecentUsageLogs(logs);
    setReferrals(refs);
    setBillingHistory(billing);
    setUserFeedback(fb);

    if (!allowServerQuota) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/account/quota', { headers });
      if (res.ok) {
        const data = (await res.json()) as { gatewayConfigured?: boolean };
        setGatewayConfigured(Boolean(data.gatewayConfigured));
      }
    } catch {
      // Keep default gatewayConfigured = false
    }
  }, []);

  useEffect(() => {
    if (!auth || !db) {
      setFirebaseUser(null);
      setUserProfile(null);
      setAuthReady(true);
      return;
    }

    const activeAuth = auth;
    const activeDb = db;
    let isMounted = true;
    let unsubProfile: (() => void) | null = null;
    let unsubAuth: (() => void) | null = null;
    let redirectCheckDone = false;
    let authEventReceived = false;

    const maybeMarkReady = () => {
      if (isMounted && redirectCheckDone && authEventReceived) {
        setAuthReady(true);
      }
    };

    const bootstrapAuth = async () => {
      await ensureAuthPersistenceReady();
      if (!isMounted) return;

      const hadPendingRedirect = hasPendingRedirectFlag();
      if (hadPendingRedirect) {
        setSigningIn(true);
      }

      // Always resolve redirect result on load before finalizing authReady
      try {
        const redirectResult = await getRedirectResult(activeAuth);
        if (isMounted && redirectResult?.user) {
          setPendingRedirectFlag(false);
          setFirebaseUser(redirectResult.user);
          setAuthError(null);
          setAuthErrorCode(null);
        } else if (hadPendingRedirect) {
          setPendingRedirectFlag(false);
          if (typeof activeAuth.authStateReady === 'function') {
            await activeAuth.authStateReady();
          }
          if (isMounted && !activeAuth.currentUser) {
            setAuthErrorCode('auth/redirect-storage-blocked');
            setAuthError(
              'Google redirect returned without an active session. Modern browsers can block cross-domain redirect storage; please try popup sign-in or allow third-party cookies for pixora-studio-5b8dd.firebaseapp.com.'
            );
          }
        }
      } catch (err) {
        setPendingRedirectFlag(false);
        if (isMounted) {
          const formatted = formatGoogleAuthError(err);
          setAuthErrorCode(formatted.code);
          setAuthError(formatted.message);
        }
      } finally {
        redirectCheckDone = true;
        if (isMounted && hadPendingRedirect) {
          setSigningIn(false);
        }
        maybeMarkReady();
      }

      if (!isMounted) return;

      unsubAuth = onAuthStateChanged(activeAuth, async (user) => {
        if (!isMounted) return;
        const sessionSeq = ++authSessionSeqRef.current;

        if (unsubProfile) {
          unsubProfile();
          unsubProfile = null;
        }

        setFirebaseUser(user);

        if (!user) {
          setHasAdminClaim(false);
          setBetaAccess(DEFAULT_BETA_ACCESS);
          setUserProfile(null);
          setRecentUsageLogs([]);
          setReferrals([]);
          setBillingHistory([]);
          setUserFeedback([]);
          setShowOnboardingModal(false);
          authEventReceived = true;
          maybeMarkReady();
          return;
        }

        // Clear prior sign-in errors and reset beta status while verifying the active session
        setAuthError(null);
        setAuthErrorCode(null);
        setBetaAccess(DEFAULT_BETA_ACCESS);

        try {
          const tokenResult = await user.getIdTokenResult();
          if (isMounted && authSessionSeqRef.current === sessionSeq) {
            setHasAdminClaim(
              Boolean(
                user.emailVerified &&
                  (tokenResult.claims.admin === true || tokenResult.claims.role === 'admin')
              )
            );
          }
        } catch {
          if (isMounted && authSessionSeqRef.current === sessionSeq) {
            setHasAdminClaim(false);
          }
        }

        const accessStatus = await fetchBetaAccessStatus({ user });
        if (!isMounted || authSessionSeqRef.current !== sessionSeq) return;
        setBetaAccess(accessStatus);

        try {
          const pendingRef = pendingReferralRef.current;
          const { profile, isNewUser } = await ensureUserProfile(user, pendingRef);
          if (!isMounted || authSessionSeqRef.current !== sessionSeq) return;
          setUserProfile(profile);

          if (pendingRef) {
            try {
              window.sessionStorage.removeItem(PENDING_REF_STORAGE_KEY);
            } catch {
              // Ignore
            }
            pendingReferralRef.current = null;
            setPendingReferralCode(null);
          }

          if (accessStatus.allowed && (isNewUser || !profile.onboardingCompleted)) {
            setShowOnboardingModal(true);
          }

          unsubProfile = onSnapshot(
            doc(activeDb, 'users', user.uid),
            (snap) => {
              if (snap.exists() && authSessionSeqRef.current === sessionSeq) {
                setUserProfile(mapUserProfileDoc(snap.data() as Record<string, unknown>, user.uid));
              }
            },
            (error) => {
              console.warn('Firestore profile listener error:', error?.code || error?.message);
              if (isMounted && authSessionSeqRef.current === sessionSeq) {
                const code = (error as { code?: string })?.code || 'firestore/permission-denied';
                setAuthErrorCode(code);
                setAuthError(
                  `Signed in to Google, but live Firestore profile sync failed (${code}). Verify your published Firestore Security Rules for pixora-studio-5b8dd.`
                );
              }
            }
          );

          await loadAccountCollections(user.uid, accessStatus.allowed);
        } catch (err) {
          if (!isMounted || authSessionSeqRef.current !== sessionSeq) return;
          const rawMsg = err instanceof Error ? err.message : '';
          const isPermissionDenied =
            rawMsg.includes('permission-denied') || rawMsg.includes('PERMISSION_DENIED');
          setAuthErrorCode(isPermissionDenied ? 'firestore/permission-denied' : 'firestore/sync-error');
          setAuthError(
            isPermissionDenied
              ? 'Signed in to Google, but Firestore denied access to your profile (permission-denied). Publish the hardened firestore.rules to pixora-studio-5b8dd and retry.'
              : 'Signed in to Google, but your Firestore account profile could not be loaded. Please check your connection and retry.'
          );
        } finally {
          authEventReceived = true;
          maybeMarkReady();
        }
      });
    };

    void bootstrapAuth();

    return () => {
      isMounted = false;
      if (unsubAuth) unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, [loadAccountCollections]);

  // UI visibility flag derived strictly from signed Firebase Auth custom claims.
  // Authoritative admin enforcement is always performed server-side and in firestore.rules.
  const isAdmin = useMemo(() => {
    return Boolean(firebaseUser && firebaseUser.emailVerified && hasAdminClaim);
  }, [firebaseUser, hasAdminClaim]);

  const quotaSummary = useMemo<QuotaSummary>(() => {
    if (!userProfile) {
      return buildQuotaSummary({
        plan: 'free',
        aiMonthlyUsed: 0,
        aiMonthlyPeriod: getCurrentPeriodKey(),
        aiTotalUsed: 0,
        aiTotalTokens: 0,
        exportsCount: 0,
        gatewayConfigured,
      });
    }
    return buildQuotaSummary({
      plan: userProfile.plan,
      aiMonthlyUsed: userProfile.aiMonthlyUsed,
      aiMonthlyPeriod: userProfile.aiMonthlyPeriod,
      aiTotalUsed: userProfile.aiTotalUsed,
      aiTotalTokens: userProfile.aiTotalTokens,
      exportsCount: userProfile.exportsCount,
      gatewayConfigured,
    });
  }, [userProfile, gatewayConfigured]);

  const signInWithGoogleRedirect = useCallback(async (): Promise<boolean> => {
    if (!auth) {
      setAuthErrorCode('auth/unconfigured');
      setAuthError(
        `Firebase Web App environment variables are missing (${firebaseConfigStatus.missingKeys.join(', ')}). Configure them in AI Studio Secrets for pixora-studio-5b8dd and reload.`
      );
      return false;
    }

    if (isEmbeddedIframe()) {
      setAuthErrorCode('auth/iframe-redirect-blocked');
      setAuthError(
        'Google blocks redirect login inside embedded preview iframes. Please allow popups or open PIXORA STUDIO in a standalone browser tab to sign in.'
      );
      return false;
    }

    if (signInInFlightRef.current) {
      return signInInFlightRef.current;
    }

    const activeAuth = auth;
    const task = (async (): Promise<boolean> => {
      setSigningIn(true);
      setAuthError(null);
      setAuthErrorCode(null);
      try {
        await ensureAuthPersistenceReady();
        setPendingRedirectFlag(true);
        await signInWithRedirect(activeAuth, googleProvider);
        return true;
      } catch (err) {
        setPendingRedirectFlag(false);
        const formatted = formatGoogleAuthError(err);
        setAuthErrorCode(formatted.code);
        setAuthError(formatted.message);
        return false;
      } finally {
        signInInFlightRef.current = null;
        setSigningIn(false);
      }
    })();

    signInInFlightRef.current = task;
    return task;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!auth) {
      setAuthErrorCode('auth/unconfigured');
      setAuthError(
        `Firebase Web App environment variables are missing (${firebaseConfigStatus.missingKeys.join(', ')}). Configure them in AI Studio Secrets for pixora-studio-5b8dd and reload.`
      );
      return false;
    }

    // Prevent duplicate concurrent login requests (which trigger auth/cancelled-popup-request)
    if (signInInFlightRef.current) {
      return signInInFlightRef.current;
    }

    const activeAuth = auth;
    const task = (async (): Promise<boolean> => {
      setSigningIn(true);
      setAuthError(null);
      setAuthErrorCode(null);
      try {
        // Call signInWithPopup synchronously on the click gesture (no preceding await)
        // so Mobile Chrome / Safari preserve transient user activation and allow the popup.
        const credential = await signInWithPopup(activeAuth, googleProvider);
        if (credential.user) {
          setFirebaseUser(credential.user);
        }
        return true;
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        const shouldFallbackToRedirect =
          (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment' ||
            code === 'auth/web-storage-unsupported') &&
          !isEmbeddedIframe();

        if (shouldFallbackToRedirect) {
          try {
            setPendingRedirectFlag(true);
            await signInWithRedirect(activeAuth, googleProvider);
            return true;
          } catch (redirectErr) {
            setPendingRedirectFlag(false);
            const formattedRedirect = formatGoogleAuthError(redirectErr);
            setAuthErrorCode(formattedRedirect.code);
            setAuthError(formattedRedirect.message);
            return false;
          }
        }

        const formatted = formatGoogleAuthError(err);
        setAuthErrorCode(formatted.code);
        setAuthError(formatted.message);
        return false;
      } finally {
        signInInFlightRef.current = null;
        setSigningIn(false);
      }
    })();

    signInInFlightRef.current = task;
    return task;
  }, []);

  const signOutUser = useCallback(async () => {
    signInInFlightRef.current = null;
    setPendingRedirectFlag(false);
    setAuthError(null);
    setAuthErrorCode(null);
    if (auth) {
      await signOut(auth);
    }
    setHasAdminClaim(false);
    setBetaAccess(DEFAULT_BETA_ACCESS);
    setFirebaseUser(null);
    setUserProfile(null);
    setRecentUsageLogs([]);
    setReferrals([]);
    setBillingHistory([]);
    setUserFeedback([]);
    setShowOnboardingModal(false);
  }, []);

  const refreshBetaAccess = useCallback(async (): Promise<BetaAccessStatus> => {
    const activeUser = auth?.currentUser ?? firebaseUser;
    if (!activeUser) {
      setHasAdminClaim(false);
      setBetaAccess(DEFAULT_BETA_ACCESS);
      return DEFAULT_BETA_ACCESS;
    }
    try {
      const tokenResult = await activeUser.getIdTokenResult(true);
      setHasAdminClaim(
        Boolean(
          activeUser.emailVerified &&
            (tokenResult.claims.admin === true || tokenResult.claims.role === 'admin')
        )
      );
    } catch {
      // Proceed to server check even if claims refresh fails
    }
    const status = await fetchBetaAccessStatus({ user: activeUser, forceRefresh: true });
    setBetaAccess(status);
    if (status.allowed) {
      void loadAccountCollections(activeUser.uid, true);
    }
    return status;
  }, [firebaseUser, loadAccountCollections]);

  const refreshAccountData = useCallback(async () => {
    if (!firebaseUser) return;
    await loadAccountCollections(firebaseUser.uid, betaAccess.allowed);
  }, [firebaseUser, betaAccess.allowed, loadAccountCollections]);

  const updateProfilePreferences = useCallback(
    async (patch: {
      displayName?: string;
      currency?: CurrencyCode;
      language?: WorkspaceLanguage;
      timezone?: string;
    }) => {
      if (!firebaseUser) return;
      await updateUserProfileFields(firebaseUser.uid, patch);
    },
    [firebaseUser]
  );

  const completeOnboarding = useCallback(async () => {
    setShowOnboardingModal(false);
    if (!firebaseUser) return;
    try {
      await updateUserProfileFields(firebaseUser.uid, { onboardingCompleted: true });
    } catch {
      // Non-fatal
    }
  }, [firebaseUser]);

  const recordActivityEvent = useCallback(
    async (params: {
      eventType: UsageEventType;
      feature: string;
      status: 'success' | 'quota_blocked' | 'error';
      errorCode?: string;
      isExport?: boolean;
    }) => {
      if (!firebaseUser) return;
      const nextExports = params.isExport ? (userProfile?.exportsCount ?? 0) + 1 : undefined;
      await logUserActivityEvent({
        uid: firebaseUser.uid,
        eventType: params.eventType,
        feature: params.feature,
        status: params.status,
        errorCode: params.errorCode,
        incrementExportsCounter: nextExports,
      });
      void fetchUserUsageLogs(firebaseUser.uid, 20).then(setRecentUsageLogs);
    },
    [firebaseUser, userProfile?.exportsCount]
  );

  const submitUserFeedback = useCallback(
    async (params: {
      category: FeedbackCategory;
      rating: number;
      title: string;
      message: string;
      pageContext: string;
    }): Promise<FeedbackRecord> => {
      if (!firebaseUser) {
        throw new Error('Sign in to submit feedback.');
      }
      const created = await createFeedbackSubmission({
        uid: firebaseUser.uid,
        ...params,
      });
      setUserFeedback((prev) => [created, ...prev]);
      return created;
    },
    [firebaseUser]
  );

  const deleteAccountAndAllData = useCallback(
    async (clearLocalWorkspace: () => void): Promise<{ ok: boolean; message: string }> => {
      const currentUser = auth?.currentUser ?? null;
      if (!currentUser) {
        return { ok: false, message: 'No signed-in account found.' };
      }

      const result = await requestAccountDeletion();
      if (!result.ok) {
        return {
          ok: false,
          message: result.message,
        };
      }

      clearLocalWorkspace();
      if (auth) {
        try {
          await signOut(auth);
        } catch {
          // Auth account was already removed server-side; clear local session state below
        }
      }
      setHasAdminClaim(false);
      setBetaAccess(DEFAULT_BETA_ACCESS);
      setFirebaseUser(null);
      setUserProfile(null);
      setRecentUsageLogs([]);
      setReferrals([]);
      setBillingHistory([]);
      setUserFeedback([]);
      setShowOnboardingModal(false);

      return {
        ok: true,
        message: result.message,
      };
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseConfigured: firebaseConfigStatus.configured,
      missingFirebaseKeys: firebaseConfigStatus.missingKeys,
      firebaseProjectId: firebaseConfigStatus.projectId,
      firestoreDatabaseId: firebaseConfigStatus.databaseId,
      authReady,
      firebaseUser,
      userProfile,
      isSignedIn: Boolean(firebaseUser),
      isAdmin,
      betaAccess,
      refreshBetaAccess,
      signingIn,
      authError,
      authErrorCode,
      isEmbeddedPreview: embeddedPreview,
      clearAuthError: () => {
        setAuthError(null);
        setAuthErrorCode(null);
      },
      quotaSummary,
      recentUsageLogs,
      referrals,
      billingHistory,
      userFeedback,
      pendingReferralCode,
      signInWithGoogle,
      signInWithGoogleRedirect,
      signOutUser,
      refreshAccountData,
      updateProfilePreferences,
      completeOnboarding,
      recordActivityEvent,
      submitUserFeedback,
      deleteAccountAndAllData,
      showOnboardingModal,
      dismissOnboardingModal: () => {
        void completeOnboarding();
      },
      openOnboardingModal: () => setShowOnboardingModal(true),
    }),
    [
      authReady,
      firebaseUser,
      userProfile,
      isAdmin,
      betaAccess,
      refreshBetaAccess,
      signingIn,
      authError,
      authErrorCode,
      embeddedPreview,
      quotaSummary,
      recentUsageLogs,
      referrals,
      billingHistory,
      userFeedback,
      pendingReferralCode,
      signInWithGoogle,
      signInWithGoogleRedirect,
      signOutUser,
      refreshAccountData,
      updateProfilePreferences,
      completeOnboarding,
      recordActivityEvent,
      submitUserFeedback,
      deleteAccountAndAllData,
      showOnboardingModal,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}

export function getDefaultGlobalPreferences(): { currency: CurrencyCode; timezone: string } {
  const timezone = detectBrowserTimezone();
  return {
    timezone,
    currency: detectDefaultCurrency(timezone),
  };
}
