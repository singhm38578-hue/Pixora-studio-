# PIXORA STUDIO — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict User Isolation & PII Protection**: `/users/{userId}` holds email and plan data; only `request.auth.uid == userId` (verified) or a verified `isAdmin()` may read it. No blanket `isSignedIn()` reads or list queries exist.
2. **Zero Self-Privilege or Fake Pro Activation**: On `/users/{userId}` creation, `role` MUST be `'user'`, `plan` MUST be `'free'`, `billingCycle` MUST be `'none'`, and `subscriptionStatus` MUST be `'active_free'`. On non-admin update, `role`, `plan`, `billingCycle`, `subscriptionStatus`, `subscriptionRenewsAt`, `referralCode`, `referredByUid`, `uid`, and `createdAt` are strictly immutable.
3. **Monotonic Usage Counters (Anti-Quota-Bypass)**: Users cannot decrement `aiMonthlyUsed`, `aiTotalUsed`, `aiTotalTokens`, or `exportsCount` within the same `aiMonthlyPeriod`.
4. **Master Gate Project Isolation**: `/users/{userId}/projects/{projectId}` requires parent `/users/{userId}` to exist and `ownerId == userId == request.auth.uid`.
5. **Anti-Referral Abuse**: `/referrals/{referralId}` requires `referralId == request.auth.uid == incoming().referredUid`, `incoming().referrerUid != request.auth.uid` (no self-referral), and `exists(/databases/$(database)/documents/referralCodes/$(incoming().referralCode))` matching `referrerUid`.
6. **Verified Billing Integrity**: `/users/{userId}/billingHistory/{entryId}` is strictly read-only for the owner; clients can never forge payment records.
7. **Admin Isolation**: `/admins/{adminUid}` denies all client writes. Admin access requires `request.auth.token.email_verified == true` AND either the bootstrapped admin email (`singhm38578@gmail.com`) or an existing `/admins/{uid}` document.
8. **Strict Server Timestamps & Bounded Strings**: Every `createdAt` and `updatedAt` must equal `request.time`, every ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and every string enforces `maxLength`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation on Create**: `POST /users/{uid}` with `role: "admin"`.
2. **Fake Pro Activation on Update**: `PATCH /users/{uid}` with `plan: "pro", subscriptionStatus: "active_pro"`.
3. **Shadow Ghost Field Injection**: `PATCH /users/{uid}` with `isVerified: true` (undeclared key).
4. **Cross-User PII Read**: Authenticated User B performs `GET /users/{userA}`.
5. **Cross-User Project Read/Write**: Authenticated User B performs `GET /users/{userA}/projects/{proj1}`.
6. **Quota Counter Tampering**: User A tries to reset `aiMonthlyUsed: 0` when existing `aiMonthlyUsed == 10` in the same `aiMonthlyPeriod`.
7. **Self-Referral Attack**: User A creates `/referrals/{userA}` with `referrerUid: userA`.
8. **Fake Billing Transaction Injection**: User A creates `/users/{userA}/billingHistory/tx_fake` with `status: "paid"`.
9. **Spoofed Unverified Admin Email**: Auth token has `email: "singhm38578@gmail.com"` with `email_verified: false`.
10. **Client-Forged Timestamp**: User A creates `/usageLogs/log1` with `createdAt` set to a past timestamp instead of `request.time`.
11. **Resource Poisoning / Oversized String**: User A creates `/feedback/fb1` with `message` > 2000 chars or document ID containing invalid characters / > 128 chars.
12. **Ordinary User Listing All Usage/Users**: User B runs `LIST /users` or `LIST /usageLogs` without `uid == userB` filter.
