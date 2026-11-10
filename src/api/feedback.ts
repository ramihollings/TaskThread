/**
 * Feedback / report submission — M1 server-free stub.
 *
 * The original implementation POSTed feedback, content reports, and
 * model-load error reports to NovaMind's proprietary Firebase Functions
 * backend (with Firebase App Check attestation). That backend is gone in
 * the server-free fork, so these functions are local no-ops that log and
 * resolve. Call sites (AboutScreen feedback form, content reports, error
 * reports) keep working without network calls.
 *
 * If the fork ever gets its own feedback endpoint, re-implement here.
 */

export type ContentReportData = {
  category: string;
  description: string;
  includeModelInfo: boolean;
  modelId?: string;
  modelOid?: string;
  appFeedbackId: string;
  isContentReport: true;
};

export type ModelLoadErrorReportData = {
  reportType: 'model-load-error';
  version: 1; // Schema version for future compatibility
  appFeedbackId: string;
  // Error details
  errorMessage: string;
  // Model info (user can opt out)
  modelInfo?: {
    name?: string;
    id?: string;
    url?: string;
    size?: number;
  };
  // Context init parameters - passed as-is from llama.rn ContextParams
  contextParams?: Record<string, unknown>;
  // Device info (user can opt out)
  deviceInfo?: {
    model?: string;
    systemName?: string;
    systemVersion?: string;
    totalMemory?: number;
    cpuArch?: string[];
    isEmulator?: boolean;
  };
  // User feedback
  additionalInfo?: string;
};

type FeedbackData = {
  useCase: string;
  featureRequests: string;
  generalFeedback: string;
  usageFrequency: string;
  appFeedbackId: string;
};

function serverFreeStub(
  what: string,
  data: unknown,
): Promise<{message: string}> {
  // Server-free fork: no backend to receive this. Log locally and resolve
  // so the UI flows (success alerts, etc.) behave as before.
  console.log(`[server-free] ${what} not sent (no backend):`, data);
  return Promise.resolve({message: 'ok'});
}

/**
 * Submits content report data — server-free stub (no-op).
 */
export async function submitContentReport(
  reportData: Omit<ContentReportData, 'appFeedbackId'>,
): Promise<{message: string}> {
  return serverFreeStub('content report', reportData);
}

/**
 * Submits feedback data — server-free stub (no-op).
 */
export async function submitFeedback(
  feedbackData: Omit<FeedbackData, 'appFeedbackId'>,
): Promise<{message: string}> {
  return serverFreeStub('feedback', feedbackData);
}

/**
 * Submits model load error report — server-free stub (no-op).
 */
export async function submitModelLoadErrorReport(
  reportData: Omit<ModelLoadErrorReportData, 'appFeedbackId'>,
): Promise<{message: string}> {
  return serverFreeStub('model load error report', reportData);
}
