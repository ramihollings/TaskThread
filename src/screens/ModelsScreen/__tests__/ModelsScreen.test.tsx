import React from 'react';
import {Alert} from 'react-native';
import {runInAction} from 'mobx';
import {privacyStore} from '../../../store/PrivacyStore';

import * as RNFS from '@dr.pogodin/react-native-fs';
import {pick} from '@react-native-documents/picker';
import {
  fireEvent,
  render as baseRender,
  waitFor,
  act,
} from '../../../../jest/test-utils';

import {ModelsScreen} from '../ModelsScreen';

import {modelStore, uiStore, hfStore} from '../../../store';
import {
  basicModel,
  downloadedModel,
  hfModel1,
  hfModel2,
} from '../../../../jest/fixtures/models';

const render = (ui: React.ReactElement, options: any = {}) =>
  baseRender(ui, {
    withBottomSheetProvider: true,
    withNavigation: true,
    ...options,
  });

jest.useFakeTimers();

describe('ModelsScreen', () => {
  beforeEach(() => {
    //(useTheme as jest.Mock).mockReturnValue(mockTheme);
    jest.clearAllMocks();
  });

  it('keeps inventory and provider management behind Manage models', () => {
    const {queryByTestId, getByText} = render(<ModelsScreen />);
    expect(queryByTestId('model-source-actions')).toBeNull();
    expect(getByText('Assistant settings')).toBeTruthy();
  });

  it('shows a single provider at a time and preserves drafts across back navigation', () => {
    const page = render(<ModelsScreen />);
    expect(page.queryByTestId('hf-fab')).toBeNull();
    expect(page.queryByTestId('provider-key-openai')).toBeNull();
    fireEvent.press(page.getByTestId('openai-setup'));
    expect(page.queryByTestId('plan-card-chatgpt')).toBeNull();
    expect(page.getByTestId('provider-key-openai')).toBeTruthy();
    expect(page.queryByTestId('provider-key-xai')).toBeNull();
    fireEvent.press(page.getByText('Other providers'));
    fireEvent.press(page.getByTestId('choose-provider-custom'));
    fireEvent.changeText(
      page.getByTestId('provider-key-custom'),
      'draft-api-key',
    );
    fireEvent.changeText(
      page.getByTestId('provider-url-custom'),
      'https://localhost.example/v1',
    );
    expect(page.queryByTestId('provider-key-openai')).toBeNull();
    const hidden = page.getByTestId('provider-editor-openai', {
      includeHiddenElements: true,
    });
    expect(hidden.props.accessibilityElementsHidden).toBe(true);
    expect(hidden.props.importantForAccessibility).toBe('no-hide-descendants');
    fireEvent.press(page.getByLabelText('Back to Assistant settings'));
    expect(page.queryByTestId('provider-key-custom')).toBeNull();
    fireEvent.press(page.getByTestId('openai-setup'));
    expect(page.getByTestId('provider-key-custom').props.value).toBe(
      'draft-api-key',
    );
    expect(page.getByTestId('provider-url-custom').props.value).toBe(
      'https://localhost.example/v1',
    );
    expect(page.getAllByTestId(/^provider-editor-/)).toHaveLength(1);
  });

  it('closes provider setup when privacy changes and removes unsaved credentials', () => {
    const page = render(<ModelsScreen />);
    fireEvent.press(page.getByTestId('openai-setup'));
    fireEvent.changeText(
      page.getByTestId('provider-key-openai'),
      'not-a-real-key',
    );
    try {
      act(() =>
        runInAction(() => {
          privacyStore.localOnly = true;
        }),
      );
      expect(page.getByTestId('providers-paused')).toBeTruthy();
      expect(page.queryByTestId('openai-setup')).toBeNull();
      expect(
        page.queryByTestId('provider-key-openai', {
          includeHiddenElements: true,
        }),
      ).toBeNull();
      fireEvent.press(page.getByTestId('show-model-options'));
      expect(page.getByTestId('local-fab')).toBeTruthy();
      expect(page.queryByTestId('remote-fab')).toBeNull();
    } finally {
      act(() =>
        runInAction(() => {
          privacyStore.localOnly = false;
        }),
      );
    }
  });

  it('keeps local setup, suggestions and model inventory separate', () => {
    const page = render(<ModelsScreen />);
    expect(page.queryByTestId('device-picks')).toBeNull();
    fireEvent.press(page.getByTestId('on-device-setup'));
    expect(page.queryByTestId('openai-setup')).toBeNull();
    expect(page.queryByTestId('model-source-actions')).toBeNull();
    fireEvent.press(page.getByTestId('device-picks'));
    expect(page.getByLabelText('Catalog settings')).toBeTruthy();
    expect(page.queryByTestId('catalog-status')).toBeNull();
    fireEvent.press(page.getByLabelText('Back to On this device'));
    expect(page.getByTestId('hf-fab')).toBeTruthy();
    fireEvent.press(page.getByLabelText('Back to Assistant settings'));
    expect(page.getByTestId('openai-setup')).toBeTruthy();
  });

  it('renders correctly', async () => {
    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));
    expect(getByTestId('flat-list')).toBeTruthy();
    expect(getByTestId('model-source-actions')).toBeTruthy();
  });

  it('refreshes models on pull-to-refresh', async () => {
    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));

    const flatList = getByTestId('flat-list');
    const refreshControl = flatList.props.refreshControl;
    await act(async () => {
      refreshControl.props.onRefresh();
    });

    expect(modelStore.refreshDownloadStatuses).toHaveBeenCalled();
  });

  it('opens live Hugging Face search without expanding model management', async () => {
    const {getByTestId, getByText, queryByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('on-device-setup'));
    expect(getByText('Browse Hugging Face')).toBeTruthy();
    expect(queryByTestId('model-source-actions')).toBeNull();

    fireEvent.press(getByTestId('hf-fab'));
    expect(getByTestId('hf-model-search-view')).toBeTruthy();
    fireEvent.press(getByText('Qwen3-0.6B'));
    await act(async () => jest.advanceTimersByTime(500));
    expect(hfStore.setSearchQuery).toHaveBeenLastCalledWith(
      'bartowski/Qwen_Qwen3-0.6B-GGUF',
    );
    expect(hfStore.fetchModels).toHaveBeenCalled();
  });

  it('adds a local model when the Import local file is pressed', async () => {
    (pick as jest.Mock).mockResolvedValue([
      {
        uri: '/mock/file/path',
        name: 'mockModelFile.bin',
      },
    ]);

    // Mock RNFS.exists to return false for the destination path so no alert is shown
    (RNFS.exists as jest.Mock).mockImplementation(async (path: string) => {
      if (path.includes('/path/to/documents/models/local/mockModelFile.bin')) {
        return false; // File doesn't exist, so no alert will be shown
      }
      return true; // Other paths exist by default
    });

    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));

    // Wait for the FAB group to open and its children to be accessible
    await waitFor(() => {
      const localFab = getByTestId('local-fab', {includeHiddenElements: true});
      expect(localFab).toBeTruthy();
    });
    const addLocalModelButton = getByTestId('local-fab', {
      includeHiddenElements: true,
    });

    await act(async () => {
      if (addLocalModelButton) {
        fireEvent.press(addLocalModelButton);
      }
    });

    await waitFor(() => {
      expect(pick).toHaveBeenCalled();
      expect(RNFS.copyFile).toHaveBeenCalledWith(
        '/mock/file/path',
        '/path/to/documents/models/local/mockModelFile.bin',
      );
      expect(modelStore.addLocalModel).toHaveBeenCalledWith(
        '/path/to/documents/models/local/mockModelFile.bin',
      );
    });
  });

  it('shows a confirmation alert if file already exists and replaces it', async () => {
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    (pick as jest.Mock).mockResolvedValue([
      {
        uri: '/mock/file/path',
        name: 'mockModelFile.bin',
      },
    ]);

    jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons![0].onPress!();
    });

    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));

    // Wait for the FAB group to open and its children to be accessible
    await waitFor(() => {
      const localFab = getByTestId('local-fab', {includeHiddenElements: true});
      expect(localFab).toBeTruthy();
    });
    const addLocalModelButton = getByTestId('local-fab', {
      includeHiddenElements: true,
    });

    await act(async () => {
      fireEvent.press(addLocalModelButton);
    });

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalled();
      expect(RNFS.unlink).toHaveBeenCalledWith(
        '/path/to/documents/models/local/mockModelFile.bin',
      );
      expect(modelStore.removeModelByFullPath).toHaveBeenCalledWith(
        '/path/to/documents/models/local/mockModelFile.bin',
      );
      expect(RNFS.copyFile).toHaveBeenCalled();
      expect(modelStore.addLocalModel).toHaveBeenCalled();
    });
  });

  it('does not replace or copy the file when user cancels the action', async () => {
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    (pick as jest.Mock).mockResolvedValue([
      {
        uri: '/mock/file/path',
        name: 'mockModelFile.bin',
      },
    ]);

    jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      // pressing "Cancel"
      buttons![2].onPress!();
    });

    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));

    // Wait for the FAB group to open and its children to be accessible
    await waitFor(() => {
      const localFab = getByTestId('local-fab', {includeHiddenElements: true});
      expect(localFab).toBeTruthy();
    });
    const addLocalModelButton = getByTestId('local-fab', {
      includeHiddenElements: true,
    });

    await act(async () => {
      fireEvent.press(addLocalModelButton);
    });

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalled();
      expect(RNFS.unlink).not.toHaveBeenCalled(); // File should not be unlinked (deleted)
      expect(RNFS.copyFile).not.toHaveBeenCalled(); // File should not be copied
      expect(modelStore.addLocalModel).not.toHaveBeenCalled(); // Model should not be added
    });
  });

  it('keeps both files when user chooses to keep both', async () => {
    (RNFS.exists as jest.Mock).mockResolvedValueOnce(true); // File already exists
    (pick as jest.Mock).mockResolvedValue([
      {
        uri: '/mock/file/path',
        name: 'mockModelFile.bin',
      },
    ]);

    jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      // pressing "Keep Both"
      buttons![1].onPress!();
    });

    let counter = 1;
    (RNFS.exists as jest.Mock).mockImplementation(async path => {
      if (path.includes(`mockModelFile_${counter}.bin`)) {
        return false; // Ensure new file doesn't exist
      }
      return true; // Original file exists
    });

    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));

    // Wait for the FAB group to open and its children to be accessible
    await waitFor(() => {
      const localFab = getByTestId('local-fab', {includeHiddenElements: true});
      expect(localFab).toBeTruthy();
    });
    const addLocalModelButton = getByTestId('local-fab', {
      includeHiddenElements: true,
    });

    await act(async () => {
      fireEvent.press(addLocalModelButton);
    });

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalled();
      expect(RNFS.unlink).not.toHaveBeenCalled(); // Original file should not be deleted
      expect(RNFS.copyFile).toHaveBeenCalledWith(
        '/mock/file/path',
        `/path/to/documents/models/local/mockModelFile_${counter}.bin`,
      );
      expect(modelStore.addLocalModel).toHaveBeenCalledWith(
        `/path/to/documents/models/local/mockModelFile_${counter}.bin`,
      );
    });
  });

  it('shows a copying snackbar while file is being copied', async () => {
    let resolveCopy!: () => void;
    (RNFS.copyFile as jest.Mock).mockImplementation(
      () =>
        new Promise<void>(resolve => {
          resolveCopy = resolve;
        }),
    );
    (RNFS.exists as jest.Mock).mockImplementation(async (path: string) => {
      if (path.includes('models/local')) {
        return false;
      }
      return true;
    });
    (pick as jest.Mock).mockResolvedValue([
      {uri: '/mock/file/path', name: 'mockModelFile.bin'},
    ]);

    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));

    // Open FAB, press local
    await waitFor(() => {
      expect(
        getByTestId('local-fab', {includeHiddenElements: true}),
      ).toBeTruthy();
    });
    await act(async () => {
      fireEvent.press(getByTestId('local-fab', {includeHiddenElements: true}));
    });

    // Snackbar should be visible while copy is pending
    await waitFor(() => {
      expect(getByTestId('copy-model-snackbar')).toBeTruthy();
    });

    // Resolve the copy
    await act(async () => {
      resolveCopy();
    });
  });

  it('shows an error alert when copy fails', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    (RNFS.copyFile as jest.Mock).mockRejectedValue(new Error('Disk full'));
    (RNFS.exists as jest.Mock).mockImplementation(async (path: string) => {
      if (path.includes('models/local')) {
        return false;
      }
      return true;
    });
    (pick as jest.Mock).mockResolvedValue([
      {uri: '/mock/file/path', name: 'mockModelFile.bin'},
    ]);

    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));

    await waitFor(() => {
      expect(
        getByTestId('local-fab', {includeHiddenElements: true}),
      ).toBeTruthy();
    });
    await act(async () => {
      fireEvent.press(getByTestId('local-fab', {includeHiddenElements: true}));
    });

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(expect.any(String), 'Disk full');
    });
  });

  it('prevents double-tap by ignoring second add while copy is in progress', async () => {
    // First call: copy never resolves so isCopyingModel stays true
    (RNFS.copyFile as jest.Mock).mockImplementation(
      () => new Promise<void>(() => {}),
    );
    (RNFS.exists as jest.Mock).mockImplementation(async (path: string) => {
      if (path.includes('models/local')) {
        return false;
      }
      return true;
    });
    (pick as jest.Mock).mockResolvedValue([
      {uri: '/mock/file/path', name: 'mockModelFile.bin'},
    ]);

    const {getByTestId} = render(<ModelsScreen />);
    fireEvent.press(getByTestId('show-model-options'));

    await waitFor(() => {
      expect(
        getByTestId('local-fab', {includeHiddenElements: true}),
      ).toBeTruthy();
    });
    await act(async () => {
      fireEvent.press(getByTestId('local-fab', {includeHiddenElements: true}));
    });

    // Verify first copy started
    await waitFor(() => {
      expect(pick).toHaveBeenCalledTimes(1);
    });

    // Reset pick mock to detect if it gets called again
    (pick as jest.Mock).mockClear();

    // Try to press local FAB again while copy is in progress
    await waitFor(() => {
      expect(
        getByTestId('local-fab', {includeHiddenElements: true}),
      ).toBeTruthy();
    });
    await act(async () => {
      fireEvent.press(getByTestId('local-fab', {includeHiddenElements: true}));
    });

    // pick should NOT have been called again — the early return guard blocks it
    expect(pick).not.toHaveBeenCalled();
  });

  // Add tests for model filtering and grouping
  describe('Model filtering and grouping', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      // Set up mock models
      modelStore.models = [downloadedModel, basicModel, hfModel1, hfModel2];
    });

    it('should filter downloaded models when downloaded filter is active', async () => {
      uiStore.pageStates.modelsScreen.filters = ['downloaded'];

      const {getByText, queryByText} = render(<ModelsScreen />);
      fireEvent.press(getByText('Manage models'));

      await waitFor(() => {
        expect(getByText('downloaded model')).toBeTruthy();
        expect(queryByText('basic model')).toBeNull();
      });
    });

    it('should filter HF models when HF filter is active', async () => {
      uiStore.pageStates.modelsScreen.filters = ['hf'];

      const {getByText, queryByText, getAllByText} = render(<ModelsScreen />);
      fireEvent.press(getByText('Manage models'));

      // Open the Available to Download group, since hf mocked models are not downloaded.
      const button = getByText('Available to Download');
      fireEvent.press(button);

      await waitFor(() => {
        // Use getAllByText to get all instances and check the first one exists
        const modelNames = getAllByText('hf-model-name-1');
        expect(modelNames.length).toBeGreaterThan(0);
        expect(queryByText('basic model')).toBeNull();
      });
    });

    it('should group models by type when grouped filter is active', async () => {
      uiStore.pageStates.modelsScreen.filters = ['grouped'];

      const {getByText} = render(<ModelsScreen />);
      fireEvent.press(getByText('Manage models'));

      await waitFor(() => {
        expect(getByText('Test Model Type')).toBeTruthy();
      });
    });

    it('should group models into ready-to-use and available-to-download when not grouped', async () => {
      uiStore.pageStates.modelsScreen.filters = [];

      const {getByText} = render(<ModelsScreen />);
      fireEvent.press(getByText('Manage models'));

      await waitFor(() => {
        expect(getByText('Ready to Use')).toBeTruthy();
        expect(getByText('Available to Download')).toBeTruthy();
      });
    });

    it('should handle group expansion and collapse', async () => {
      uiStore.pageStates.modelsScreen.filters = [];

      const {getByText, queryByText} = render(<ModelsScreen />);
      fireEvent.press(getByText('Manage models'));

      // Not downloaded model should not be visible
      await waitFor(() => {
        expect(queryByText('basic model')).toBeNull();
      });

      const availableGroup = getByText('Available to Download');
      fireEvent.press(availableGroup);

      // Not downloaded model should be visible after expanding the group
      await waitFor(() => {
        expect(getByText('basic model')).toBeTruthy();
      });
    });
  });
});
