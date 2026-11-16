import {
  assertContentNetworkAllowed,
  ContentNetworkBlockedError,
  withContentRequest,
} from '../services/privacy/contentPolicy';
import {publicLegal} from '../config/publicLegal';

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

type ReportKind = 'feedback' | 'content' | 'model-load-error';
type ReceiverConfig = {
  endpoint?: string;
  allowedOrigins: string[];
  timeoutMs?: number;
};
type Fetcher = (
  url: string,
  init: RequestInit,
) => Promise<{ok: boolean; status: number; text(): Promise<string>}>;
const failure =
  'Delivery not confirmed. Your form is still available; retry or contact editor@mr.technology.';

function validatedData(kind: ReportKind, input: Record<string, unknown>) {
  const result: Record<string, unknown> = {};
  const fields =
    kind === 'feedback'
      ? ['useCase', 'featureRequests', 'generalFeedback', 'usageFrequency']
      : kind === 'content'
        ? [
            'category',
            'description',
            'includeModelInfo',
            'isContentReport',
            ...(input.includeModelInfo === true ? ['modelId', 'modelOid'] : []),
          ]
        : [
            'reportType',
            'version',
            'errorMessage',
            'modelInfo',
            'contextParams',
            'deviceInfo',
            'additionalInfo',
          ];
  const check = (value: unknown, depth = 0): void => {
    if (depth > 5) {
      throw new Error('Report fields are invalid or too large.');
    }
    if (typeof value === 'string' && value.length <= 4000) {
      return;
    }
    if (
      value === undefined ||
      value === null ||
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))
    ) {
      return;
    }
    if (typeof value === 'object' && Object.keys(value).length <= 100) {
      Object.values(value).forEach(v => check(v, depth + 1));
      return;
    }
    throw new Error('Report fields are invalid or too large.');
  };
  fields.forEach(key => {
    check(input[key]);
    if (input[key] !== undefined) {
      result[key] = input[key];
    }
  });
  const stringFields =
    kind === 'feedback'
      ? ['useCase', 'featureRequests', 'generalFeedback', 'usageFrequency']
      : kind === 'content'
        ? ['category', 'description', 'modelId', 'modelOid']
        : ['reportType', 'errorMessage', 'additionalInfo'];
  if (
    stringFields.some(
      key => result[key] !== undefined && typeof result[key] !== 'string',
    )
  ) {
    throw new Error('Report fields are invalid.');
  }
  if (
    kind === 'model-load-error' &&
    ['modelInfo', 'contextParams', 'deviceInfo'].some(
      key =>
        result[key] !== undefined &&
        (!result[key] ||
          typeof result[key] !== 'object' ||
          Array.isArray(result[key])),
    )
  ) {
    throw new Error('Report fields are invalid.');
  }
  if (
    kind === 'feedback' &&
    !['useCase', 'featureRequests', 'generalFeedback'].some(
      key => typeof result[key] === 'string' && (result[key] as string).trim(),
    )
  ) {
    throw new Error('Report fields are invalid.');
  }
  if (
    kind === 'content' &&
    (!['hate', 'sexual', 'selfHarm', 'violence', 'other'].includes(
      String(result.category),
    ) ||
      typeof result.description !== 'string' ||
      !result.description.trim() ||
      typeof result.includeModelInfo !== 'boolean' ||
      result.isContentReport !== true)
  ) {
    throw new Error('Report fields are invalid.');
  }
  if (
    kind === 'model-load-error' &&
    (result.reportType !== kind ||
      result.version !== 1 ||
      typeof result.errorMessage !== 'string')
  ) {
    throw new Error('Report fields are invalid.');
  }
  return result;
}

export function createReportAdapter(
  config: ReceiverConfig,
  fetcher: Fetcher = fetch,
) {
  return async (
    kind: ReportKind,
    input: Record<string, unknown>,
  ): Promise<{message: string; receiptId: string}> => {
    if (!config.endpoint) {
      throw new Error(
        'Reporting is not configured. Nothing was sent. Contact editor@mr.technology or try again later.',
      );
    }
    let url: URL;
    try {
      url = new URL(config.endpoint);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.hash ||
        !config.allowedOrigins.includes(url.origin)
      ) {
        throw new Error();
      }
    } catch {
      throw new Error('Reporting configuration is invalid. Nothing was sent.');
    }
    assertContentNetworkAllowed('Sending a report');
    const body = JSON.stringify({
      version: 1,
      kind,
      data: validatedData(kind, input),
    });
    if (body.length > 24000) {
      throw new Error('Report fields are invalid or too large.');
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const delivery = async () => {
        const response = await withContentRequest(
          'Sending a report',
          signal =>
            fetcher(url.href, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body,
              signal,
              redirect: 'error',
              credentials: 'omit',
            }),
          controller.signal,
        );
        if (!response.ok) {
          throw new Error(failure);
        }
        const text = await response.text();
        if (text.length > 4096) {
          throw new Error(failure);
        }
        const receipt = JSON.parse(text);
        if (
          receipt.accepted !== true ||
          typeof receipt.receiptId !== 'string' ||
          !/^[A-Za-z0-9_-]{1,128}$/.test(receipt.receiptId)
        ) {
          throw new Error(failure);
        }
        return {message: 'accepted', receiptId: receipt.receiptId};
      };
      return await Promise.race([
        delivery(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => {
              controller.abort();
              reject(
                new Error(
                  'Delivery timed out. Delivery is unconfirmed; retry or contact editor@mr.technology.',
                ),
              );
            },
            Math.max(1, Math.min(config.timeoutMs ?? 15000, 30000)),
          );
        }),
      ]);
    } catch (error) {
      if (error instanceof ContentNetworkBlockedError) {
        throw error;
      }
      if (
        error instanceof Error &&
        error.message.startsWith('Delivery timed out.')
      ) {
        throw error;
      }
      throw new Error(failure);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  };
}

export function submitContentReport(
  data: Omit<ContentReportData, 'appFeedbackId'>,
) {
  return createReportAdapter(publicLegal.reporting)('content', data);
}
export function submitFeedback(data: Omit<FeedbackData, 'appFeedbackId'>) {
  return createReportAdapter(publicLegal.reporting)('feedback', data);
}
export function submitModelLoadErrorReport(
  data: Omit<ModelLoadErrorReportData, 'appFeedbackId'>,
) {
  return createReportAdapter(publicLegal.reporting)('model-load-error', data);
}
