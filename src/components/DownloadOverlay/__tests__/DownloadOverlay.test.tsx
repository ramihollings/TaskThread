import React from 'react';
import {AccessibilityInfo} from 'react-native';
import {observable, runInAction} from 'mobx';

import {render} from '../../../../jest/test-utils';

const mockState = observable({
  activeDownloads: [] as any[],
  models: [] as any[],
  downloadError: null as any,
});

jest.mock('../../../store', () => ({
  get modelStore() {
    return mockState;
  },
  palStore: {pals: []},
  uiStore: {
    isDownloadBannerDismissed: jest.fn(() => false),
    clearDownloadBannerDismissal: jest.fn(),
  },
}));

jest.mock('../DownloadBanner', () => ({
  DownloadBanner: () => null,
}));

import {DownloadOverlay} from '../DownloadOverlay';

const makeDownload = (id: string, name: string, progress: number) => ({
  modelId: id,
  model: {id, name, isDownloaded: false},
  progress,
  bytesDownloaded: progress * 1000,
  bytesTotal: 100000,
  speedLabel: '5 MB/s',
  etaLabel: '10s left',
});

describe('DownloadOverlay', () => {
  let announceSpy: jest.SpyInstance;

  beforeEach(() => {
    announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(jest.fn());
    runInAction(() => {
      mockState.activeDownloads = [];
      mockState.models = [];
      mockState.downloadError = null;
    });
  });

  afterEach(() => {
    announceSpy.mockRestore();
  });

  it('announces start, 25%, 50%, 75%, and completion milestones without flooding on intermediate ticks', () => {
    render(<DownloadOverlay />);

    runInAction(() => {
      mockState.activeDownloads = [makeDownload('m1', 'Llama 3', 5)];
    });
    expect(announceSpy).toHaveBeenCalledWith('Llama 3 download started');

    // Intermediate ticks before 25% should stay silent
    runInAction(() => {
      mockState.activeDownloads = [makeDownload('m1', 'Llama 3', 12)];
    });
    runInAction(() => {
      mockState.activeDownloads = [makeDownload('m1', 'Llama 3', 24)];
    });
    expect(announceSpy).toHaveBeenCalledTimes(1);

    // 25%, 50%, 75% milestones
    runInAction(() => {
      mockState.activeDownloads = [makeDownload('m1', 'Llama 3', 25)];
    });
    expect(announceSpy).toHaveBeenLastCalledWith('Llama 3 25% downloaded');

    runInAction(() => {
      mockState.activeDownloads = [makeDownload('m1', 'Llama 3', 52)];
    });
    expect(announceSpy).toHaveBeenLastCalledWith('Llama 3 50% downloaded');

    runInAction(() => {
      mockState.activeDownloads = [makeDownload('m1', 'Llama 3', 77)];
    });
    expect(announceSpy).toHaveBeenLastCalledWith('Llama 3 75% downloaded');

    // Completion
    runInAction(() => {
      mockState.models = [{id: 'm1', name: 'Llama 3', isDownloaded: true}];
      mockState.activeDownloads = [];
    });
    expect(announceSpy).toHaveBeenLastCalledWith('Llama 3 download complete');
    expect(announceSpy).toHaveBeenCalledTimes(5);
  });

  it('announces cancellation when a download disappears without completing or failing', () => {
    render(<DownloadOverlay />);

    runInAction(() => {
      mockState.activeDownloads = [makeDownload('m2', 'Gemma', 10)];
    });
    runInAction(() => {
      mockState.models = [{id: 'm2', name: 'Gemma', isDownloaded: false}];
      mockState.activeDownloads = [];
    });

    expect(announceSpy).toHaveBeenLastCalledWith('Gemma download cancelled');
  });

  it('announces failure when downloadError matches the disappearing model', () => {
    render(<DownloadOverlay />);

    runInAction(() => {
      mockState.activeDownloads = [makeDownload('m3', 'Qwen', 40)];
    });
    runInAction(() => {
      mockState.downloadError = {
        code: 'network',
        message: 'Failed',
        severity: 'error',
        recoverable: true,
        metadata: {modelId: 'm3'},
      };
      mockState.activeDownloads = [];
    });

    expect(announceSpy).toHaveBeenLastCalledWith('Qwen download failed');
  });
});
