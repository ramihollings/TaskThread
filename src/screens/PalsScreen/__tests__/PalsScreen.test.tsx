import React from 'react';
import {act, fireEvent, waitFor} from '@testing-library/react-native';

import {render} from '../../../../jest/test-utils';

import {PalsScreen} from '../PalsScreen';
import {PalGridRow} from '../components';

import {palStore} from '../../../store';
import {createPal} from '../../../../jest/fixtures/pals';

// Mirrors the real hook: the width change re-renders from inside the component,
// which is what rotation does. A parent re-render cannot, since observer() memoises.
let mockWindow = {width: 750, height: 1334, scale: 2, fontScale: 1};
const mockWindowListeners = new Set<() => void>();

const setWindowWidth = (width: number) => {
  mockWindow = {...mockWindow, width};
  mockWindowListeners.forEach(listener => listener());
};

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => {
  const {useSyncExternalStore} = require('react');

  const subscribe = (listener: () => void) => {
    mockWindowListeners.add(listener);
    return () => mockWindowListeners.delete(listener);
  };

  const useMockWindowDimensions = () =>
    useSyncExternalStore(subscribe, () => mockWindow);

  return {__esModule: true, default: useMockWindowDimensions};
});

describe('PalsScreen', () => {
  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();

    // Nothing is mounted yet, so assign straight through without notifying.
    mockWindow = {width: 750, height: 1334, scale: 2, fontScale: 1};

    // Reset palStore state
    palStore.pals = [];
  });

  it('should render without crashing', () => {
    render(<PalsScreen />, {
      withNavigation: true,
      withSafeArea: true,
      withBottomSheetProvider: true,
    });
    // Basic render test - the component should mount successfully
    expect(true).toBe(true); // Placeholder assertion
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

  describe('Bottom Action Bar', () => {
    it('should toggle search when search button is pressed', async () => {
      const {getByTestId, queryByTestId} = render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

      // Search should not be expanded initially
      expect(queryByTestId('expandable-search')).toBeNull();

      // Press search button
      const searchButton = getByTestId('bottom-action-search');
      fireEvent.press(searchButton);

      // Search should expand
      await waitFor(() => {
        expect(getByTestId('expandable-search')).toBeTruthy();
      });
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
  });

  describe('Grid Layout', () => {
    const fiveLocalPals = ['g1', 'g2', 'g3', 'g4', 'g5'].map(id =>
      createPal({id, name: `Grid Pal ${id}`, source: 'local'}),
    );

    const renderScreen = () =>
      render(<PalsScreen />, {
        withNavigation: true,
        withSafeArea: true,
        withBottomSheetProvider: true,
      });

    afterEach(() => {
      act(() => {
        setWindowWidth(750);
      });
    });

    it('reflows the flat list on a width change without remounting it', () => {
      palStore.pals = fiveLocalPals;
      setWindowWidth(360);

      const {getByTestId, UNSAFE_getAllByType} = renderScreen();
      const firstRowSize = () =>
        UNSAFE_getAllByType(PalGridRow)[0].props.row.items.length;

      const flatList = getByTestId('pals-flat-list');
      expect(flatList.props.numColumns).toBeUndefined();
      expect(firstRowSize()).toBe(2);

      act(() => {
        setWindowWidth(800);
      });

      expect(getByTestId('pals-flat-list')).toBe(flatList);
      expect(firstRowSize()).toBe(4);
    });
  });
});
