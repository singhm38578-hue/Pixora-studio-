import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { requestAccountDeletion } from '../lib/aiClient';
import {
  auth,
  db,
  firebaseConfigStatus,
  getAuthHeaders,
  googleProvider,
  handleFirestoreError,
  OperationType,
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
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;

  quotaSummary: QuotaSummary;
  recentUsageLogs: UsageEventRecord[];
  referrals: ReferralRecord[];
  billingHistory: BillingRecord[];
  userFeedback: FeedbackRecord[];
  pendingReferralCode: string | null;

  signInWithGoogle: () => Promise<boolean>;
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

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [hasAdminClaim, setHasAdminClaim] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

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

  const loadAccountCollections = useCallback(async (uid: string) => {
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

    const unsubAuth = onAuthStateChanged(activeAuth, async (user) => {
      if (!isMounted) return;
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      setFirebaseUser(user);

      if (!user) {
        setHasAdminClaim(false);
        setUserProfile(null);
        setRecentUsageLogs([]);
        setReferrals([]);
        setBillingHistory([]);
        setUserFeedback([]);
        setShowOnboardingModal(false);
        setAuthReady(true);
        return;
      }

      try {
        const tokenResult = await user.getIdTokenResult();
        if (isMounted) {
          setHasAdminClaim(
            Boolean(
              user.emailVerified &&
                (tokenResult.claims.admin === true || tokenResult.claims.role === 'admin')
            )
          );
        }
      } catch {
        if (isMounted) setHasAdminClaim(false);
      }

      try {
        const pendingRef = pendingReferralRef.current;
        const { profile, isNewUser } = await ensureUserProfile(user, pendingRef);
        if (!isMounted) return;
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

        if (isNewUser || !profile.onboardingCompleted) {
          setShowOnboardingModal(true);
        }

        unsubProfile = onSnapshot(
          doc(activeDb, 'users', user.uid),
          (snap) => {
            if (snap.exists()) {
              setUserProfile(mapUserProfileDoc(snap.data() as Record<string, unknown>, user.uid));
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
          }
        );

        await loadAccountCollections(user.uid);
      } catch (err) {
        if (!isMounted) return;
        setAuthError(
          err instanceof Error
            ? 'Could not load your Firestore account profile. Verify your Firestore Security Rules for pixora-studio-5b8dd and retry.'
            : 'Account sync failed.'
        );
      } finally {
        if (isMounted) {
          setAuthReady(true);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubAuth();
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

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!auth) {
      setAuthError(
        `Firebase Web App environment variables are missing (${firebaseConfigStatus.missingKeys.join(', ')}). Configure them in AI Studio Secrets for pixora-studio-5b8dd and reload.`
      );
      return false;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in popup was closed before completing login.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the sign-in popup. Please allow popups for PIXORA STUDIO and retry.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domain "${host}" is not yet authorized in Firebase Authentication. Add it under Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Google Sign-In is not enabled in Firebase Authentication. Enable Google under Firebase Console -> Authentication -> Sign-in method.'
        );
      } else if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
        setAuthError(
          'Firebase Web App configuration appears invalid. Verify your VITE_FIREBASE_* values match Firebase Console for pixora-studio-5b8dd.'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error while contacting Google Sign-In. Check your internet connection and retry.');
      } else {
        setAuthError(
          code
            ? `Google Sign-In failed (${code}). Please check your Firebase Authentication settings and try again.`
            : 'Could not complete Google Sign-In. Please check your connection and try again.'
        );
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (auth) {
      await signOut(auth);
    }
    setUserProfile(null);
    setRecentUsageLogs([]);
    setReferrals([]);
    setBillingHistory([]);
    setUserFeedback([]);
    setShowOnboardingModal(false);
  }, []);

  const refreshAccountData = useCallback(async () => {
    if (!firebaseUser) return;
    await loadAccountCollections(firebaseUser.uid);
  }, [firebaseUser, loadAccountCollections]);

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
      signingIn,
      authError,
      clearAuthError: () => setAuthError(null),
      quotaSummary,
      recentUsageLogs,
      referrals,
      billingHistory,
      userFeedback,
      pendingReferralCode,
      signInWithGoogle,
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
      signingIn,
      authError,
      quotaSummary,
      recentUsageLogs,
      referrals,
      billingHistory,
      userFeedback,
      pendingReferralCode,
      signInWithGoogle,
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
