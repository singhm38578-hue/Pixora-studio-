import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, getAuthHeaders, handleFirestoreError, OperationType } from './firebase';
import type { Firestore } from 'firebase/firestore';
import {
  detectBrowserTimezone,
  detectDefaultCurrency,
  generateReferralCode,
  getCurrentPeriodKey,
  isValidReferralCodeFormat,
  normalizePlanId,
} from './saas/plans';

function requireFirestoreDb(): Firestore {
  if (!db) {
    throw new Error('Firebase Firestore is not configured. Set VITE_FIREBASE_* environment variables.');
  }
  return db;
}
import type {
  BillingRecord,
  CurrencyCode,
  FeedbackCategory,
  FeedbackRecord,
  ReferralRecord,
  UsageEventRecord,
  UsageEventType,
  UserProfile,
} from '../types/saas';
import type {
  BrandProfile,
  LibraryFolder,
  Project,
  SocialPost,
  WorkspaceLanguage,
} from '../types/workspace';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function mapUserProfileDoc(data: Record<string, unknown>, uid: string): UserProfile {
  return {
    uid,
    email: String(data.email || ''),
    displayName: String(data.displayName || 'Creator'),
    photoURL: typeof data.photoURL === 'string' && data.photoURL ? data.photoURL : undefined,
    role: data.role === 'admin' ? 'admin' : 'user',
    plan: normalizePlanId(data.plan),
    billingCycle:
      data.billingCycle === 'monthly' || data.billingCycle === 'yearly'
        ? data.billingCycle
        : 'none',
    subscriptionStatus:
      typeof data.subscriptionStatus === 'string'
        ? (data.subscriptionStatus as UserProfile['subscriptionStatus'])
        : 'active_free',
    subscriptionRenewsAt:
      typeof data.subscriptionRenewsAt === 'string' ? data.subscriptionRenewsAt : undefined,
    referralCode: String(data.referralCode || generateReferralCode(uid)),
    referredByUid: typeof data.referredByUid === 'string' ? data.referredByUid : undefined,
    currency:
      data.currency === 'INR' ||
      data.currency === 'USD' ||
      data.currency === 'EUR' ||
      data.currency === 'GBP'
        ? data.currency
        : 'INR',
    language:
      data.language === 'en-US' ||
      data.language === 'en-GB' ||
      data.language === 'hi-IN' ||
      data.language === 'es-ES' ||
      data.language === 'fr-FR'
        ? data.language
        : 'en-US',
    timezone: String(data.timezone || 'UTC'),
    onboardingCompleted: Boolean(data.onboardingCompleted),
    aiMonthlyUsed: Number(data.aiMonthlyUsed || 0),
    aiMonthlyPeriod: String(data.aiMonthlyPeriod || getCurrentPeriodKey()),
    aiTotalUsed: Number(data.aiTotalUsed || 0),
    aiTotalTokens: Number(data.aiTotalTokens || 0),
    exportsCount: Number(data.exportsCount || 0),
    lastActiveAt: timestampToIso(data.lastActiveAt),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function ensureUserProfile(
  user: User,
  pendingReferralCode?: string | null
): Promise<{ profile: UserProfile; isNewUser: boolean }> {
  const firestore = requireFirestoreDb();
  const userPath = `users/${user.uid}`;
  const userRef = doc(firestore, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const mapped = mapUserProfileDoc(snap.data() as Record<string, unknown>, user.uid);
    // Touch lastActiveAt on sign-in / session resume (best-effort)
    try {
      await updateDoc(userRef, {
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if offline or throttled
    }
    return { profile: mapped, isNewUser: false };
  }

  const timezone = detectBrowserTimezone();
  const currency = detectDefaultCurrency(timezone);
  const referralCode = generateReferralCode(user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Creator')
    .trim()
    .slice(0, 100);

  let validReferrerUid: string | undefined;
  let validRefCode: string | undefined;

  if (pendingReferralCode) {
    const normalized = pendingReferralCode.trim().toUpperCase();
    if (isValidReferralCodeFormat(normalized) && normalized !== referralCode) {
      try {
        const refCodeSnap = await getDoc(doc(firestore, 'referralCodes', normalized));
        if (refCodeSnap.exists()) {
          const refData = refCodeSnap.data();
          if (refData.active === true && typeof refData.ownerUid === 'string' && refData.ownerUid !== user.uid) {
            validReferrerUid = refData.ownerUid;
            validRefCode = normalized;
          }
        }
      } catch {
        // Ignore invalid/inaccessible referral code
      }
    }
  }

  const payload: Record<string, unknown> = {
    uid: user.uid,
    email: user.email || '',
    displayName,
    role: 'user',
    plan: 'free',
    billingCycle: 'none',
    subscriptionStatus: 'active_free',
    referralCode,
    currency,
    language: 'en-US',
    timezone,
    onboardingCompleted: false,
    aiMonthlyUsed: 0,
    aiMonthlyPeriod: getCurrentPeriodKey(),
    aiTotalUsed: 0,
    aiTotalTokens: 0,
    exportsCount: 0,
    lastActiveAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (user.photoURL && user.photoURL.length <= 500) {
    payload.photoURL = user.photoURL;
  }
  if (validReferrerUid) {
    payload.referredByUid = validReferrerUid;
  }

  try {
    await setDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  // Register user's own PII-free referral code lookup doc (best-effort)
  try {
    const codeRef = doc(firestore, 'referralCodes', referralCode);
    const existingCode = await getDoc(codeRef);
    if (!existingCode.exists()) {
      await setDoc(codeRef, {
        code: referralCode,
        ownerUid: user.uid,
        active: true,
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal if collision or transient error
  }

  // Record verified referral registration if a valid external referral code was used
  if (validReferrerUid && validRefCode) {
    try {
      await setDoc(doc(firestore, 'referrals', user.uid), {
        referredUid: user.uid,
        referrerUid: validReferrerUid,
        referralCode: validRefCode,
        status: 'registered',
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if already recorded
    }
  }

  const createdSnap = await getDoc(userRef);
  const createdProfile = createdSnap.exists()
    ? mapUserProfileDoc(createdSnap.data() as Record<string, unknown>, user.uid)
    : mapUserProfileDoc(payload, user.uid);

  return { profile: createdProfile, isNewUser: true };
}

export async function updateUserProfileFields(
  uid: string,
  patch: Partial<{
    displayName: string;
    currency: CurrencyCode;
    language: WorkspaceLanguage;
    timezone: string;
    onboardingCompleted: boolean;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  };
  if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
    clean.displayName = patch.displayName.trim().slice(0, 100);
  }
  if (patch.currency) clean.currency = patch.currency;
  if (patch.language) clean.language = patch.language;
  if (patch.timezone) clean.timezone = patch.timezone.slice(0, 64);
  if (typeof patch.onboardingCompleted === 'boolean') {
    clean.onboardingCompleted = patch.onboardingCompleted;
  }

  try {
    await updateDoc(doc(requireFirestoreDb(), 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserProjects(uid: string): Promise<Project[]> {
  if (!db) return [];
  const path = `users/${uid}/projects`;
  try {
    const q = query(collection(db, 'users', uid, 'projects'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          title: String(data.title || 'Untitled Design'),
          formatId: (data.formatId || 'custom') as Project['formatId'],
          formatLabel: String(data.formatLabel || 'Custom'),
          width: Number(data.width || 1080),
          height: Number(data.height || 1080),
          aspectRatio: String(data.aspectRatio || '1:1'),
          backdropColor: String(data.backdropColor || '#FFFFFF'),
          favorite: Boolean(data.favorite),
          hasCanvasData: Boolean(data.hasCanvasData),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    console.warn(`Could not hydrate cloud projects from ${path}:`, error);
    return [];
  }
}

export async function syncUserProjectMetadata(uid: string, project: Project): Promise<void> {
  if (!db) return;
  const safeId = project.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const ref = doc(db, 'users', uid, 'projects', safeId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title: project.title.slice(0, 140),
        formatId: project.formatId.slice(0, 40),
        formatLabel: project.formatLabel.slice(0, 60),
        width: Math.max(50, Math.min(12000, Math.round(project.width))),
        height: Math.max(50, Math.min(12000, Math.round(project.height))),
        aspectRatio: project.aspectRatio.slice(0, 20),
        backdropColor: project.backdropColor.slice(0, 24),
        favorite: Boolean(project.favorite),
        hasCanvasData: Boolean(project.hasCanvasData),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        title: project.title.slice(0, 140),
        formatId: project.formatId.slice(0, 40),
        formatLabel: project.formatLabel.slice(0, 60),
        width: Math.max(50, Math.min(12000, Math.round(project.width))),
        height: Math.max(50, Math.min(12000, Math.round(project.height))),
        aspectRatio: project.aspectRatio.slice(0, 20),
        backdropColor: project.backdropColor.slice(0, 24),
        favorite: Boolean(project.favorite),
        hasCanvasData: Boolean(project.hasCanvasData),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking background sync so offline/local editing remains uninterrupted
  }
}

export async function deleteUserProjectMetadata(uid: string, projectId: string): Promise<void> {
  if (!db) return;
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', safeId));
  } catch {
    // Ignore if never synced
  }
}

export async function logUserActivityEvent(params: {
  uid: string;
  eventType: UsageEventType;
  feature: string;
  status: 'success' | 'quota_blocked' | 'error';
  errorCode?: string;
  incrementExportsCounter?: number;
}): Promise<void> {
  // Usage logs and export counters are written exclusively by the trusted backend
  // (client-side writes to /usageLogs and user counters are denied by firestore.rules).
  if (
    params.eventType !== 'export_png' &&
    params.eventType !== 'export_jpg' &&
    params.eventType !== 'project_create' &&
    params.eventType !== 'share_export'
  ) {
    return;
  }

  try {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) return;
    await fetch('/api/account/activity', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify({
        eventType: params.eventType,
        feature: params.feature.slice(0, 60),
        status: params.status === 'error' ? 'error' : 'success',
        errorCode: params.errorCode?.slice(0, 60),
      }),
    });
  } catch {
    // Non-blocking activity logging
  }
}

export async function fetchUserUsageLogs(uid: string, maxItems = 20): Promise<UsageEventRecord[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'usageLogs'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid || uid),
        eventType: data.eventType as UsageEventType,
        feature: String(data.feature || ''),
        model: typeof data.model === 'string' ? data.model : undefined,
        estimatedTokens: Number(data.estimatedTokens || 0),
        estimatedCostUsd: Number(data.estimatedCostUsd || 0),
        status: (data.status || 'success') as UsageEventRecord['status'],
        errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch {
    // Fallback without orderBy if composite index is still building
    try {
      const qFallback = query(collection(db, 'usageLogs'), where('uid', '==', uid), limit(maxItems));
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: String(data.uid || uid),
            eventType: data.eventType as UsageEventType,
            feature: String(data.feature || ''),
            model: typeof data.model === 'string' ? data.model : undefined,
            estimatedTokens: Number(data.estimatedTokens || 0),
            estimatedCostUsd: Number(data.estimatedCostUsd || 0),
            status: (data.status || 'success') as UsageEventRecord['status'],
            errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
            createdAt: timestampToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch {
      return [];
    }
  }
}

export async function fetchUserReferrals(uid: string): Promise<ReferralRecord[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'referrals'), where('referrerUid', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        referredUid: String(data.referredUid || d.id),
        referrerUid: String(data.referrerUid || uid),
        referralCode: String(data.referralCode || ''),
        status: 'registered',
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function fetchUserBillingHistory(uid: string): Promise<BillingRecord[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'users', uid, 'billingHistory'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: String(data.uid || uid),
          plan: normalizePlanId(data.plan),
          billingCycle: (data.billingCycle === 'yearly' ? 'yearly' : 'monthly') as BillingRecord['billingCycle'],
          amountMinor: Number(data.amountMinor || 0),
          currency: (data.currency || 'INR') as CurrencyCode,
          status: (data.status || 'paid') as BillingRecord['status'],
          provider: String(data.provider || ''),
          createdAt: timestampToIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function createFeedbackSubmission(params: {
  uid: string;
  category: FeedbackCategory;
  rating: number;
  title: string;
  message: string;
  pageContext: string;
}): Promise<FeedbackRecord> {
  const feedbackId = makeSafeDocId('fb');
  const path = `feedback/${feedbackId}`;
  const clampedRating = Math.max(0, Math.min(5, Math.round(params.rating)));

  const payload = {
    uid: params.uid,
    category: params.category,
    rating: clampedRating,
    title: params.title.trim().slice(0, 140),
    message: params.message.trim().slice(0, 2000),
    pageContext: params.pageContext.trim().slice(0, 60) || 'account',
    status: 'open' as const,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(requireFirestoreDb(), 'feedback', feedbackId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: feedbackId,
    uid: params.uid,
    category: params.category,
    rating: clampedRating,
    title: payload.title,
    message: payload.message,
    pageContext: payload.pageContext,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
}

export async function fetchUserFeedback(uid: string): Promise<FeedbackRecord[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'feedback'), where('uid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: String(data.uid || uid),
          category: data.category as FeedbackCategory,
          rating: Number(data.rating || 0),
          title: String(data.title || ''),
          message: String(data.message || ''),
          pageContext: String(data.pageContext || ''),
          status: (data.status || 'open') as FeedbackRecord['status'],
          createdAt: timestampToIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function updateFeedbackStatusAsAdmin(
  feedbackId: string,
  status: FeedbackRecord['status']
): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await updateDoc(doc(requireFirestoreDb(), 'feedback', feedbackId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// =========================================================================
// BRAND PROFILES (Per-user isolated subcollection: /users/{uid}/brandProfiles)
// =========================================================================

export async function fetchUserBrandProfiles(uid: string): Promise<BrandProfile[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'users', uid, 'brandProfiles'), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          brandName: String(data.brandName || data.name || ''),
          businessDescription: String(data.businessDescription || ''),
          tagline: String(data.tagline || ''),
          logoDataUrl: typeof data.logoDataUrl === 'string' && data.logoDataUrl ? data.logoDataUrl : null,
          logoName: typeof data.logoName === 'string' && data.logoName ? data.logoName : null,
          primaryColor: String(data.primaryColor || '#6D28D9'),
          secondaryColor: String(data.secondaryColor || '#18181B'),
          accentColor: String(data.accentColor || '#F59E0B'),
          headingFont: (data.headingFont || 'Plus Jakarta Sans') as BrandProfile['headingFont'],
          bodyFont: (data.bodyFont || 'DM Sans') as BrandProfile['bodyFont'],
          createdAt: timestampToIso(data.createdAt),
          updatedAt: data.updatedAt ? timestampToIso(data.updatedAt) : null,
        };
      })
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  } catch {
    return [];
  }
}

export async function syncUserBrandProfile(uid: string, profile: BrandProfile): Promise<void> {
  if (!db) return;
  const safeId = profile.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const ref = doc(db, 'users', uid, 'brandProfiles', safeId);
  // Keep inline logo data URL under Firestore doc budget (~400 KB)
  const safeLogoUrl =
    profile.logoDataUrl && profile.logoDataUrl.length <= 400_000 ? profile.logoDataUrl : null;
  const safeBrandName = profile.brandName.trim().slice(0, 100);
  try {
    await setDoc(
      ref,
      {
        id: safeId,
        ownerId: uid,
        name: safeBrandName || 'Untitled Brand',
        brandName: safeBrandName,
        businessDescription: (profile.businessDescription || '').slice(0, 600),
        tagline: (profile.tagline || '').slice(0, 160),
        logoDataUrl: safeLogoUrl,
        logoName: profile.logoName ? profile.logoName.slice(0, 120) : null,
        primaryColor: profile.primaryColor.slice(0, 24),
        secondaryColor: profile.secondaryColor.slice(0, 24),
        accentColor: (profile.accentColor || '#F59E0B').slice(0, 24),
        headingFont: profile.headingFont,
        bodyFont: profile.bodyFont,
        createdAt: profile.createdAt || new Date().toISOString(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking sync; local workspace remains authoritative until Firestore rules are published
  }
}

export async function deleteUserBrandProfile(uid: string, profileId: string): Promise<void> {
  if (!db) return;
  const safeId = profileId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await deleteDoc(doc(db, 'users', uid, 'brandProfiles', safeId));
  } catch {
    // Ignore if never synced
  }
}

// =========================================================================
// SOCIAL MEDIA PLANNER (/users/{uid}/socialPosts)
// =========================================================================

export async function fetchUserSocialPosts(uid: string): Promise<SocialPost[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'users', uid, 'socialPosts'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          title: String(data.title || 'Untitled Post'),
          platform: (data.platform || 'instagram-post') as SocialPost['platform'],
          caption: String(data.caption || ''),
          hashtags: String(data.hashtags || ''),
          scheduledDate: String(data.scheduledDate || new Date().toISOString().slice(0, 10)),
          scheduledTime: String(data.scheduledTime || '10:00'),
          status: (data.status || 'draft') as SocialPost['status'],
          linkedProjectId: typeof data.linkedProjectId === 'string' ? data.linkedProjectId : null,
          brandProfileId: typeof data.brandProfileId === 'string' ? data.brandProfileId : null,
          notes: typeof data.notes === 'string' ? data.notes : '',
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      })
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  } catch {
    return [];
  }
}

export async function syncUserSocialPost(uid: string, post: SocialPost): Promise<void> {
  if (!db) return;
  const safeId = post.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const ref = doc(db, 'users', uid, 'socialPosts', safeId);
  try {
    await setDoc(
      ref,
      {
        id: safeId,
        ownerId: uid,
        title: post.title.slice(0, 140),
        platform: post.platform,
        caption: post.caption.slice(0, 2200),
        hashtags: post.hashtags.slice(0, 500),
        scheduledDate: post.scheduledDate.slice(0, 16),
        scheduledTime: post.scheduledTime.slice(0, 10),
        status: post.status,
        linkedProjectId: post.linkedProjectId ? post.linkedProjectId.slice(0, 128) : null,
        brandProfileId: post.brandProfileId ? post.brandProfileId.slice(0, 128) : null,
        notes: (post.notes || '').slice(0, 600),
        createdAt: post.createdAt || new Date().toISOString(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking sync
  }
}

export async function deleteUserSocialPost(uid: string, postId: string): Promise<void> {
  if (!db) return;
  const safeId = postId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await deleteDoc(doc(db, 'users', uid, 'socialPosts', safeId));
  } catch {
    // Ignore
  }
}

// =========================================================================
// CREATIVE CLOUD LIBRARY FOLDERS (/users/{uid}/libraryFolders)
// =========================================================================

export async function fetchUserLibraryFolders(uid: string): Promise<LibraryFolder[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, 'users', uid, 'libraryFolders'), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          name: String(data.name || 'Untitled Folder'),
          createdAt: timestampToIso(data.createdAt),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function syncUserLibraryFolder(uid: string, folder: LibraryFolder): Promise<void> {
  if (!db) return;
  const safeId = folder.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await setDoc(
      doc(db, 'users', uid, 'libraryFolders', safeId),
      {
        id: safeId,
        ownerId: uid,
        name: folder.name.slice(0, 80),
        createdAt: folder.createdAt || new Date().toISOString(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking sync
  }
}

export async function deleteUserLibraryFolder(uid: string, folderId: string): Promise<void> {
  if (!db) return;
  const safeId = folderId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await deleteDoc(doc(db, 'users', uid, 'libraryFolders', safeId));
  } catch {
    // Ignore
  }
}

