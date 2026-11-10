import axios from 'axios';
import {
  submitFeedback,
  submitContentReport,
  submitModelLoadErrorReport,
} from '../feedback';

// M1: server-free fork. The feedback/report functions are local stubs —
// they must resolve without any network call (the proprietary Firebase
// Functions backend and App Check attestation were removed).
jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('feedback API (server-free stubs)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('submitFeedback resolves without a network call', async () => {
    const result = await submitFeedback({
      useCase: 'testing',
      featureRequests: 'none',
      generalFeedback: 'great',
      usageFrequency: 'daily',
    });

    expect(result).toEqual({message: 'ok'});
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('submitContentReport resolves without a network call', async () => {
    const result = await submitContentReport({
      category: 'spam',
      description: 'test report',
      includeModelInfo: false,
      isContentReport: true,
    });

    expect(result).toEqual({message: 'ok'});
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('submitModelLoadErrorReport resolves without a network call', async () => {
    const result = await submitModelLoadErrorReport({
      reportType: 'model-load-error',
      version: 1,
      errorMessage: 'test error',
    });

    expect(result).toEqual({message: 'ok'});
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});
