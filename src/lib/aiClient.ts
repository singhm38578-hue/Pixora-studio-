import type { User } from 'firebase/auth';
import { getAuthHeaders } from './firebase';
import type {
  AIApiErrorPayload,
  AIContentWriterRequest,
  AIContentWriterResponse,
  AIErrorCode,
  AIHealthStatus,
  AIQuotaInfo,
  EditDesignRequest,
  EditDesignResponse,
  GenerateDesignRequest,
  GenerateDesignResponse,
  GenerateImageRequest,
  GenerateImageResponse,
  QualityCheckRequest,
  QualityCheckResponse,
  SmartResizeRequest,
  SmartResizeResponse,
  UploadDesignCheckRequest,
  UploadDesignCheckResponse,
} from '../types/ai';
import type {
  AdminMetricsResponse,
  BetaAccessStatus,
  BetaTesterEntry,
  BillingCycle,
  CurrencyCode,
  PaidPlanId,
} from '../types/saas';

export class AIClientError extends Error {
  code: AIErrorCode;
  retryable: boolean;
  status: number;
  quota?: AIQuotaInfo;

  constructor(payload: AIApiErrorPayload, status: number) {
    super(payload.error);
    this.name = 'AIClientError';
    this.code = payload.code;
    this.retryable = payload.retryable;
    this.status = status;
    this.quota = payload.quota;
  }
}

async function postAI<TReq, TRes>(endpoint: string, body: TReq): Promise<TRes> {
  const sendWithHeaders = async (headers: Record<string, string>): Promise<Response> => {
    try {
      return await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(body),
      });
    } catch {
      void reportClientError({
        feature: endpoint.slice(0, 60),
        errorCode: 'NETWORK_ERROR',
      });
      throw new AIClientError(
        {
          code: 'NETWORK_ERROR',
          error: 'Unable to reach the PIXORA STUDIO AI server. Check your connection and retry.',
          retryable: true,
        },
        0
      );
    }
  };

  const initialHeaders = await getAuthHeaders();
  let response = await sendWithHeaders(initialHeaders);

  // If a signed-in user's ID token expired right before the call, refresh once and retry
  if (response.status === 401 && initialHeaders.Authorization) {
    const refreshedHeaders = await getAuthHeaders({ forceRefresh: true });
    if (refreshedHeaders.Authorization && refreshedHeaders.Authorization !== initialHeaders.Authorization) {
      response = await sendWithHeaders(refreshedHeaders);
    }
  }

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const errObj = json as Partial<AIApiErrorPayload> | null;
    throw new AIClientError(
      {
        code: errObj?.code ?? 'UPSTREAM_ERROR',
        error:
          errObj?.error ||
          `AI request failed with status ${response.status}. Please try again.`,
        retryable: errObj?.retryable ?? response.status >= 500,
        model: errObj?.model,
        quota: errObj?.quota,
      },
      response.status
    );
  }

  return json as TRes;
}

export async function fetchAIHealth(): Promise<AIHealthStatus & { gatewayConfigured?: boolean }> {
  try {
    const response = await fetch('/api/ai/health');
    if (!response.ok) {
      return {
        configured: false,
        model: 'gemini-3.5-flash-lite',
        imageModel: 'gemini-3.1-flash-lite-image',
        provider: 'Google Gemini',
      };
    }
    return (await response.json()) as AIHealthStatus & { gatewayConfigured?: boolean };
  } catch {
    return {
      configured: false,
      model: 'gemini-3.5-flash-lite',
      imageModel: 'gemini-3.1-flash-lite-image',
      provider: 'Google Gemini',
    };
  }
}

export function requestGenerateDesign(
  payload: GenerateDesignRequest
): Promise<GenerateDesignResponse> {
  return postAI<GenerateDesignRequest, GenerateDesignResponse>(
    '/api/ai/generate-design',
    payload
  );
}

export function requestGenerateImage(
  payload: GenerateImageRequest
): Promise<GenerateImageResponse> {
  return postAI<GenerateImageRequest, GenerateImageResponse>(
    '/api/ai/generate-image',
    payload
  );
}

export function requestEditDesign(payload: EditDesignRequest): Promise<EditDesignResponse> {
  return postAI<EditDesignRequest, EditDesignResponse>('/api/ai/edit-design', payload);
}

export function requestQualityCheck(
  payload: QualityCheckRequest
): Promise<QualityCheckResponse> {
  return postAI<QualityCheckRequest, QualityCheckResponse>('/api/ai/check-quality', payload);
}

export function requestSmartResize(
  payload: SmartResizeRequest
): Promise<SmartResizeResponse> {
  return postAI<SmartResizeRequest, SmartResizeResponse>('/api/ai/smart-resize', payload);
}

export function requestAIContentWriter(
  payload: AIContentWriterRequest
): Promise<AIContentWriterResponse> {
  return postAI<AIContentWriterRequest, AIContentWriterResponse>(
    '/api/ai/content-writer',
    payload
  );
}

export function requestUploadedDesignCheck(
  payload: UploadDesignCheckRequest
): Promise<UploadDesignCheckResponse> {
  return postAI<UploadDesignCheckRequest, UploadDesignCheckResponse>(
    '/api/ai/check-uploaded-design',
    payload
  );
}

export async function requestBillingCheckoutIntent(params: {
  plan: PaidPlanId;
  billingCycle: Exclude<BillingCycle, 'none'>;
  currency: CurrencyCode;
}): Promise<{ ok: boolean; status: number; code: string; message: string }> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/billing/checkout-intent', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
  return {
    ok: res.ok,
    status: res.status,
    code: data.code || 'PAYMENT_GATEWAY_DISABLED',
    message:
      data.error ||
      'Live billing is disabled until an authorized payment gateway is configured.',
  };
}

export interface AccountDeletionResponse {
  ok: boolean;
  partialFailure: boolean;
  firestoreCleanupComplete: boolean;
  authDeleted: boolean;
  code: string;
  message: string;
  steps?: Array<{ step: string; ok: boolean; deletedCount: number; error?: string }>;
}

export async function requestAccountDeletion(): Promise<AccountDeletionResponse> {
  const authHeaders = await getAuthHeaders({ forceRefresh: true });
  if (!authHeaders.Authorization) {
    return {
      ok: false,
      partialFailure: false,
      firestoreCleanupComplete: false,
      authDeleted: false,
      code: 'AUTH_REQUIRED',
      message: 'Please sign in again before requesting account deletion.',
    };
  }

  try {
    const res = await fetch('/api/account/delete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<AccountDeletionResponse> & {
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      partialFailure: Boolean(data.partialFailure),
      firestoreCleanupComplete: Boolean(data.firestoreCleanupComplete),
      authDeleted: Boolean(data.authDeleted),
      code: data.code || (res.ok ? 'ACCOUNT_DELETED' : 'DELETE_FAILED'),
      message:
        data.message ||
        data.error ||
        `Account deletion request failed with status ${res.status}.`,
      steps: Array.isArray(data.steps) ? data.steps : undefined,
    };
  } catch {
    return {
      ok: false,
      partialFailure: false,
      firestoreCleanupComplete: false,
      authDeleted: false,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the PIXORA STUDIO server to complete account deletion.',
    };
  }
}

export async function fetchAdminMetrics(): Promise<AdminMetricsResponse> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/admin/metrics', {
    method: 'GET',
    headers: authHeaders,
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AdminMetricsResponse> & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load admin metrics (${res.status}).`);
  }
  return data as AdminMetricsResponse;
}

export async function fetchBetaAccessStatus(options?: {
  user?: User | null;
  forceRefresh?: boolean;
}): Promise<BetaAccessStatus> {
  try {
    let authHeaders = await getAuthHeaders({
      user: options?.user,
      forceRefresh: options?.forceRefresh,
    });
    if (!authHeaders.Authorization) {
      return {
        checked: false,
        allowed: false,
        isAdmin: false,
        mode: 'allowlist',
        source: 'none',
      };
    }

    let res = await fetch('/api/beta/access-status', {
      method: 'GET',
      headers: authHeaders,
      cache: 'no-store',
    });

    // Retry once with a force-refreshed Firebase ID token if a stale token returned 401
    if (res.status === 401 && !options?.forceRefresh) {
      const refreshedHeaders = await getAuthHeaders({
        user: options?.user,
        forceRefresh: true,
      });
      if (refreshedHeaders.Authorization && refreshedHeaders.Authorization !== authHeaders.Authorization) {
        authHeaders = refreshedHeaders;
        res = await fetch('/api/beta/access-status', {
          method: 'GET',
          headers: authHeaders,
          cache: 'no-store',
        });
      }
    }

    const data = (await res.json().catch(() => null)) as Partial<BetaAccessStatus> | null;
    if (!res.ok || !data) {
      return {
        checked: true,
        allowed: false,
        isAdmin: false,
        mode: 'allowlist',
        source: 'none',
        reason: 'Unable to verify closed-beta access status right now.',
      };
    }
    return {
      checked: true,
      allowed: Boolean(data.allowed),
      isAdmin: Boolean(data.isAdmin),
      mode: 'allowlist',
      source: data.source ?? 'none',
      verifiedEmail: typeof data.verifiedEmail === 'string' ? data.verifiedEmail : undefined,
      reason: typeof data.reason === 'string' ? data.reason : undefined,
    };
  } catch {
    return {
      checked: true,
      allowed: false,
      isAdmin: false,
      mode: 'allowlist',
      source: 'none',
      reason: 'Could not reach the server to verify closed-beta access.',
    };
  }
}

export async function fetchAdminBetaTesters(): Promise<{
  testers: BetaTesterEntry[];
  firestoreAvailable: boolean;
  notice?: string;
}> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/admin/beta-testers', {
    method: 'GET',
    headers: authHeaders,
  });
  const data = (await res.json().catch(() => ({}))) as {
    testers?: BetaTesterEntry[];
    firestoreAvailable?: boolean;
    notice?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load beta testers (${res.status}).`);
  }
  return {
    testers: Array.isArray(data.testers) ? data.testers : [],
    firestoreAvailable: Boolean(data.firestoreAvailable),
    notice: typeof data.notice === 'string' ? data.notice : undefined,
  };
}

export async function addAdminBetaTester(input: {
  email: string;
  note?: string;
  status?: 'active' | 'revoked';
}): Promise<BetaTesterEntry> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch('/api/admin/beta-testers', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    tester?: BetaTesterEntry;
    error?: string;
  };
  if (!res.ok || !data.tester) {
    throw new Error(data.error || `Failed to add beta tester (${res.status}).`);
  }
  return data.tester;
}

export async function removeAdminBetaTester(entryId: string): Promise<void> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch(`/api/admin/beta-testers/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Failed to remove beta tester (${res.status}).`);
  }
}

export async function reportClientError(params: {
  feature: string;
  errorCode: string;
}): Promise<void> {
  try {
    const authHeaders = await getAuthHeaders();
    if (!authHeaders.Authorization) return;
    await fetch('/api/account/error-report', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({
        feature: params.feature.slice(0, 60),
        errorCode: params.errorCode.slice(0, 60),
      }),
    });
  } catch {
    // Non-blocking error telemetry
  }
}
