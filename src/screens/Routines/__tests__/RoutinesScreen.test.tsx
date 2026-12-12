import React from 'react';
import {
  fireEvent,
  render as baseRender,
  waitFor,
} from '../../../../jest/test-utils';
import {RoutinesScreen} from '../RoutinesScreen';
import {patternStore} from '../../../store';
import {routineStore} from '../../../automation/routineStore';
import {automationBridge} from '../../../automation/AutomationBridge';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
  useFocusEffect: (callback: () => void) => {
    const ReactModule = jest.requireActual('react');
    ReactModule.useEffect(callback, [callback]);
  },
}));
jest.mock('../../../automation/routineStore', () => ({
  routineStore: {
    listRoutines: jest.fn(),
    isDisclosureAccepted: jest.fn(),
    deleteRoutine: jest.fn(),
  },
}));
jest.mock('../../../automation/AutomationBridge', () => ({
  automationBridge: {
    isServiceEnabled: jest.fn(),
    openAccessibilitySettings: jest.fn(),
  },
}));
const render = () =>
  baseRender(<RoutinesScreen />, {
    withSafeArea: true,
    withBottomSheetProvider: true,
  });

describe('Routines workspace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    patternStore.setIsPro(true);
    (routineStore.listRoutines as jest.Mock).mockResolvedValue([
      {
        id: 'one',
        name: 'Open calendar',
        steps: [{kind: 'home'}],
        createdAt: 1,
        updatedAt: 1,
      },
    ]);
    (automationBridge.isServiceEnabled as jest.Mock).mockResolvedValue(false);
    (routineStore.isDisclosureAccepted as jest.Mock).mockResolvedValue(false);
  });
  afterEach(() => patternStore.setIsPro(false));

  it('keeps both manual creation and action recording reachable', async () => {
    const screen = render();
    await waitFor(() => expect(screen.getByText('Open calendar')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Create routine'));
    expect(mockNavigate).toHaveBeenCalledWith('RoutineEdit', {});
    fireEvent.press(screen.getByLabelText('Record routine'));
    expect(mockNavigate).toHaveBeenCalledWith('RecordRoutine');
  });
  it('requires Pro before navigating to creation or starting a saved routine', async () => {
    patternStore.setIsPro(false);
    const screen = render();
    await waitFor(() => expect(screen.getByText('Open calendar')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Create routine'));
    fireEvent.press(screen.getByTestId('sheet-close-button'));
    fireEvent.press(screen.getByText('Run'));
    fireEvent.press(screen.getByTestId('sheet-close-button'));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(automationBridge.isServiceEnabled).not.toHaveBeenCalled();
    expect(
      screen.getByText('Routines are a Task Thread Pro feature'),
    ).toBeTruthy();
  });
  it('shows the disclosure before sending a first-time runner to system settings', async () => {
    const screen = render();
    await waitFor(() => expect(screen.getByText('Run')).toBeTruthy());
    fireEvent.press(screen.getByText('Run'));
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('AutomationDisclosure'),
    );
    expect(automationBridge.openAccessibilitySettings).not.toHaveBeenCalled();
  });
  it('can reopen system settings after disclosure was previously accepted', async () => {
    (routineStore.isDisclosureAccepted as jest.Mock).mockResolvedValue(true);
    const screen = render();
    await waitFor(() => expect(screen.getByText('Run')).toBeTruthy());
    fireEvent.press(screen.getByText('Run'));
    await waitFor(() =>
      expect(automationBridge.openAccessibilitySettings).toHaveBeenCalled(),
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
