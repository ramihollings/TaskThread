import React from 'react';
import {fireEvent, render} from '@testing-library/react-native';
import {DownloadBanner} from '../DownloadBanner';

const mockNavigate = jest.fn();
const mockCancel = jest.fn();
const mockDismiss = jest.fn();
const mockDismissed = new Set<string>();
const mockDownloads = [
  {
    modelId: 'hidden',
    model: {name: 'Hidden model'},
    progress: 8,
    bytesTotal: 0,
    etaLabel: '',
  },
  {
    modelId: 'visible',
    model: {name: 'Visible model'},
    progress: 32,
    bytesTotal: 0,
    etaLabel: '2 min',
  },
];
jest.mock('../../../store', () => ({
  modelStore: {
    get activeDownloads() {
      return mockDownloads;
    },
    cancelDownload: (id: string) => mockCancel(id),
  },
  palStore: {pals: []},
  uiStore: {
    isDownloadBannerDismissed: (id: string) => mockDismissed.has(id),
    dismissDownloadBanner: (id: string) => mockDismiss(id),
  },
}));
jest.mock('../../../hooks', () => ({
  useTheme: () =>
    require('../../../../jest/fixtures/theme').themeFixtures.lightTheme,
}));
jest.mock('../../ThreadAvatar', () => ({
  ThreadAvatar: require('react-native').View,
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: mockNavigate}),
}));

describe('download activity shelf actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDismissed.clear();
    mockDismissed.add('hidden');
  });
  it('opens management and applies stop/dismiss to the visible download', () => {
    const view = render(<DownloadBanner />);
    expect(view.getByRole('progressbar').props.accessibilityValue.now).toBe(32);
    fireEvent.press(view.getByTestId('download-banner'));
    expect(mockNavigate).toHaveBeenCalledWith('Models');
    fireEvent.press(view.getByTestId('download-banner-stop'));
    expect(mockCancel).toHaveBeenCalledWith('visible');
    fireEvent.press(view.getByTestId('download-banner-dismiss'));
    expect(mockDismiss).toHaveBeenCalledWith('visible');
  });
  it('leaves no shelf behind when every download has been dismissed', () => {
    mockDismissed.add('visible');
    expect(
      render(<DownloadBanner />).queryByTestId('download-banner'),
    ).toBeNull();
  });
});
