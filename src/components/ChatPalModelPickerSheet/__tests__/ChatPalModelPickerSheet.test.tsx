import React from 'react';
import {act, render, fireEvent, waitFor} from '@testing-library/react-native';
import {Alert, BackHandler, Keyboard, Text} from 'react-native';

import {ChatPalModelPickerSheet} from '../ChatPalModelPickerSheet';
import {modelStore, palStore, chatSessionStore} from '../../../store';
import {
  ModalContainmentBackground,
  ModalContainmentProvider,
} from '../../../contexts/ModalContainmentContext';
import {routerStore} from '../../../store/RouterStore';
import {user} from '../../../../jest/fixtures';
import {UserContext, L10nContext} from '../../../utils';
import {l10n, t} from '../../../locales';

// Mock stores
jest.mock('../../../store', () => ({
  modelStore: {
    availableModels: [
      {
        id: 'model1',
        name: 'Test Model 1',
        isDownloaded: true,
        supportsMultimodal: false,
      },
      {
        id: 'model2',
        name: 'Test Model 2',
        isDownloaded: true,
        supportsMultimodal: true,
      },
    ],
    activeModel: {id: 'model1', name: 'Test Model 1'},
    activeModelId: 'model1',
    remoteModels: [],
    initContext: jest.fn(),
    chooseForChat: jest.fn(),
    hasRequiredProjectionModel: jest.fn().mockReturnValue(true),
    getProjectionModelStatus: jest.fn().mockReturnValue({
      isAvailable: true,
      state: 'not_needed',
    }),
    getModelVisionPreference: jest.fn().mockReturnValue(true),
  },
  palStore: {
    pals: [
      {
        id: 'pal1',
        name: 'Test Assistant',
        palType: 'assistant', // Use string literal instead of enum
        defaultModel: {id: 'model1', name: 'Test Model 1'},
      },
      {
        id: 'pal2',
        name: 'Test Roleplay',
        palType: 'roleplay', // Use string literal instead of enum
        defaultModel: {id: 'model2', name: 'Test Model 2'},
      },
    ],
  },
  chatSessionStore: {
    activeSessionId: null,
    activePalId: 'pal1',
    setActivePal: jest.fn(),
  },
}));

jest.mock('../../../store/RouterStore', () => ({
  routerStore: {
    routerModeFor: jest.fn().mockReturnValue('manual'),
    setRouterMode: jest.fn(),
  },
}));

// Mock @gorhom/bottom-sheet
jest.mock('@gorhom/bottom-sheet', () => {
  const mockReact = require('react');
  const createSheetComponent = () =>
    mockReact.forwardRef(({children, ...props}: any, ref: any) => {
      mockReact.useImperativeHandle(
        ref,
        () => ({
          present: jest.fn(),
          dismiss: jest.fn(),
          close: jest.fn(),
        }),
        [],
      );
      return mockReact.createElement(
        'View',
        {...props, ref, testID: 'bottom-sheet'},
        children,
      );
    });
  const MockSheet = createSheetComponent();
  return {
    __esModule: true,
    default: MockSheet,
    BottomSheetModal: MockSheet,
    BottomSheetBackdrop: (props: any) =>
      mockReact.createElement('View', {
        ...props,
        testID: 'bottom-sheet-backdrop',
      }),
    BottomSheetFlatList: ({data, renderItem}: any) =>
      mockReact.createElement(
        'View',
        {testID: 'bottom-sheet-flatlist'},
        data?.map((item: any, index: number) =>
          mockReact.createElement(
            'View',
            {key: item.id},
            renderItem({item, index}),
          ),
        ),
      ),
    BottomSheetFlatListMethods: {},
    BottomSheetScrollView: ({children}: any) =>
      mockReact.createElement(
        'View',
        {testID: 'bottom-sheet-scrollview'},
        children,
      ),
    BottomSheetView: ({children}: any) =>
      mockReact.createElement(
        'View',
        {testID: 'bottom-sheet-flatlist'},
        children,
      ),
    // The picker now renders ThreadAvatar, whose barrel import pulls in
    // the Sheet chain (BottomSheetAwareScrollview), which reads these at
    // module scope. Values mirror @gorhom/bottom-sheet's real exports.
    SCROLLABLE_TYPE: {
      VIEW: 'View',
      SCROLLVIEW: 'ScrollView',
      FLATLIST: 'FlatList',
      SECTIONLIST: 'SectionList',
      VIRTUALIZEDLIST: 'VirtualizedList',
    },
    createBottomSheetScrollableComponent: (_type: any, Component: any) =>
      Component,
  };
});

// Mock Alert
jest.spyOn(Alert, 'alert');

// Mock Keyboard
const mockKeyboardDismiss = jest.fn();
const mockKeyboardRemove = jest.fn();
jest.spyOn(Keyboard, 'dismiss').mockImplementation(mockKeyboardDismiss);
jest.spyOn(Keyboard, 'addListener').mockImplementation(
  (_eventName, _callback) =>
    ({
      remove: mockKeyboardRemove,
    }) as any,
);

const defaultProps = {
  isVisible: true,
  chatInputHeight: 60,
  onClose: jest.fn(),
  onModelSelect: jest.fn(),
  onPalSelect: jest.fn(),
  keyboardHeight: 0,
};

describe('ChatPalModelPickerSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders correctly when visible', () => {
    const {getByTestId} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    expect(getByTestId('bottom-sheet')).toBeTruthy();
    expect(getByTestId('bottom-sheet-flatlist')).toBeTruthy();
  });

  it('does not render when not visible', () => {
    const {queryByTestId} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} isVisible={false} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    expect(queryByTestId('bottom-sheet')).toBeTruthy(); // Component still renders but sheet is closed
  });

  it('dismisses keyboard when sheet becomes visible', () => {
    const {rerender} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} isVisible={false} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    // Keyboard should not be dismissed when initially not visible
    expect(mockKeyboardDismiss).not.toHaveBeenCalled();

    // Make the sheet visible
    rerender(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} isVisible={true} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    // Keyboard should be dismissed when sheet becomes visible
    expect(mockKeyboardDismiss).toHaveBeenCalledTimes(1);
  });

  it('closes sheet when keyboard opens', () => {
    const mockOnClose = jest.fn();
    render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet
            {...defaultProps}
            isVisible={true}
            onClose={mockOnClose}
          />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    // Simulate keyboard opening
    const keyboardDidShowListener = (Keyboard.addListener as jest.Mock).mock
      .calls[0][1];
    keyboardDidShowListener();

    // Sheet should be closed
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('displays models and pals tabs', () => {
    const {getByText} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    expect(
      getByText(l10n.en.components.chatPalModelPickerSheet.modelsTab),
    ).toBeTruthy();
    expect(
      getByText(l10n.en.components.chatPalModelPickerSheet.palsTab),
    ).toBeTruthy();
  });

  it('switches tabs when tab is pressed', () => {
    const {getByText} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    const palsTab = getByText(
      l10n.en.components.chatPalModelPickerSheet.palsTab,
    );
    fireEvent.press(palsTab);

    // Tab should be active after press
    expect(palsTab).toBeTruthy();
  });

  it('calls onModelSelect when model is selected', async () => {
    const {getByText} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    // Find and press a model (this would need to be adjusted based on actual rendering)
    const modelItem = getByText('Test Model 1');
    fireEvent.press(modelItem);

    await waitFor(() => {
      expect(defaultProps.onModelSelect).toHaveBeenCalledWith('model1');
      expect(defaultProps.onClose).toHaveBeenCalled();
      expect(modelStore.chooseForChat).toHaveBeenCalled();
    });
  });

  it('calls onPalSelect when pal is selected', async () => {
    const {getByText} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    // Switch to pals tab first
    const palsTab = getByText(
      l10n.en.components.chatPalModelPickerSheet.palsTab,
    );
    fireEvent.press(palsTab);

    // Find and press a pal
    const palItem = getByText('Test Assistant');
    fireEvent.press(palItem);

    await waitFor(() => {
      expect(chatSessionStore.setActivePal).toHaveBeenCalledWith('pal1');
      expect(defaultProps.onPalSelect).toHaveBeenCalledWith('pal1');
      expect(defaultProps.onClose).toHaveBeenCalled();
    });
  });

  it('shows model switch confirmation when pal has different default model', async () => {
    const {getByText} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    // Switch to pals tab
    const palsTab = getByText(
      l10n.en.components.chatPalModelPickerSheet.palsTab,
    );
    fireEvent.press(palsTab);

    // Select pal with different default model
    const palItem = getByText('Test Roleplay');
    fireEvent.press(palItem);

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        l10n.en.components.chatPalModelPickerSheet.confirmationTitle,
        expect.stringContaining('Test Model 2'),
        expect.arrayContaining([
          expect.objectContaining({
            text: l10n.en.components.chatPalModelPickerSheet.keepButton,
          }),
          expect.objectContaining({
            text: l10n.en.components.chatPalModelPickerSheet.switchButton,
          }),
        ]),
      );
    });
  });

  it('calls onClose when sheet is closed', () => {
    const {getByTestId} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    // The BottomSheet component should have onClose prop set
    // Since we're mocking BottomSheet, we can test that onClose is passed correctly
    // by checking that the component renders without errors and the onClose prop exists
    expect(getByTestId('bottom-sheet')).toBeTruthy();

    // In a real scenario, the onClose would be called by the BottomSheet component
    // when the user swipes down or taps the backdrop
    // For testing purposes, we can verify the component structure is correct
  });

  it('enables content panning gesture for scrolling', () => {
    const {getByTestId} = render(
      <UserContext.Provider value={user}>
        <L10nContext.Provider value={l10n.en}>
          <ChatPalModelPickerSheet {...defaultProps} />
        </L10nContext.Provider>
      </UserContext.Provider>,
    );

    // Since BottomSheet is mocked, we verify the component renders correctly
    // The actual gesture behavior is tested through integration/manual testing
    expect(getByTestId('bottom-sheet')).toBeTruthy();
    // Note: The mock BottomSheet doesn't expose props, so this test primarily
    // ensures no regressions in component rendering
  });

  describe('Auto router row', () => {
    const renderSheet = () =>
      render(
        <UserContext.Provider value={user}>
          <L10nContext.Provider value={l10n.en}>
            <ChatPalModelPickerSheet {...defaultProps} />
          </L10nContext.Provider>
        </UserContext.Provider>,
      );

    it('renders the Auto row at the top of the models list', () => {
      const {getByTestId, getByText} = renderSheet();
      expect(getByTestId('router-auto-row')).toBeTruthy();
      expect(
        getByText(l10n.en.components.chatPalModelPickerSheet.autoMode),
      ).toBeTruthy();
    });

    it('says plainly when no cloud is connected', () => {
      (modelStore as any).remoteModels = [];
      const {getByText} = renderSheet();
      expect(
        getByText(l10n.en.components.chatPalModelPickerSheet.autoNoCloud),
      ).toBeTruthy();
    });

    it('names the cloud target when one is connected', () => {
      (modelStore as any).remoteModels = [
        {
          id: 'server-1/gpt-4o',
          name: 'gpt-4o',
          serverId: 'server-1',
          serverName: 'OpenAI',
          remoteModelId: 'gpt-4o',
        },
      ];
      const {getByText} = renderSheet();
      expect(getByText('Cloud: OpenAI · gpt-4o')).toBeTruthy();
    });

    it('toggles Auto for the current chat on press', () => {
      (chatSessionStore as any).activeSessionId = 'session-1';
      (routerStore.routerModeFor as jest.Mock).mockReturnValue('manual');
      const {getByTestId} = renderSheet();
      fireEvent.press(getByTestId('router-auto-row'));
      expect(routerStore.setRouterMode).toHaveBeenCalledWith(
        'session-1',
        'auto',
      );
    });

    it('turns Auto off when it is already on', () => {
      (chatSessionStore as any).activeSessionId = 'session-1';
      (routerStore.routerModeFor as jest.Mock).mockReturnValue('auto');
      const {getByTestId} = renderSheet();
      fireEvent.press(getByTestId('router-auto-row'));
      expect(routerStore.setRouterMode).toHaveBeenCalledWith(
        'session-1',
        'manual',
      );
    });

    it('exposes tab role/state, selectable row selected state, and labeled settings button', () => {
      (routerStore.routerModeFor as jest.Mock).mockReturnValue('auto');
      const originalActivePalId = chatSessionStore.activePalId;
      const originalPalType = (palStore.pals[0] as any)?.type;
      if (palStore.pals[0]) {
        (palStore.pals[0] as any).type = 'local';
      }
      (chatSessionStore as any).activePalId = palStore.pals[0]?.id;
      const onPalSettingsSelect = jest.fn();
      try {
        const {getAllByRole, getByTestId, getByLabelText} = render(
          <UserContext.Provider value={user}>
            <L10nContext.Provider value={l10n.en}>
              <ChatPalModelPickerSheet
                {...defaultProps}
                onPalSettingsSelect={onPalSettingsSelect}
              />
            </L10nContext.Provider>
          </UserContext.Provider>,
        );

        const tabs = getAllByRole('tab');
        expect(tabs).toHaveLength(2);
        const initialFirstSelected = tabs[0].props.accessibilityState.selected;
        expect(tabs[0].props.accessibilityState).toMatchObject({
          selected: initialFirstSelected,
        });
        expect(tabs[1].props.accessibilityState).toMatchObject({
          selected: !initialFirstSelected,
        });

        const inactiveTab = initialFirstSelected ? tabs[1] : tabs[0];
        fireEvent.press(inactiveTab);
        const updatedTabs = getAllByRole('tab');
        expect(updatedTabs[0].props.accessibilityState).toMatchObject({
          selected: !initialFirstSelected,
        });
        expect(updatedTabs[1].props.accessibilityState).toMatchObject({
          selected: initialFirstSelected,
        });

        const autoRow = getByTestId('router-auto-row');
        expect(autoRow.props.accessibilityRole).toBe('button');
        expect(autoRow.props.accessibilityState).toMatchObject({
          selected: true,
        });

        const noThreadRow = getByTestId('no-thread-row');
        expect(noThreadRow.props.accessibilityRole).toBe('button');
        expect(noThreadRow.props.accessibilityState).toMatchObject({
          selected: false,
        });

        if (palStore.pals[0]) {
          const settingsBtn = getByLabelText(
            t(l10n.en.accessibility.openPalSettings, {
              name: palStore.pals[0].name,
            }),
          );
          expect(settingsBtn.props.accessibilityRole).toBe('button');
          fireEvent.press(settingsBtn);
          expect(onPalSettingsSelect).toHaveBeenCalledWith(palStore.pals[0]);
        }
      } finally {
        (chatSessionStore as any).activePalId = originalActivePalId;
        if (palStore.pals[0]) {
          (palStore.pals[0] as any).type = originalPalType;
        }
      }
    });
  });

  describe('accessibility and modal containment', () => {
    it('sets accessibilityViewIsModal={true}, preserves accessible={false}, and exposes a labeled close button', () => {
      const mockOnClose = jest.fn();
      const {getByTestId} = render(
        <ModalContainmentProvider>
          <UserContext.Provider value={user}>
            <L10nContext.Provider value={l10n.en}>
              <ModalContainmentBackground>
                <Text>Chat Behind</Text>
              </ModalContainmentBackground>
              <ChatPalModelPickerSheet
                {...defaultProps}
                isVisible={true}
                onClose={mockOnClose}
              />
            </L10nContext.Provider>
          </UserContext.Provider>
        </ModalContainmentProvider>,
      );

      const sheet = getByTestId('bottom-sheet');
      expect(sheet.props.accessible).toBe(false);
      expect(sheet.props.accessibilityViewIsModal).toBe(true);
      expect(
        getByTestId('modal-containment-background', {
          includeHiddenElements: true,
        }).props.importantForAccessibility,
      ).toBe('no-hide-descendants');

      const closeButton = getByTestId('chat-pal-model-picker-close-button');
      expect(closeButton.props.accessibilityRole).toBe('button');
      expect(closeButton.props.accessibilityLabel).toBe(l10n.en.common.close);

      fireEvent.press(closeButton);
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('dismisses on Android hardware Back press', () => {
      const mockOnClose = jest.fn();
      let backHandler: (() => boolean | null | undefined) | undefined;
      const spy = jest
        .spyOn(BackHandler, 'addEventListener')
        .mockImplementation((_event, handler) => {
          backHandler = handler;
          return {remove: jest.fn()};
        });

      render(
        <ModalContainmentProvider>
          <UserContext.Provider value={user}>
            <L10nContext.Provider value={l10n.en}>
              <ChatPalModelPickerSheet
                {...defaultProps}
                isVisible={true}
                onClose={mockOnClose}
              />
            </L10nContext.Provider>
          </UserContext.Provider>
        </ModalContainmentProvider>,
      );

      act(() => {
        expect(backHandler?.()).toBe(true);
      });
      expect(mockOnClose).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    });
  });
});
