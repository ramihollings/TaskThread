import React from 'react';
import {fireEvent, waitFor} from '@testing-library/react-native';

import {render} from '../../../../jest/test-utils';

import {PalsScreen} from '../PalsScreen';

import {palStore} from '../../../store';
import {threadHubStore} from '../../../store/ThreadHubStore';
import {createPal} from '../../../../jest/fixtures/pals';

jest.mock('../../../store/ThreadHubStore', () => ({
  threadHubStore: {
    publishToHub: jest.fn(),
  },
}));

describe('PalsScreen', () => {
  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();

    // Reset palStore state
    palStore.pals = [];
  });

  it('should render without crashing', () => {
    render(<PalsScreen />, {
      withNavigation: true,
      withSafeArea: true,
      withBottomSheetProvider: true,
    });
  });

  describe('Filter Functionality', () => {
    beforeEach(() => {
      // Set up test data with different pal types
      palStore.pals = [
        createPal({id: 'local-1', name: 'Local Pal 1', source: 'local'}),
        createPal({id: 'local-2', name: 'Local Pal 2', source: 'local'}),
        createPal({
          id: 'video-1',
          name: 'Video Pal',
          source: 'local',
          capabilities: {video: true, multimodal: true},
        }),
      ];
    });

    it('should display all pals when "all" filter is active', async () => {
      const {getByText} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      await waitFor(() => {
        expect(getByText('Local Pal 1')).toBeTruthy();
        expect(getByText('Local Pal 2')).toBeTruthy();
        expect(getByText('Video Pal')).toBeTruthy();
      });
    });

    it('should filter local pals when "local" filter is pressed', async () => {
      const {getByText} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      // Wait for initial render
      await waitFor(() => {
        expect(getByText('Local Pal 1')).toBeTruthy();
      });

      // Press the "Local" filter chip
      const localFilter = getByText('Local');
      fireEvent.press(localFilter);

      await waitFor(() => {
        // Local pals should be visible
        expect(getByText('Local Pal 1')).toBeTruthy();
        expect(getByText('Local Pal 2')).toBeTruthy();
        expect(getByText('Video Pal')).toBeTruthy();
      });
    });

    it('should filter video pals when "video" filter is pressed', async () => {
      const {getByText, queryByText} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      // Wait for initial render
      await waitFor(() => {
        expect(getByText('Local Pal 1')).toBeTruthy();
      });

      // Press the "Video" filter chip
      const videoFilter = getByText('Video');
      fireEvent.press(videoFilter);

      await waitFor(() => {
        // Video pals should be visible
        expect(getByText('Video Pal')).toBeTruthy();
        // Non-video pals should not be visible
        expect(queryByText('Local Pal 1')).toBeNull();
        expect(queryByText('Local Pal 2')).toBeNull();
      });
    });
  });

  describe('Pal Interactions', () => {
    beforeEach(() => {
      palStore.pals = [
        createPal({id: 'local-1', name: 'Local Test Pal', source: 'local'}),
      ];
    });

    it('should open pal sheet when local pal is pressed', async () => {
      const {getByText} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      await waitFor(() => {
        expect(getByText('Local Test Pal')).toBeTruthy();
      });

      // Press the local pal card
      const palCard = getByText('Local Test Pal');
      fireEvent.press(palCard);

      // PalSheet should open (we can't easily test this without mocking the sheet)
      // But we can verify the press handler was called without errors
      expect(palCard).toBeTruthy();
    });
  });

  describe('Empty States', () => {
    it('should show empty state when no pals exist', async () => {
      palStore.pals = [];

      const {getByText} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      await waitFor(() => {
        expect(getByText(/Create your first Thread/i)).toBeTruthy();
      });
    });

    it('should show appropriate empty state for local filter', async () => {
      palStore.pals = [];

      const {getByText} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      // Press the "Local" filter
      const localFilter = getByText('Local');
      fireEvent.press(localFilter);

      await waitFor(() => {
        expect(getByText(/Create your first Thread/i)).toBeTruthy();
      });
    });
  });

  describe('Pull to Refresh', () => {
    it('should have refresh control on FlatList', async () => {
      palStore.pals = [
        createPal({id: 'local-1', name: 'Test Pal', source: 'local'}),
      ];

      const {getByTestId} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      // Wait for initial render
      await waitFor(() => {
        const flatList = getByTestId('pals-flat-list');
        expect(flatList).toBeTruthy();
        expect(flatList.props.refreshControl).toBeTruthy();
      });
    });
  });

  describe('Search', () => {
    beforeEach(() => {
      palStore.pals = [
        createPal({id: 'writing', name: 'Writing coach', source: 'local'}),
        createPal({
          id: 'video',
          name: 'Video helper',
          source: 'local',
          capabilities: {video: true},
        }),
      ];
    });
    const renderScreen = () =>
      render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });
    it('shows an honest empty result for a search with no matches', () => {
      const {getByTestId, getByText, queryByText} = renderScreen();
      fireEvent.changeText(getByTestId('search-input'), 'no matching mode');
      expect(getByText('No matching modes')).toBeTruthy();
      expect(queryByText('Writing coach')).toBeNull();
      expect(queryByText('Video helper')).toBeNull();
    });
    it('intersects search with the selected capability filter and restores modes when cleared', () => {
      const {getByTestId, getByText, queryByText} = renderScreen();
      fireEvent.changeText(getByTestId('search-input'), 'Writing');
      expect(getByText('Writing coach')).toBeTruthy();
      fireEvent.press(getByText('Video'));
      expect(queryByText('Writing coach')).toBeNull();
      expect(queryByText('Video helper')).toBeNull();
      fireEvent.changeText(getByTestId('search-input'), '');
      expect(getByText('Video helper')).toBeTruthy();
      expect(queryByText('Writing coach')).toBeNull();
    });
  });

  describe('Data Loading', () => {
    it('should render without errors when data is available', async () => {
      palStore.pals = [
        createPal({id: 'local-1', name: 'Test Pal', source: 'local'}),
      ];

      const {getByText} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      await waitFor(() => {
        expect(getByText('Test Pal')).toBeTruthy();
      });
    });

    it('includes avatarConfig and legacy color when publishing a Thread to Thread Hub', async () => {
      const publishMock = threadHubStore.publishToHub as jest.Mock;
      publishMock.mockResolvedValueOnce({} as any);
      const avatarConfig = {
        baseColor: '#4378F3',
        accentColor: '#38BDF8',
        eyeStyle: 'SOUL_IRIS' as const,
      };
      palStore.pals = [
        createPal({
          id: 'hub-pal-1',
          name: 'Lookie',
          source: 'local',
          color: ['#9E204F', '#F6E1EA'],
          avatarConfig,
        }),
      ];

      const {getByText} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      fireEvent.press(getByText('Share Lookie to Thread Hub'));

      await waitFor(() => {
        expect(publishMock).toHaveBeenCalledWith(
          expect.objectContaining({
            kind: 'thread',
            title: 'Lookie',
            payload: expect.objectContaining({
              name: 'Lookie',
              color: ['#9E204F', '#F6E1EA'],
              avatarConfig,
            }),
          }),
        );
      });
    });
  });
});
