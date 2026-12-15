import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AIServiceError,
  generateAIDesignSpec,
  generateAIEditPlan,
  generateSmartResizePlan,
  getAIHealthStatus,
  runAIQualityCheck,
} from './server/aiService.ts';
import { deleteAuthenticatedUserAccount } from './server/accountDeletionService.ts';
import { computeLiveAdminMetrics } from './server/adminService.ts';
import {
  getPublicFirebaseWebConfig,
  getServerFirebaseStatus,
  isServerFirebaseConfigured,
  isVerifiedAdminUser,
  verifyFirebaseBearerToken,
  type VerifiedAuthUser,
} from './server/firebaseAuth.ts';
import {
  clearFallbackUsageCacheForUser,
  enforceServerAIQuota,
  getServerQuotaSummary,
  isPaymentGatewayConfigured,
  recordSuccessfulAIUsage,
  recordUsageLogOnly,
  recordVerifiedActivityEvent,
} from './server/quotaService.ts';
import { PRIVATE_DISALLOW_PATHS, PUBLIC_INDEXABLE_ROUTES } from './src/lib/routes.ts';
import { getPlanDisplayName, isPaidBillingCycle, isPaidPlanId } from './src/lib/saas/plans.ts';
import type {
  EditDesignRequest,
  GenerateDesignRequest,
  QualityCheckRequest,
  SmartResizeRequest,
} from './src/types/ai.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Sliding-window IP rate limiter for AI and protected endpoints
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;
const requestLogByIp = new Map<string, number[]>();

declare global {
  namespace Express {
    interface Request {
      authUser?: VerifiedAuthUser;
      rawBody?: Buffer;
    }
  }
}

function aiRateLimiter(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const ip = req.ip || req.socket.remoteAddress || 'local';
  const now = Date.now();
  const timestamps = (requestLogByIp.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);

  if (timestamps.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      code: 'RATE_LIMITED',
      error: 'Too many requests in a short window. Please wait a few seconds and try again.',
      retryable: true,
    });
    return;
  }

  timestamps.push(now);
  requestLogByIp.set(ip, timestamps);
  next();
}

async function requireVerifiedAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  if (!isServerFirebaseConfigured()) {
    const status = getServerFirebaseStatus();
    res.status(503).json({
      code: 'FIREBASE_NOT_CONFIGURED',
      error:
        'Firebase authentication is not yet configured for PIXORA STUDIO. Add your VITE_FIREBASE_* Web App environment variables (for project pixora-studio-5b8dd) and restart the server.',
      missingKeys: status.missingKeys,
      retryable: false,
    });
    return;
  }

  const user = await verifyFirebaseBearerToken(req);
  if (!user) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      error: 'Please sign in with your Google account to use PIXORA STUDIO AI and cloud account features.',
      retryable: false,
    });
    return;
  }
  req.authUser = user;
  next();
}

function serializeSafeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function injectPublicFirebaseConfigIntoHtml(html: string): string {
  const pub = getPublicFirebaseWebConfig();
  const payload = pub.config ? pub.config : null;
  const scriptTag = `<script>window.__PIXORA_FIREBASE_CONFIG__=${serializeSafeInlineJson(payload)};</script>`;
  if (html.includes('</head>')) {
    return html.replace('</head>', `    ${scriptTag}\n  </head>`);
  }
  return `${scriptTag}\n${html}`;
}

function sendAIError(res: express.Response, err: unknown): void {
  if (err instanceof AIServiceError) {
    res.status(err.status).json(err.payload);
    return;
  }
  res.status(500).json({
    code: 'UPSTREAM_ERROR',
    error: 'Unexpected server error while processing your AI request. Please retry.',
    retryable: true,
  });
}

function resolvePublicBaseUrl(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

export function createApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Baseline security headers (omitting X-Frame-Options to preserve iframe compatibility)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    const normalizedPath = req.path.replace(/\/+$/, '') || '/';
    if (
      normalizedPath.startsWith('/api') ||
      PRIVATE_DISALLOW_PATHS.includes(normalizedPath)
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );

  // Dynamic robots.txt — explicitly protects private user workspaces & API routes
  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const lines = [
      'User-agent: *',
      'Allow: /',
      ...PUBLIC_INDEXABLE_ROUTES.filter((r) => r.path !== '/').map((r) => `Allow: ${r.path}`),
      'Disallow: /api/',
      ...PRIVATE_DISALLOW_PATHS.map((p) => `Disallow: ${p}`),
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
    ];
    res.type('text/plain; charset=utf-8').send(lines.join('\n') + '\n');
  });

  // Dynamic sitemap.xml — lists ONLY public indexable pages (never private user projects or accounts)
  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const lastmod = new Date().toISOString().slice(0, 10);
    const urls = PUBLIC_INDEXABLE_ROUTES.map((route) => {
      const loc = route.path === '/' ? `${baseUrl}/` : `${baseUrl}${route.path}`;
      const priority = route.path === '/' ? '1.0' : route.path === '/templates' ? '0.9' : '0.7';
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        '    <changefreq>weekly</changefreq>',
        `    <priority>${priority}</priority>`,
        '  </url>',
      ].join('\n');
    }).join('\n');

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      urls,
      '</urlset>',
    ].join('\n');

    res.type('application/xml; charset=utf-8').send(xml);
  });

  // Public health endpoint (exposes zero secrets)
  app.get('/api/ai/health', (_req, res) => {
    const firebaseStatus = getServerFirebaseStatus();
    res.json({
      ...getAIHealthStatus(),
      gatewayConfigured: isPaymentGatewayConfigured(),
      firebaseConfigured: firebaseStatus.clientConfigReady,
      firebaseProjectId: firebaseStatus.projectId,
      firestoreDatabaseId: firebaseStatus.databaseId,
    });
  });

  // Public Firebase Web App config check (strictly public VITE_FIREBASE_* keys only, zero secrets)
  app.get('/api/firebase/public-config', (_req, res) => {
    const pub = getPublicFirebaseWebConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: pub.configured,
      missingKeys: pub.missingKeys,
      projectId: pub.projectId,
      databaseId: pub.databaseId,
      config: pub.config,
    });
  });

  // Account Quota & Plan Verification
  app.get('/api/account/quota', requireVerifiedAuth, async (req, res) => {
    try {
      const summary = await getServerQuotaSummary(req.authUser!);
      res.json(summary);
    } catch {
      res.status(500).json({
        code: 'UPSTREAM_ERROR',
        error: 'Could not retrieve account quota status.',
        retryable: true,
      });
    }
  });

  // Authoritative Non-AI Activity Logging (exports, project creation, shares — AI events rejected)
  app.post('/api/account/activity', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      eventType?: string;
      feature?: string;
      status?: string;
      errorCode?: string;
    };
    const eventType = String(body.eventType || '');
    const feature = String(body.feature || '').trim();
    const status = body.status === 'error' ? 'error' : 'success';

    if (
      !['export_png', 'export_jpg', 'project_create', 'share_export'].includes(eventType) ||
      !feature
    ) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Only non-AI workspace activity events (export_png, export_jpg, project_create, share_export) are accepted here.',
      });
      return;
    }

    const result = await recordVerifiedActivityEvent(req.authUser!, {
      eventType: eventType as 'export_png' | 'export_jpg' | 'project_create' | 'share_export',
      feature,
      status,
      errorCode: typeof body.errorCode === 'string' ? body.errorCode : undefined,
    });
    res.json(result);
  });

  // Authoritative Account Deletion (Verified Firebase ID Token -> Admin SDK Cleanup -> Auth Delete)
  // Client-side deletion of /users/{uid} is denied by firestore.rules.
  app.post('/api/account/delete', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    const body = (req.body ?? {}) as { confirm?: string };
    if (String(body.confirm || '').trim().toUpperCase() !== 'DELETE') {
      res.status(400).json({
        ok: false,
        partialFailure: false,
        firestoreCleanupComplete: false,
        authDeleted: false,
        code: 'INVALID_INPUT',
        error: 'Explicit confirmation ({ confirm: "DELETE" }) is required to permanently delete your account.',
        steps: [],
      });
      return;
    }

    const result = await deleteAuthenticatedUserAccount(req.authUser!, (uid) => {
      clearFallbackUsageCacheForUser(uid);
    });

    if (result.ok) {
      res.status(200).json(result);
      return;
    }

    const statusCode = result.code === 'FIREBASE_NOT_CONFIGURED' ? 503 : 502;
    res.status(statusCode).json({
      ...result,
      error: result.message,
    });
  });

  // Protected AI Design Endpoints (Verified Auth + Server Quota Enforcement + Token Logging)
  app.post('/api/ai/generate-design', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    const authUser = req.authUser!;
    try {
      const usageSnap = await enforceServerAIQuota(authUser, 'ai_generate', 'AI Design Generator');
      const body = (req.body ?? {}) as GenerateDesignRequest;
      const result = await generateAIDesignSpec(body);
      const quota = await recordSuccessfulAIUsage(authUser, usageSnap, {
        eventType: 'ai_generate',
        feature: 'AI Design Generator',
        model: result.model,
        tokenUsage: result.tokenUsage,
      });
      res.json({ ...result, quota });
    } catch (err) {
      if (err instanceof AIServiceError && err.payload.code !== 'FREE_QUOTA_EXCEEDED') {
        void recordUsageLogOnly(authUser, {
          eventType: 'ai_generate',
          feature: 'AI Design Generator',
          status: 'error',
          errorCode: err.payload.code,
        });
      }
      sendAIError(res, err);
    }
  });

  app.post('/api/ai/edit-design', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    const authUser = req.authUser!;
    try {
      const usageSnap = await enforceServerAIQuota(authUser, 'ai_edit', 'Talk to Your Design');
      const body = (req.body ?? {}) as EditDesignRequest;
      const result = await generateAIEditPlan(body);
      const quota = await recordSuccessfulAIUsage(authUser, usageSnap, {
        eventType: 'ai_edit',
        feature: 'Talk to Your Design',
        model: result.model,
        tokenUsage: result.tokenUsage,
      });
      res.json({ ...result, quota });
    } catch (err) {
      if (err instanceof AIServiceError && err.payload.code !== 'FREE_QUOTA_EXCEEDED') {
        void recordUsageLogOnly(authUser, {
          eventType: 'ai_edit',
          feature: 'Talk to Your Design',
          status: 'error',
          errorCode: err.payload.code,
        });
      }
      sendAIError(res, err);
    }
  });

  app.post('/api/ai/check-quality', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    const authUser = req.authUser!;
    try {
      const usageSnap = await enforceServerAIQuota(authUser, 'ai_quality', 'AI Quality Checker');
      const body = (req.body ?? {}) as QualityCheckRequest;
      const result = await runAIQualityCheck(body);
      const quota = await recordSuccessfulAIUsage(authUser, usageSnap, {
        eventType: 'ai_quality',
        feature: 'AI Quality Checker',
        model: result.model,
        tokenUsage: result.tokenUsage,
      });
      res.json({ ...result, quota });
    } catch (err) {
      if (err instanceof AIServiceError && err.payload.code !== 'FREE_QUOTA_EXCEEDED') {
        void recordUsageLogOnly(authUser, {
          eventType: 'ai_quality',
          feature: 'AI Quality Checker',
          status: 'error',
          errorCode: err.payload.code,
        });
      }
      sendAIError(res, err);
    }
  });

  app.post('/api/ai/smart-resize', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    const authUser = req.authUser!;
    try {
      const usageSnap = await enforceServerAIQuota(authUser, 'ai_resize', 'Smart Resize');
      const body = (req.body ?? {}) as SmartResizeRequest;
      const result = await generateSmartResizePlan(body);
      const quota = await recordSuccessfulAIUsage(authUser, usageSnap, {
        eventType: 'ai_resize',
        feature: 'Smart Resize',
        model: result.model,
        tokenUsage: result.tokenUsage,
      });
      res.json({ ...result, quota });
    } catch (err) {
      if (err instanceof AIServiceError && err.payload.code !== 'FREE_QUOTA_EXCEEDED') {
        void recordUsageLogOnly(authUser, {
          eventType: 'ai_resize',
          feature: 'Smart Resize',
          status: 'error',
          errorCode: err.payload.code,
        });
      }
      sendAIError(res, err);
    }
  });

  // =========================================================================
  // SUBSCRIPTION & BILLING ARCHITECTURE (Strictly Honest — No Fake Payments)
  // =========================================================================
  app.post('/api/billing/checkout-intent', aiRateLimiter, requireVerifiedAuth, (req, res) => {
    const body = (req.body ?? {}) as { plan?: string; billingCycle?: string; currency?: string };
    const plan = isPaidPlanId(body.plan) ? body.plan : null;
    const cycle = isPaidBillingCycle(body.billingCycle) ? body.billingCycle : null;

    if (!plan || !cycle) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Specify a valid paid plan ("premium" or "pro") and billingCycle ("monthly" or "yearly").',
      });
      return;
    }

    // Never simulate a payment or activate Premium/Pro without verified backend payment confirmation
    res.status(501).json({
      code: 'PAYMENT_GATEWAY_DISABLED',
      gatewayConfigured: isPaymentGatewayConfigured(),
      error: `Live billing is disabled because no payment gateway has been configured or approved yet. ${getPlanDisplayName(plan)} (${cycle}) upgrades will activate only after verified backend payment confirmation.`,
    });
  });

  app.post('/api/billing/cancel-intent', aiRateLimiter, requireVerifiedAuth, (_req, res) => {
    res.status(501).json({
      code: 'PAYMENT_GATEWAY_DISABLED',
      gatewayConfigured: isPaymentGatewayConfigured(),
      error:
        'No active paid subscription exists on this account because the live billing provider is not yet connected.',
    });
  });

  app.post('/api/billing/webhook', aiRateLimiter, (req, res) => {
    const secret = (process.env.BILLING_WEBHOOK_SECRET || '').trim();
    if (!secret || secret === 'MY_BILLING_WEBHOOK_SECRET') {
      res.status(503).json({
        code: 'BILLING_WEBHOOK_NOT_CONFIGURED',
        error: 'Billing webhook endpoint is inactive until BILLING_WEBHOOK_SECRET is configured on the server.',
      });
      return;
    }

    const signature = String(req.headers['x-pixora-signature'] || '');
    const rawPayload = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');

    if (
      !signature ||
      signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ) {
      res.status(401).json({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        error: 'Webhook signature verification failed.',
      });
      return;
    }

    res.status(501).json({
      code: 'BILLING_PROVIDER_PENDING',
      error: 'Webhook signature verified, but no payment provider handler is enabled yet.',
    });
  });

  // =========================================================================
  // PROTECTED ADMIN & BUSINESS METRICS DASHBOARD
  // =========================================================================
  app.get('/api/admin/metrics', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    const authUser = req.authUser!;
    const isAdmin = await isVerifiedAdminUser(authUser);
    if (!isAdmin) {
      res.status(403).json({
        code: 'ADMIN_REQUIRED',
        error: 'Administrator access is required to view PIXORA STUDIO business analytics.',
      });
      return;
    }

    try {
      const metrics = await computeLiveAdminMetrics(authUser);
      res.json(metrics);
    } catch {
      res.status(500).json({
        code: 'UPSTREAM_ERROR',
        error: 'Failed to load live business metrics from Firestore.',
      });
    }
  });

  // Explicit JSON 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({
      code: 'INVALID_INPUT',
      error: 'API endpoint not found.',
      retryable: false,
    });
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.method !== 'GET' || req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const withConfig = injectPublicFirebaseConfigIntoHtml(rawHtml);
        const transformed = await vite.transformIndexHtml(req.originalUrl, withConfig);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          index: false,
          maxAge: '1h',
          setHeaders: (res, filePath) => {
            if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        const indexPath = path.join(distDir, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const withConfig = injectPublicFirebaseConfigIntoHtml(rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(withConfig);
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    const health = getAIHealthStatus();
    const fb = getServerFirebaseStatus();
    console.log(
      `[PIXORA STUDIO] Server ready on http://0.0.0.0:${PORT} (AI model: ${health.model}, key configured: ${health.configured}, firebase: ${fb.clientConfigReady ? `${fb.projectId}/${fb.databaseId}` : 'unconfigured'}, billing gateway: ${isPaymentGatewayConfigured()})`
    );
  });
}

// Allow importing createApp in automated tests without starting a listener
const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  void startServer();
}
