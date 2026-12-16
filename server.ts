import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AIServiceError,
  generateAIEditPlan,
  generateAIImage,
  generateMarketingCopy,
  generateSmartResizePlan,
  generateVisualDesignWithImages,
  getAIHealthStatus,
  isPaidAIMediaEnabled,
  runAIQualityCheck,
  runUploadedDesignQualityCheck,
} from './server/aiService.ts';
import {
  BetaAccessServiceError,
  checkUserBetaAccess,
  deleteBetaTester,
  getBetaAllowlistConfigInfo,
  listBetaTesters,
  normalizeBetaEmail,
  upsertBetaTester,
} from './server/betaAccessService.ts';
import {
  acceptTeamInvite,
  createTeamInvite,
  createTeamWorkspace,
  getTeamWorkspaceDetails,
  listUserTeams,
  removeSharedProjectFromTeam,
  removeTeamMember,
  shareProjectWithTeam,
  TeamServiceError,
  updateTeamMemberRole,
} from './server/teamService.ts';
import { deleteAuthenticatedUserAccount } from './server/accountDeletionService.ts';
import { computeLiveAdminMetrics } from './server/adminService.ts';
import {
  getPublicFirebaseWebConfig,
  getServerFirebaseStatus,
  isCloudStorageEnabled,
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
  recordVerifiedErrorReport,
} from './server/quotaService.ts';
import {
  isPrivateNoindexPath,
  normalizePathname,
  OG_IMAGE_URL,
  PRIVATE_DISALLOW_PATHS,
  PRODUCTION_BASE_URL,
  PUBLIC_INDEXABLE_ROUTES,
  resolveRouteMetaForPath,
} from './src/lib/routes.ts';
import { getPlanDisplayName, isPaidBillingCycle, isPaidPlanId } from './src/lib/saas/plans.ts';
import type {
  AIContentWriterRequest,
  EditDesignRequest,
  GenerateDesignRequest,
  GenerateImageRequest,
  QualityCheckRequest,
  SmartResizeRequest,
  UploadDesignCheckRequest,
} from './src/types/ai.ts';
import type { TeamRole } from './src/types/workspace.ts';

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

async function requireBetaAccess(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      error: 'Please sign in with your Google account first.',
      retryable: false,
    });
    return;
  }

  const access = await checkUserBetaAccess(user);
  if (!access.allowed) {
    res.status(403).json({
      code: 'BETA_ACCESS_REQUIRED',
      error:
        access.reason ||
        'PIXORA STUDIO is currently in closed beta for approved tester email accounts only.',
      betaMode: access.mode,
      retryable: false,
    });
    return;
  }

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

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isStaticAssetRequest(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  if (
    normalized.startsWith('/assets/') ||
    normalized.startsWith('/src/') ||
    normalized.startsWith('/@') ||
    normalized.startsWith('/node_modules/')
  ) {
    return true;
  }
  return /\.(?:js|mjs|ts|tsx|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|json|txt|xml)$/i.test(
    normalized
  );
}

function injectPageContextIntoHtml(rawHtml: string, reqPath: string): string {
  const normalizedPath = normalizePathname(reqPath);
  const routeMeta = resolveRouteMetaForPath(normalizedPath);
  const isPrivate = isPrivateNoindexPath(normalizedPath);

  let html = rawHtml;

  const title = routeMeta?.title ?? (isPrivate ? 'Workspace – PIXORA STUDIO' : 'PIXORA STUDIO – AI Design & Creative Studio');
  const description =
    routeMeta?.description ??
    'Create social posts, posters, and thumbnails in PIXORA STUDIO—a closed-beta AI design workspace with 18 editable templates, brand kits, and photo tools.';
  const robotsContent = isPrivate ? 'noindex, nofollow' : 'index, follow';

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtmlAttr(description)}" />`
  );
  html = html.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${robotsContent}" />`
  );

  if (isPrivate) {
    html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>\s*/i, '');
    html = html.replace(
      /<div id="root">[\s\S]*?<\/div>\s*(?=<script type="module")/i,
      `<div id="root">\n      <main style="max-width: 640px; margin: 48px auto; padding: 24px; font-family: system-ui, sans-serif;">\n        <h1>${escapeHtmlAttr(title)}</h1>\n        <p>Sign in with an approved closed-beta Google account to access private workspace tools and saved designs.</p>\n      </main>\n    </div>\n    `
    );
  } else {
    const publicPath = routeMeta?.path || '/';
    const canonicalUrl = publicPath === '/' ? `${PRODUCTION_BASE_URL}/` : `${PRODUCTION_BASE_URL}${publicPath}`;
    html = html.replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${escapeHtmlAttr(OG_IMAGE_URL)}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${escapeHtmlAttr(OG_IMAGE_URL)}" />`
    );

    if (publicPath !== '/' && routeMeta) {
      html = html.replace(
        /<h1>PIXORA STUDIO – AI Design &amp; Creative Studio<\/h1>/i,
        `<h1>${escapeHtmlAttr(routeMeta.title)}</h1>`
      );
      html = html.replace(
        /<p>\s*Create social posts, posters, YouTube thumbnails,[\s\S]*?<\/p>/i,
        `<p>${escapeHtmlAttr(routeMeta.description)}</p>`
      );
    }
  }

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

function resolvePublicBaseUrl(_req: express.Request): string {
  const configuredPublic = (process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (
    configuredPublic &&
    /^https?:\/\//i.test(configuredPublic) &&
    !/^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?$/i.test(configuredPublic)
  ) {
    return configuredPublic;
  }
  return PRODUCTION_BASE_URL;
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

    const normalizedPath = normalizePathname(req.path);
    if (
      normalizedPath.startsWith('/api') ||
      (!isStaticAssetRequest(normalizedPath) && isPrivateNoindexPath(normalizedPath))
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  // Route-scoped 6 MB JSON body parser ONLY for Uploaded Design Image Audit (keeps 1 MB limit everywhere else)
  app.post(
    '/api/ai/check-uploaded-design',
    express.json({ limit: '6mb' }),
    aiRateLimiter,
    requireVerifiedAuth,
    requireBetaAccess,
    async (req, res) => {
      const authUser = req.authUser!;
      try {
        const usageSnap = await enforceServerAIQuota(
          authUser,
          'ai_design_check',
          'AI Design Checker (Uploaded Image)'
        );
        const body = (req.body ?? {}) as UploadDesignCheckRequest;
        const result = await runUploadedDesignQualityCheck(body);
        const quota = await recordSuccessfulAIUsage(authUser, usageSnap, {
          eventType: 'ai_design_check',
          feature: 'AI Design Checker (Uploaded Image)',
          model: result.model,
          tokenUsage: result.tokenUsage,
        });
        res.json({ report: result.report, model: result.model, quota });
      } catch (err) {
        if (err instanceof AIServiceError && err.payload.code !== 'FREE_QUOTA_EXCEEDED') {
          void recordUsageLogOnly(authUser, {
            eventType: 'ai_design_check',
            feature: 'AI Design Checker (Uploaded Image)',
            status: 'error',
            errorCode: err.payload.code,
          });
        }
        sendAIError(res, err);
      }
    }
  );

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
      paidAiMediaEnabled: isPaidAIMediaEnabled(),
      cloudStorageEnabled: isCloudStorageEnabled(),
      betaAccessMode: 'allowlist',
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
      storageEnabled: isCloudStorageEnabled(),
      config: pub.config,
    });
  });

  // Server-enforced closed-beta allowlist verification for the currently authenticated caller
  // Returns ONLY caller's own boolean access status and own verified email — never exposes other testers' emails.
  app.get('/api/beta/access-status', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    try {
      const authUser = req.authUser!;
      const access = await checkUserBetaAccess(authUser);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        checked: true,
        ...access,
        verifiedEmail: authUser.email ? normalizeBetaEmail(authUser.email) : undefined,
      });
    } catch {
      res.status(500).json({
        checked: true,
        allowed: false,
        isAdmin: false,
        mode: 'allowlist',
        source: 'none',
        reason: 'Unable to verify closed-beta access status right now.',
      });
    }
  });

  // Account Quota & Plan Verification
  app.get('/api/account/quota', requireVerifiedAuth, requireBetaAccess, async (req, res) => {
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
  app.post('/api/account/activity', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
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

  // Sanitized Client & UI Error Telemetry (Verified Auth + Beta Allowlist + Rate Limited — zero PII/secrets)
  app.post('/api/account/error-report', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    const body = (req.body ?? {}) as { feature?: string; errorCode?: string };
    const feature = String(body.feature || '').trim();
    const errorCode = String(body.errorCode || '').trim();

    if (!feature || !errorCode) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Both feature and errorCode are required.',
      });
      return;
    }

    const result = await recordVerifiedErrorReport(req.authUser!, {
      feature,
      errorCode,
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

  // Protected AI Design Endpoints (Verified Auth + Beta Allowlist + Server Quota + Token Logging)
  app.post('/api/ai/generate-design', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    const authUser = req.authUser!;
    try {
      const usageSnap = await enforceServerAIQuota(authUser, 'ai_generate', 'AI Design Generator');
      const body = (req.body ?? {}) as GenerateDesignRequest;
      const result = await generateVisualDesignWithImages(body);
      const quota = await recordSuccessfulAIUsage(authUser, usageSnap, {
        eventType: 'ai_generate',
        feature: 'AI Design Generator',
        model: result.model,
        tokenUsage: result.tokenUsage,
      });
      res.json({
        spec: result.spec,
        model: result.model,
        imageGeneration: result.imageGeneration,
        quota,
      });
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

  app.post('/api/ai/generate-image', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    if (!isPaidAIMediaEnabled()) {
      res.status(503).json({
        code: 'PAID_MEDIA_DISABLED',
        error:
          'Paid AI image and video generation are disabled during the zero-budget beta. Upload your own shop or product photo instead.',
        retryable: false,
      });
      return;
    }
    const authUser = req.authUser!;
    try {
      const usageSnap = await enforceServerAIQuota(authUser, 'ai_image', 'AI Image Generator');
      const body = (req.body ?? {}) as GenerateImageRequest;
      const result = await generateAIImage(body);
      const quota = await recordSuccessfulAIUsage(authUser, usageSnap, {
        eventType: 'ai_image',
        feature: 'AI Image Generator',
        model: result.model,
        tokenUsage: result.tokenUsage,
      });
      res.json({
        imageDataUrl: result.imageDataUrl,
        mimeType: result.mimeType,
        aspectRatio: result.aspectRatio,
        width: result.width,
        height: result.height,
        model: result.model,
        prompt: result.prompt,
        quota,
      });
    } catch (err) {
      if (err instanceof AIServiceError && err.payload.code !== 'FREE_QUOTA_EXCEEDED') {
        void recordUsageLogOnly(authUser, {
          eventType: 'ai_image',
          feature: 'AI Image Generator',
          status: 'error',
          errorCode: err.payload.code,
        });
      }
      sendAIError(res, err);
    }
  });

  app.post('/api/ai/edit-design', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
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

  app.post('/api/ai/check-quality', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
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

  app.post('/api/ai/smart-resize', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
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

  app.post('/api/ai/content-writer', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    const authUser = req.authUser!;
    try {
      const usageSnap = await enforceServerAIQuota(authUser, 'ai_writer', 'AI Content Writer');
      const body = (req.body ?? {}) as AIContentWriterRequest;
      const result = await generateMarketingCopy(body);
      const quota = await recordSuccessfulAIUsage(authUser, usageSnap, {
        eventType: 'ai_writer',
        feature: 'AI Content Writer',
        model: result.model,
        tokenUsage: result.tokenUsage,
      });
      res.json({
        outputs: result.outputs,
        language: result.language,
        tone: result.tone,
        model: result.model,
        quota,
      });
    } catch (err) {
      if (err instanceof AIServiceError && err.payload.code !== 'FREE_QUOTA_EXCEEDED') {
        void recordUsageLogOnly(authUser, {
          eventType: 'ai_writer',
          feature: 'AI Content Writer',
          status: 'error',
          errorCode: err.payload.code,
        });
      }
      sendAIError(res, err);
    }
  });

  // =========================================================================
  // TEAM COLLABORATION WORKSPACES (Strict Server & Database RBAC)
  // =========================================================================
  const sendTeamError = (res: express.Response, err: unknown) => {
    if (err instanceof TeamServiceError) {
      res.status(err.status).json({
        code: err.code,
        error: err.message,
        details: err.details,
      });
      return;
    }
    res.status(500).json({
      code: 'TEAM_INTERNAL_ERROR',
      error: 'Unexpected error while processing team workspace request.',
    });
  };

  app.get('/api/teams', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    try {
      const teams = await listUserTeams(req.authUser!);
      res.json({ teams });
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.post('/api/teams', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    try {
      const body = (req.body ?? {}) as { name?: string; description?: string; displayName?: string };
      const team = await createTeamWorkspace(req.authUser!, {
        name: String(body.name || ''),
        description: typeof body.description === 'string' ? body.description : '',
        displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
      });
      res.status(201).json({ team });
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.get('/api/teams/:teamId', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    try {
      const team = await getTeamWorkspaceDetails(req.params.teamId, req.authUser!);
      res.json({ team });
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.post('/api/teams/:teamId/invites', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    try {
      const body = (req.body ?? {}) as { email?: string; role?: TeamRole };
      const result = await createTeamInvite(
        req.params.teamId,
        req.authUser!,
        {
          email: String(body.email || ''),
          role: (body.role || 'viewer') as TeamRole,
        },
        resolvePublicBaseUrl(req)
      );
      res.status(201).json(result);
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.post(
    '/api/teams/:teamId/invites/:inviteId/accept',
    aiRateLimiter,
    requireVerifiedAuth,
    requireBetaAccess,
    async (req, res) => {
      try {
        const body = (req.body ?? {}) as { displayName?: string };
        const result = await acceptTeamInvite(
          req.params.teamId,
          req.params.inviteId,
          req.authUser!,
          typeof body.displayName === 'string' ? body.displayName : undefined
        );
        res.json(result);
      } catch (err) {
        sendTeamError(res, err);
      }
    }
  );

  app.patch(
    '/api/teams/:teamId/members/:memberUid',
    aiRateLimiter,
    requireVerifiedAuth,
    requireBetaAccess,
    async (req, res) => {
      try {
        const body = (req.body ?? {}) as { role?: TeamRole };
        const member = await updateTeamMemberRole(
          req.params.teamId,
          req.params.memberUid,
          (body.role || 'viewer') as TeamRole,
          req.authUser!
        );
        res.json({ member });
      } catch (err) {
        sendTeamError(res, err);
      }
    }
  );

  app.delete(
    '/api/teams/:teamId/members/:memberUid',
    aiRateLimiter,
    requireVerifiedAuth,
    requireBetaAccess,
    async (req, res) => {
      try {
        await removeTeamMember(req.params.teamId, req.params.memberUid, req.authUser!);
        res.json({ ok: true });
      } catch (err) {
        sendTeamError(res, err);
      }
    }
  );

  app.post('/api/teams/:teamId/projects', aiRateLimiter, requireVerifiedAuth, requireBetaAccess, async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        projectId?: string;
        name?: string;
        formatLabel?: string;
        width?: number;
        height?: number;
        thumbnail?: string;
      };
      const project = await shareProjectWithTeam(req.params.teamId, req.authUser!, {
        projectId: String(body.projectId || ''),
        name: String(body.name || ''),
        formatLabel: typeof body.formatLabel === 'string' ? body.formatLabel : undefined,
        width: typeof body.width === 'number' ? body.width : undefined,
        height: typeof body.height === 'number' ? body.height : undefined,
        thumbnail: typeof body.thumbnail === 'string' ? body.thumbnail : undefined,
      });
      res.status(201).json({ project });
    } catch (err) {
      sendTeamError(res, err);
    }
  });

  app.delete(
    '/api/teams/:teamId/projects/:projectId',
    aiRateLimiter,
    requireVerifiedAuth,
    requireBetaAccess,
    async (req, res) => {
      try {
        await removeSharedProjectFromTeam(
          req.params.teamId,
          req.params.projectId,
          req.authUser!
        );
        res.json({ ok: true });
      } catch (err) {
        sendTeamError(res, err);
      }
    }
  );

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
  // PROTECTED ADMIN & BUSINESS METRICS DASHBOARD + BETA ALLOWLIST MANAGEMENT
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

  app.get('/api/admin/beta-testers', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    try {
      const result = await listBetaTesters(req.authUser!);
      res.json(result);
    } catch (err) {
      if (err instanceof BetaAccessServiceError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ code: 'UPSTREAM_ERROR', error: 'Failed to list beta testers.' });
    }
  });

  app.post('/api/admin/beta-testers', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    try {
      const body = (req.body ?? {}) as { email?: string; note?: string; status?: 'active' | 'revoked' };
      const tester = await upsertBetaTester(req.authUser!, {
        email: String(body.email || ''),
        note: typeof body.note === 'string' ? body.note : undefined,
        status: body.status === 'revoked' ? 'revoked' : 'active',
      });
      res.status(201).json({ tester });
    } catch (err) {
      if (err instanceof BetaAccessServiceError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ code: 'UPSTREAM_ERROR', error: 'Failed to add beta tester.' });
    }
  });

  app.delete('/api/admin/beta-testers/:entryId', aiRateLimiter, requireVerifiedAuth, async (req, res) => {
    try {
      await deleteBetaTester(req.authUser!, req.params.entryId);
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof BetaAccessServiceError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ code: 'UPSTREAM_ERROR', error: 'Failed to remove beta tester.' });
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
        const withConfig = injectPageContextIntoHtml(rawHtml, req.originalUrl);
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
      app.get('*', (req, res) => {
        const indexPath = path.join(distDir, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const withConfig = injectPageContextIntoHtml(rawHtml, req.originalUrl);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(withConfig);
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    const health = getAIHealthStatus();
    const fb = getServerFirebaseStatus();
    const betaConfig = getBetaAllowlistConfigInfo();
    console.log(
      `[PIXORA STUDIO] Server ready on http://0.0.0.0:${PORT} (AI model: ${health.model}, key configured: ${health.configured}, firebase: ${fb.clientConfigReady ? `${fb.projectId}/${fb.databaseId}` : 'unconfigured'}, betaAllowlistEnvCount: ${betaConfig.count}, betaAllowlistSource: ${betaConfig.configSource}, billing gateway: ${isPaymentGatewayConfigured()})`
    );
  });
}

// Allow importing createApp in automated tests without starting a listener
const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  void startServer();
}
