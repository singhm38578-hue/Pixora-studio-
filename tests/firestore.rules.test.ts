import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

const PROJECT_ID = 'pixora-studio-5b8dd';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

function buildValidUserProfile(uid: string, email: string, referralCode: string) {
  return {
    uid,
    email,
    displayName: 'Test Creator',
    photoURL: '',
    role: 'user',
    plan: 'free',
    billingCycle: 'none',
    subscriptionStatus: 'active_free',
    referralCode,
    currency: 'INR',
    language: 'en-US',
    timezone: 'Asia/Kolkata',
    onboardingCompleted: false,
    aiMonthlyUsed: 0,
    aiMonthlyPeriod: '2026-12',
    aiTotalUsed: 0,
    aiTotalTokens: 0,
    exportsCount: 0,
    lastActiveAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildSeededUserProfile(uid: string, email: string, referralCode: string) {
  const now = Timestamp.now();
  return {
    uid,
    email,
    displayName: 'Seeded Creator',
    photoURL: '',
    role: 'user',
    plan: 'free',
    billingCycle: 'none',
    subscriptionStatus: 'active_free',
    referralCode,
    currency: 'INR',
    language: 'en-US',
    timezone: 'Asia/Kolkata',
    onboardingCompleted: true,
    aiMonthlyUsed: 7,
    aiMonthlyPeriod: '2026-12',
    aiTotalUsed: 14,
    aiTotalTokens: 6400,
    exportsCount: 3,
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function buildValidProject(uid: string, projectId: string) {
  return {
    id: projectId,
    ownerId: uid,
    title: 'Diwali Sale Poster',
    formatId: 'instagram-post',
    formatLabel: 'Instagram Post',
    width: 1080,
    height: 1080,
    aspectRatio: '1:1',
    backdropColor: '#FFFFFF',
    favorite: false,
    hasCanvasData: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

async function runSuite() {
  const rulesPath = resolve(process.cwd(), 'firestore.rules');
  const rules = readFileSync(rulesPath, 'utf8');

  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, portRaw] = emulatorHost.split(':');
  const port = Number(portRaw || 8080);

  let testEnv: RulesTestEnvironment | null = null;
  const results: TestResult[] = [];

  async function runTest(name: string, fn: () => Promise<void>) {
    if (!testEnv) throw new Error('Test environment not initialized');
    await testEnv.clearFirestore();
    try {
      await fn();
      results.push({ name, passed: true });
      console.log(`PASS  ${name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ name, passed: false, error: msg });
      console.error(`FAIL  ${name}\n      ${msg}`);
    }
  }

  try {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host,
        port,
      },
    });

    // 1. Signed-out access denied
    await runTest('1. Signed-out users are denied read/write across all collections', async () => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'users', 'userA'), buildSeededUserProfile('userA', 'a@example.com', 'PIXORA01'));
        await setDoc(doc(db, 'referralCodes', 'PIXORA01'), {
          code: 'PIXORA01',
          ownerUid: 'userA',
          active: true,
          createdAt: Timestamp.now(),
        });
      });

      const anonDb = testEnv!.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(anonDb, 'users', 'userA')));
      await assertFails(setDoc(doc(anonDb, 'users', 'anon'), buildValidUserProfile('anon', 'anon@example.com', 'ANON0001')));
      await assertFails(getDoc(doc(anonDb, 'referralCodes', 'PIXORA01')));
      await assertFails(getDocs(collection(anonDb, 'usageLogs')));
      await assertFails(getDocs(collection(anonDb, 'feedback')));
      await assertFails(getDoc(doc(anonDb, 'admins', 'admin1')));
    });

    // 2. Unverified account access denied
    await runTest('2. Unverified accounts (email_verified: false) are denied all access', async () => {
      const unverifiedDb = testEnv!
        .authenticatedContext('unverifiedUser', {
          email: 'unverified@example.com',
          email_verified: false,
        })
        .firestore();

      await assertFails(
        setDoc(
          doc(unverifiedDb, 'users', 'unverifiedUser'),
          buildValidUserProfile('unverifiedUser', 'unverified@example.com', 'UNVER001')
        )
      );
      await assertFails(getDoc(doc(unverifiedDb, 'users', 'unverifiedUser')));
      await assertFails(
        setDoc(doc(unverifiedDb, 'feedback', 'fb1'), {
          uid: 'unverifiedUser',
          category: 'bug',
          rating: 4,
          title: 'Test',
          message: 'Message',
          pageContext: 'editor',
          status: 'open',
          createdAt: serverTimestamp(),
        })
      );
    });

    // 3. Own profile access (Free creation + safe preference updates)
    await runTest('3. Verified user can create own Free profile, read it, and update safe preference fields', async () => {
      const userADb = testEnv!
        .authenticatedContext('userA', {
          email: 'alice@example.com',
          email_verified: true,
        })
        .firestore();

      await assertSucceeds(
        setDoc(doc(userADb, 'users', 'userA'), buildValidUserProfile('userA', 'alice@example.com', 'ALICE001'))
      );
      await assertSucceeds(getDoc(doc(userADb, 'users', 'userA')));
      await assertSucceeds(
        updateDoc(doc(userADb, 'users', 'userA'), {
          displayName: 'Alice Designer',
          currency: 'USD',
          language: 'hi-IN',
          timezone: 'Asia/Kolkata',
          onboardingCompleted: true,
          updatedAt: serverTimestamp(),
        })
      );
    });

    // 4. Cross-user data access denied
    await runTest('4. Cross-user reads and writes are strictly denied across all collections', async () => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'users', 'userA'), buildSeededUserProfile('userA', 'alice@example.com', 'ALICE001'));
        await setDoc(doc(db, 'users', 'userB'), buildSeededUserProfile('userB', 'bob@example.com', 'BOB00001'));
        await setDoc(doc(db, 'users', 'userA', 'projects', 'p1'), {
          ...buildValidProject('userA', 'p1'),
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
        await setDoc(doc(db, 'users', 'userA', 'billingHistory', 'bill1'), {
          id: 'bill1',
          uid: 'userA',
          plan: 'premium',
          billingCycle: 'monthly',
          amountMinor: 19900,
          currency: 'INR',
          status: 'paid',
          provider: 'razorpay',
          createdAt: Timestamp.now(),
        });
        await setDoc(doc(db, 'usageLogs', 'log1'), {
          uid: 'userA',
          eventType: 'ai_generate',
          feature: 'AI Design Generator',
          status: 'success',
          estimatedTokens: 1200,
          estimatedCostUsd: 0.0004,
          createdAt: Timestamp.now(),
        });
      });

      const userBDb = testEnv!
        .authenticatedContext('userB', {
          email: 'bob@example.com',
          email_verified: true,
        })
        .firestore();

      await assertFails(getDoc(doc(userBDb, 'users', 'userA')));
      await assertFails(getDocs(collection(userBDb, 'users')));
      await assertFails(
        updateDoc(doc(userBDb, 'users', 'userA'), {
          displayName: 'Tampered',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(getDoc(doc(userBDb, 'users', 'userA', 'projects', 'p1')));
      await assertFails(deleteDoc(doc(userBDb, 'users', 'userA', 'projects', 'p1')));
      await assertFails(getDoc(doc(userBDb, 'users', 'userA', 'billingHistory', 'bill1')));
      await assertFails(getDoc(doc(userBDb, 'usageLogs', 'log1')));
    });

    // 5. Project CRUD ownership
    await runTest('5. Owner can perform full project CRUD while other users are denied', async () => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', 'userA'), buildSeededUserProfile('userA', 'alice@example.com', 'ALICE001'));
      });

      const userADb = testEnv!
        .authenticatedContext('userA', { email: 'alice@example.com', email_verified: true })
        .firestore();
      const userBDb = testEnv!
        .authenticatedContext('userB', { email: 'bob@example.com', email_verified: true })
        .firestore();

      const projRefA = doc(userADb, 'users', 'userA', 'projects', 'proj_1');
      await assertSucceeds(setDoc(projRefA, buildValidProject('userA', 'proj_1')));
      await assertSucceeds(getDoc(projRefA));
      await assertSucceeds(
        updateDoc(projRefA, {
          title: 'Updated Poster',
          favorite: true,
          updatedAt: serverTimestamp(),
        })
      );

      // User B cannot create, read, update, or delete inside User A's projects
      const projRefAsB = doc(userBDb, 'users', 'userA', 'projects', 'proj_1');
      await assertFails(getDoc(projRefAsB));
      await assertFails(updateDoc(projRefAsB, { title: 'Hijacked', updatedAt: serverTimestamp() }));
      await assertFails(deleteDoc(projRefAsB));
      await assertFails(setDoc(doc(userBDb, 'users', 'userA', 'projects', 'proj_2'), buildValidProject('userA', 'proj_2')));

      // Owner can delete own project
      await assertSucceeds(deleteDoc(projRefA));
    });

    // 6. Admin custom claims enforcement
    await runTest('6. Admin authorization requires verified custom claims; legacy email and /admins writes are denied', async () => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'users', 'userA'), buildSeededUserProfile('userA', 'alice@example.com', 'ALICE001'));
        await setDoc(doc(db, 'admins', 'admin1'), {
          uid: 'admin1',
          email: 'admin@pixora.studio',
          grantedAt: Timestamp.now(),
        });
      });

      const legacyEmailDb = testEnv!
        .authenticatedContext('legacyUid', {
          email: 'singhm38578@gmail.com',
          email_verified: true,
        })
        .firestore();
      const unverifiedAdminDb = testEnv!
        .authenticatedContext('unverifiedAdmin', {
          email: 'admin@pixora.studio',
          email_verified: false,
          admin: true,
        })
        .firestore();
      const verifiedAdminDb = testEnv!
        .authenticatedContext('admin1', {
          email: 'admin@pixora.studio',
          email_verified: true,
          admin: true,
        })
        .firestore();

      // Legacy email without custom claim has ZERO admin privileges
      await assertFails(getDocs(collection(legacyEmailDb, 'users')));
      await assertFails(getDoc(doc(legacyEmailDb, 'admins', 'admin1')));
      await assertFails(
        setDoc(doc(legacyEmailDb, 'admins', 'legacyUid'), {
          uid: 'legacyUid',
          email: 'singhm38578@gmail.com',
          grantedAt: serverTimestamp(),
        })
      );

      // Unverified admin claim denied
      await assertFails(getDocs(collection(unverifiedAdminDb, 'users')));

      // Verified custom-claim admin can read users & /admins, but still cannot write /admins from client
      await assertSucceeds(getDocs(collection(verifiedAdminDb, 'users')));
      await assertSucceeds(getDoc(doc(verifiedAdminDb, 'admins', 'admin1')));
      await assertFails(
        setDoc(doc(verifiedAdminDb, 'admins', 'admin2'), {
          uid: 'admin2',
          email: 'second@pixora.studio',
          grantedAt: serverTimestamp(),
        })
      );
    });

    // 7. Plan and subscription tampering (Free, Premium, Pro, Monthly, Yearly, RenewsAt)
    await runTest('7. Users cannot set or tamper with role, plan (premium/pro), billingCycle, status, or renewal dates', async () => {
      const userADb = testEnv!
        .authenticatedContext('userA', { email: 'alice@example.com', email_verified: true })
        .firestore();

      // Cannot create profile with premium, pro, admin, paid cycle, or renewal date
      await assertFails(
        setDoc(doc(userADb, 'users', 'userA'), {
          ...buildValidUserProfile('userA', 'alice@example.com', 'ALICE001'),
          role: 'admin',
        })
      );
      await assertFails(
        setDoc(doc(userADb, 'users', 'userA'), {
          ...buildValidUserProfile('userA', 'alice@example.com', 'ALICE001'),
          plan: 'premium',
          billingCycle: 'monthly',
          subscriptionStatus: 'active_premium',
        })
      );
      await assertFails(
        setDoc(doc(userADb, 'users', 'userA'), {
          ...buildValidUserProfile('userA', 'alice@example.com', 'ALICE001'),
          plan: 'pro',
          billingCycle: 'yearly',
          subscriptionStatus: 'active_pro',
        })
      );
      await assertFails(
        setDoc(doc(userADb, 'users', 'userA'), {
          ...buildValidUserProfile('userA', 'alice@example.com', 'ALICE001'),
          subscriptionRenewsAt: '2099-01-01T00:00:00.000Z',
        })
      );

      // Seed valid Free profile
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', 'userA'), buildSeededUserProfile('userA', 'alice@example.com', 'ALICE001'));
      });

      // Cannot tamper via update
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { role: 'admin', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { plan: 'premium', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { plan: 'pro', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { billingCycle: 'monthly', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { billingCycle: 'yearly', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { subscriptionStatus: 'active_premium', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { subscriptionStatus: 'active_pro', updatedAt: serverTimestamp() }));
      await assertFails(
        updateDoc(doc(userADb, 'users', 'userA'), {
          subscriptionRenewsAt: '2099-01-01T00:00:00.000Z',
          updatedAt: serverTimestamp(),
        })
      );
    });

    // 8. Billing record manipulation denied
    await runTest('8. Client-side billingHistory create, update, and delete are denied for users and admins', async () => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'users', 'userA'), buildSeededUserProfile('userA', 'alice@example.com', 'ALICE001'));
        await setDoc(doc(db, 'users', 'userA', 'billingHistory', 'bill_existing'), {
          id: 'bill_existing',
          uid: 'userA',
          plan: 'pro',
          billingCycle: 'monthly',
          amountMinor: 49900,
          currency: 'INR',
          status: 'paid',
          provider: 'verified_gateway',
          createdAt: Timestamp.now(),
        });
      });

      const userADb = testEnv!
        .authenticatedContext('userA', { email: 'alice@example.com', email_verified: true })
        .firestore();
      const adminDb = testEnv!
        .authenticatedContext('admin1', { email: 'admin@pixora.studio', email_verified: true, admin: true })
        .firestore();

      await assertSucceeds(getDoc(doc(userADb, 'users', 'userA', 'billingHistory', 'bill_existing')));
      await assertSucceeds(getDoc(doc(adminDb, 'users', 'userA', 'billingHistory', 'bill_existing')));

      const fakeBill = {
        id: 'bill_fake',
        uid: 'userA',
        plan: 'premium',
        billingCycle: 'yearly',
        amountMinor: 0,
        currency: 'INR',
        status: 'paid',
        provider: 'client_spoof',
        createdAt: serverTimestamp(),
      };
      await assertFails(setDoc(doc(userADb, 'users', 'userA', 'billingHistory', 'bill_fake'), fakeBill));
      await assertFails(setDoc(doc(adminDb, 'users', 'userA', 'billingHistory', 'bill_fake'), fakeBill));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA', 'billingHistory', 'bill_existing'), { status: 'refunded' }));
      await assertFails(deleteDoc(doc(userADb, 'users', 'userA', 'billingHistory', 'bill_existing')));
      await assertFails(deleteDoc(doc(adminDb, 'users', 'userA', 'billingHistory', 'bill_existing')));
    });

    // 9. AI usage counter manipulation denied
    await runTest('9. Clients cannot manipulate AI/export usage counters or write/modify/delete usageLogs', async () => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'users', 'userA'), buildSeededUserProfile('userA', 'alice@example.com', 'ALICE001'));
        await setDoc(doc(db, 'usageLogs', 'log_existing'), {
          uid: 'userA',
          eventType: 'ai_generate',
          feature: 'AI Design Generator',
          status: 'success',
          estimatedTokens: 900,
          estimatedCostUsd: 0.0003,
          createdAt: Timestamp.now(),
        });
      });

      const userADb = testEnv!
        .authenticatedContext('userA', { email: 'alice@example.com', email_verified: true })
        .firestore();

      await assertSucceeds(
        getDocs(query(collection(userADb, 'usageLogs'), where('uid', '==', 'userA')))
      );

      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { aiMonthlyUsed: 0, updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { aiMonthlyPeriod: '2099-01', updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { aiTotalUsed: 0, updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { aiTotalTokens: 0, updatedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { exportsCount: 999, updatedAt: serverTimestamp() }));

      await assertFails(
        setDoc(doc(userADb, 'usageLogs', 'log_forged'), {
          uid: 'userA',
          eventType: 'ai_generate',
          feature: 'Spoofed',
          status: 'success',
          estimatedTokens: 0,
          estimatedCostUsd: 0,
          createdAt: serverTimestamp(),
        })
      );
      await assertFails(updateDoc(doc(userADb, 'usageLogs', 'log_existing'), { estimatedTokens: 0 }));
      await assertFails(deleteDoc(doc(userADb, 'usageLogs', 'log_existing')));
    });

    // 10. Account deletion & recreation attempts denied from client
    await runTest('10. Client deletion of /users/{uid} and delete-and-recreate quota reset attempts are denied', async () => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', 'userA'), buildSeededUserProfile('userA', 'alice@example.com', 'ALICE001'));
      });

      const userADb = testEnv!
        .authenticatedContext('userA', { email: 'alice@example.com', email_verified: true })
        .firestore();
      const adminDb = testEnv!
        .authenticatedContext('admin1', { email: 'admin@pixora.studio', email_verified: true, admin: true })
        .firestore();

      // Client cannot delete own /users/{uid}
      await assertFails(deleteDoc(doc(userADb, 'users', 'userA')));
      // Even custom-claim admin cannot delete /users/{uid} from client SDK (backend Admin SDK only)
      await assertFails(deleteDoc(doc(adminDb, 'users', 'userA')));
      // Client cannot overwrite existing /users/{uid} to reset aiMonthlyUsed back to 0
      await assertFails(
        setDoc(doc(userADb, 'users', 'userA'), buildValidUserProfile('userA', 'alice@example.com', 'ALICE001'))
      );
    });

    // 11. Referral and feedback permissions
    await runTest('11. Referrals block self-referral, updates, and client deletes; feedback moderation is admin-only', async () => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'referralCodes', 'ALICE001'), {
          code: 'ALICE001',
          ownerUid: 'userA',
          active: true,
          createdAt: Timestamp.now(),
        });
        await setDoc(doc(db, 'feedback', 'fb_1'), {
          uid: 'userA',
          category: 'feature_request',
          rating: 5,
          title: 'Add CMYK export',
          message: 'Please support print PDF',
          pageContext: 'editor',
          status: 'open',
          createdAt: Timestamp.now(),
        });
      });

      const userADb = testEnv!
        .authenticatedContext('userA', { email: 'alice@example.com', email_verified: true })
        .firestore();
      const userBDb = testEnv!
        .authenticatedContext('userB', { email: 'bob@example.com', email_verified: true })
        .firestore();
      const adminDb = testEnv!
        .authenticatedContext('admin1', { email: 'admin@pixora.studio', email_verified: true, admin: true })
        .firestore();

      // Self-referral denied
      await assertFails(
        setDoc(doc(userADb, 'referrals', 'userA'), {
          referredUid: 'userA',
          referrerUid: 'userA',
          referralCode: 'ALICE001',
          status: 'registered',
          createdAt: serverTimestamp(),
        })
      );

      // Valid external referral allowed
      await assertSucceeds(
        setDoc(doc(userBDb, 'referrals', 'userB'), {
          referredUid: 'userB',
          referrerUid: 'userA',
          referralCode: 'ALICE001',
          status: 'registered',
          createdAt: serverTimestamp(),
        })
      );

      // Referral updates and client deletes denied (prevents referral re-claiming)
      await assertFails(updateDoc(doc(userBDb, 'referrals', 'userB'), { status: 'rewarded' }));
      await assertFails(deleteDoc(doc(userBDb, 'referrals', 'userB')));
      await assertFails(deleteDoc(doc(userADb, 'referralCodes', 'ALICE001')));

      // Feedback status updates denied for regular users
      await assertFails(updateDoc(doc(userADb, 'feedback', 'fb_1'), { status: 'resolved' }));
      // Custom-claim admin can update status only, without altering original message
      await assertSucceeds(updateDoc(doc(adminDb, 'feedback', 'fb_1'), { status: 'planned' }));
      await assertFails(updateDoc(doc(adminDb, 'feedback', 'fb_1'), { status: 'resolved', message: 'Altered' }));
    });
  } finally {
    if (testEnv) {
      await testEnv.cleanup();
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\nSummary: ${passedCount}/${results.length} Firestore Rules tests passed.`);
  if (passedCount !== results.length) {
    process.exitCode = 1;
  }
}

runSuite().catch((err) => {
  console.error('Failed to execute Firestore Rules unit test suite:', err);
  process.exitCode = 1;
});
