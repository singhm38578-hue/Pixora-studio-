import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import 'dotenv/config';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  checkUserBetaAccess,
  getBetaAllowlistConfigInfo,
  normalizeBetaEmail,
  parseEnvAllowlistEmails,
} from '../server/betaAccessService.ts';

// Ensure public Firebase web config env exists for createApp() middleware tests in isolated shell
if (!process.env.VITE_FIREBASE_PROJECT_ID) {
  process.env.VITE_FIREBASE_PROJECT_ID = 'pixora-studio-5b8dd';
  process.env.VITE_FIREBASE_API_KEY = 'AIzaSyTestPublicKeyOnlyForUnitSuite000';
  process.env.VITE_FIREBASE_AUTH_DOMAIN = 'pixora-studio-5b8dd.firebaseapp.com';
  process.env.VITE_FIREBASE_STORAGE_BUCKET = 'pixora-studio-5b8dd.firebasestorage.app';
  process.env.VITE_FIREBASE_MESSAGING_SENDER_ID = '100000000000';
  process.env.VITE_FIREBASE_APP_ID = '1:100000000000:web:test000000000000';
}

const { createApp } = await import('../server.ts');

interface MockTokenClaims {
  uid: string;
  email: string;
  email_verified: boolean;
  admin?: boolean;
  role?: string;
}

const TOKEN_REGISTRY = new Map<string, MockTokenClaims>([
  [
    'tok-owner-mixed-case-valid-token-0001',
    {
      uid: 'ownerUid123456',
      email: '  SinghM38578@GMAIL.COM  ',
      email_verified: true,
    },
  ],
  [
    'tok-approved-tester-valid-token-0002',
    {
      uid: 'testerUid123456',
      email: 'Tester1@Example.com',
      email_verified: true,
    },
  ],
  [
    'tok-unapproved-user-valid-token-0003',
    {
      uid: 'strangerUid123456',
      email: 'stranger@gmail.com',
      email_verified: true,
    },
  ],
  [
    'tok-unverified-owner-valid-token-0004',
    {
      uid: 'ownerUnverified123',
      email: 'singhm38578@gmail.com',
      email_verified: false,
    },
  ],
  [
    'tok-verified-admin-valid-token-0005',
    {
      uid: 'adminUid123456',
      email: 'admin@pixora.studio',
      email_verified: true,
      admin: true,
    },
  ],
]);

async function requestJson(
  baseUrl: string,
  method: string,
  reqPath: string,
  token?: string,
  body?: unknown
): Promise<{ status: number; json: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let payload: string | undefined;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers,
    body: payload,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, json };
}

async function runTests(): Promise<void> {
  const capturedLogs: string[] = [];
  const origInfo = console.info;
  const origWarn = console.warn;
  console.info = (...args: unknown[]) => {
    capturedLogs.push(args.map(String).join(' '));
  };
  console.warn = (...args: unknown[]) => {
    capturedLogs.push(args.map(String).join(' '));
  };

  // Patch verifyIdToken on the exact Admin Auth instance used by server/firebaseAuth.ts
  const appName = `pixora-admin-${process.env.VITE_FIREBASE_PROJECT_ID}`;
  const adminApp =
    getApps().find((a) => a.name === appName) ??
    initializeApp({ projectId: process.env.VITE_FIREBASE_PROJECT_ID }, appName);
  const adminAuth = getAuth(adminApp);
  const origVerifyIdToken = adminAuth.verifyIdToken.bind(adminAuth);
  (adminAuth as unknown as { verifyIdToken: (tok: string) => Promise<MockTokenClaims> }).verifyIdToken =
    async (tok: string) => {
      const claims = TOKEN_REGISTRY.get(tok);
      if (!claims) {
        const err = new Error('Mock invalid token') as Error & { code?: string };
        err.code = 'auth/argument-error';
        throw err;
      }
      return claims;
    };

  const server = http.createServer(createApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const originalBetaEnv = process.env.BETA_ALLOWED_EMAILS;

  try {
    // 1. Verify .env allowlist works when process.env.BETA_ALLOWED_EMAILS is empty/unset
    process.env.BETA_ALLOWED_EMAILS = '';
    const dotenvConfigInfo = getBetaAllowlistConfigInfo();
    assert.equal(dotenvConfigInfo.configSource, 'dotenv_file');
    assert.ok(dotenvConfigInfo.count >= 1);
    assert.equal(parseEnvAllowlistEmails().has('singhm38578@gmail.com'), true);

    // 2. Verify quote-stripping, trimming, and case-insensitive parsing of BETA_ALLOWED_EMAILS
    process.env.BETA_ALLOWED_EMAILS = ' "singhm38578@gmail.com", \'Tester1@Example.com\' ; ';
    const parsedSet = parseEnvAllowlistEmails();
    assert.equal(parsedSet.has('singhm38578@gmail.com'), true);
    assert.equal(parsedSet.has('tester1@example.com'), true);
    assert.equal(parsedSet.has('stranger@gmail.com'), false);
    assert.equal(normalizeBetaEmail('  "SinghM38578@GMAIL.COM"  '), 'singhm38578@gmail.com');

    // Case A: Unauthenticated requests -> 401 AUTH_REQUIRED
    for (const [method, endpoint] of [
      ['GET', '/api/beta/access-status'],
      ['GET', '/api/account/quota'],
      ['POST', '/api/ai/content-writer'],
      ['GET', '/api/teams'],
      ['GET', '/api/admin/metrics'],
      ['GET', '/api/admin/beta-testers'],
    ] as const) {
      const res = await requestJson(baseUrl, method, endpoint);
      assert.equal(res.status, 401, `${method} ${endpoint} must return 401 without auth`);
      assert.equal(res.json.code, 'AUTH_REQUIRED');
    }
    console.log('PASS  Case 1: Unauthenticated requests return 401 AUTH_REQUIRED');

    // Case B: Approved project owner account (singhm38578@gmail.com, mixed-case/spaces, NO admin claim)
    const ownerTok = 'tok-owner-mixed-case-valid-token-0001';
    const ownerStatus = await requestJson(baseUrl, 'GET', '/api/beta/access-status', ownerTok);
    assert.equal(ownerStatus.status, 200);
    assert.equal(ownerStatus.json.checked, true);
    assert.equal(ownerStatus.json.allowed, true);
    assert.equal(ownerStatus.json.isAdmin, false);
    assert.equal(ownerStatus.json.source, 'env_allowlist');
    assert.equal(ownerStatus.json.verifiedEmail, 'singhm38578@gmail.com');

    const ownerQuota = await requestJson(baseUrl, 'GET', '/api/account/quota', ownerTok);
    assert.equal(ownerQuota.status, 200, 'Approved owner can access quota endpoint');

    const ownerAdminMetrics = await requestJson(baseUrl, 'GET', '/api/admin/metrics', ownerTok);
    assert.equal(ownerAdminMetrics.status, 403);
    assert.equal(ownerAdminMetrics.json.code, 'ADMIN_REQUIRED');

    const ownerAdminBeta = await requestJson(baseUrl, 'GET', '/api/admin/beta-testers', ownerTok);
    assert.equal(ownerAdminBeta.status, 403);
    assert.equal(ownerAdminBeta.json.code, 'ADMIN_REQUIRED');
    console.log(
      'PASS  Case 2: Approved owner account granted beta access (isAdmin: false), denied admin endpoints (403 ADMIN_REQUIRED)'
    );

    // Case C: Approved tester (tester1@example.com)
    const testerTok = 'tok-approved-tester-valid-token-0002';
    const testerStatus = await requestJson(baseUrl, 'GET', '/api/beta/access-status', testerTok);
    assert.equal(testerStatus.status, 200);
    assert.equal(testerStatus.json.allowed, true);
    assert.equal(testerStatus.json.isAdmin, false);
    assert.equal(testerStatus.json.source, 'env_allowlist');
    assert.equal(testerStatus.json.verifiedEmail, 'tester1@example.com');

    const testerAdmin = await requestJson(baseUrl, 'POST', '/api/admin/beta-testers', testerTok, {
      email: 'evil@example.com',
    });
    assert.equal(testerAdmin.status, 403);
    assert.equal(testerAdmin.json.code, 'ADMIN_REQUIRED');
    console.log('PASS  Case 3: Approved tester granted beta access and blocked from admin endpoints');

    // Case D: Unapproved verified account (stranger@gmail.com)
    const strangerTok = 'tok-unapproved-user-valid-token-0003';
    const strangerStatus = await requestJson(baseUrl, 'GET', '/api/beta/access-status', strangerTok);
    assert.equal(strangerStatus.status, 200);
    assert.equal(strangerStatus.json.checked, true);
    assert.equal(strangerStatus.json.allowed, false);
    assert.equal(strangerStatus.json.isAdmin, false);
    assert.equal(strangerStatus.json.source, 'none');

    const strangerAI = await requestJson(baseUrl, 'POST', '/api/ai/content-writer', strangerTok, {
      businessName: 'Test Shop',
    });
    assert.equal(strangerAI.status, 403);
    assert.equal(strangerAI.json.code, 'BETA_ACCESS_REQUIRED');

    const strangerTeams = await requestJson(baseUrl, 'GET', '/api/teams', strangerTok);
    assert.equal(strangerTeams.status, 403);
    assert.equal(strangerTeams.json.code, 'BETA_ACCESS_REQUIRED');
    console.log('PASS  Case 4: Unapproved verified Google account denied fail-closed (403 BETA_ACCESS_REQUIRED)');

    // Case E: Unverified owner email denied fail-closed
    const unverifiedTok = 'tok-unverified-owner-valid-token-0004';
    const unverifiedStatus = await requestJson(
      baseUrl,
      'GET',
      '/api/beta/access-status',
      unverifiedTok
    );
    assert.equal(unverifiedStatus.status, 200);
    assert.equal(unverifiedStatus.json.allowed, false);
    assert.equal(unverifiedStatus.json.source, 'none');
    console.log('PASS  Case 5: Unverified email account denied fail-closed even if email is on allowlist');

    // Case F: Verified Admin custom claim can access beta + admin endpoints
    const adminTok = 'tok-verified-admin-valid-token-0005';
    const adminStatus = await requestJson(baseUrl, 'GET', '/api/beta/access-status', adminTok);
    assert.equal(adminStatus.status, 200);
    assert.equal(adminStatus.json.allowed, true);
    assert.equal(adminStatus.json.isAdmin, true);
    assert.equal(adminStatus.json.source, 'admin_claim');

    const adminBetaList = await requestJson(baseUrl, 'GET', '/api/admin/beta-testers', adminTok);
    assert.equal(adminBetaList.status, 200);
    assert.ok(Array.isArray(adminBetaList.json.testers));
    console.log('PASS  Case 6: Verified Admin custom claim granted admin beta management access');

    // Case G: Updating BETA_ALLOWED_EMAILS revokes prior env access & placeholder never grants access
    process.env.BETA_ALLOWED_EMAILS = 'only-other@example.com';
    const revokedOwnerCheck = await checkUserBetaAccess({
      uid: 'ownerUid123456',
      email: 'singhm38578@gmail.com',
      emailVerified: true,
      isAdminClaim: false,
      rawToken: 'invalid',
    });
    assert.equal(revokedOwnerCheck.allowed, false);
    assert.equal(revokedOwnerCheck.source, 'none');

    process.env.BETA_ALLOWED_EMAILS = 'MY_BETA_ALLOWED_EMAILS';
    assert.equal(parseEnvAllowlistEmails().has('my_beta_allowed_emails'), false);
    console.log('PASS  Case 7: BETA_ALLOWED_EMAILS updates revoke prior entries and ignore placeholders');

    // Case H: Diagnostic log privacy check (zero plaintext emails or tokens leaked)
    const combinedLogs = capturedLogs.join('\n');
    for (const sensitive of [
      'singhm38578@gmail.com',
      'SinghM38578@GMAIL.COM',
      'tester1@example.com',
      'stranger@gmail.com',
      'admin@pixora.studio',
      ownerTok,
      testerTok,
      strangerTok,
      adminTok,
    ]) {
      assert.equal(
        combinedLogs.includes(sensitive),
        false,
        `Diagnostic logs must NOT expose sensitive value: ${sensitive}`
      );
    }
    assert.ok(combinedLogs.includes('[beta-access]'), 'Expected [beta-access] diagnostic logs');
    console.log('PASS  Case 8: Diagnostic logs contain structured decisions with zero leaked emails/tokens');
  } finally {
    console.info = origInfo;
    console.warn = origWarn;
    (adminAuth as unknown as { verifyIdToken: typeof origVerifyIdToken }).verifyIdToken =
      origVerifyIdToken;
    if (originalBetaEnv === undefined) {
      delete process.env.BETA_ALLOWED_EMAILS;
    } else {
      process.env.BETA_ALLOWED_EMAILS = originalBetaEnv;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

runTests().catch((err) => {
  console.error('Beta access test suite FAILED:', err);
  process.exitCode = 1;
});
