import React from 'react';
import {Platform} from 'react-native';
import {act, fireEvent, render} from '../../../../jest/test-utils';
import {SettingsScreen} from '../SettingsScreen';

const mockNav = {
  navigate: jest.fn(),
  setParams: jest.fn(),
  canGoBack: () => false,
};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNav,
  useIsFocused: () => true,
}));
jest.mock('../../../config/distribution', () => ({
  ...jest.requireActual('../../../config/distribution'),
  standalone: true,
}));
jest.mock('../../../services/vault/rows', () => ({
  ...jest.requireActual('../../../services/vault/rows'),
  indexed: true,
}));

const os = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
const version = Object.getOwnPropertyDescriptor(Platform, 'Version')!;

afterEach(() => {
  Object.defineProperty(Platform, 'OS', os);
  Object.defineProperty(Platform, 'Version', version);
  jest.clearAllMocks();
});

it('takes More search directly to the single backup sheet, with no sign-in dead end', async () => {
  Object.defineProperty(Platform, 'OS', {configurable: true, value: 'android'});
  Object.defineProperty(Platform, 'Version', {configurable: true, value: 26});
  const screen = render(
    <SettingsScreen route={{params: {section: 'privacy'}}} />,
    {withSafeArea: true, withBottomSheetProvider: true},
  );
  expect(mockNav.setParams).toHaveBeenCalledWith({section: undefined});
  screen.rerender(<SettingsScreen />);
  expect(screen.getByText('Data & privacy')).toBeTruthy();
  expect(screen.queryByText('Account & sync')).toBeNull();
  expect(screen.queryByText(/Coming soon/)).toBeNull();
  await act(async () =>
    fireEvent.press(screen.getByLabelText('Back up & restore')),
  );
  expect(screen.getByText('Choose where to save')).toBeTruthy();
  expect(screen.getByText('Check & restore')).toBeTruthy();
  fireEvent.press(screen.getByTestId('sheet-close-button'));
  fireEvent.press(screen.getByLabelText('Back to Settings'));
  expect(screen.queryByTestId('knowledge-backup')).toBeNull();
  fireEvent.press(screen.getByLabelText('Assistant settings'));
  expect(mockNav.navigate).toHaveBeenCalledWith('Models');
  fireEvent.press(screen.getByLabelText('Back'));
  expect(mockNav.navigate).toHaveBeenCalledWith('Explore');
});

it('uses the settings index for unknown targets and consumes new shortcuts on a mounted drawer', () => {
  const view = render(
    <SettingsScreen route={{params: {section: 'missing'}}} />,
    {withSafeArea: true, withBottomSheetProvider: true},
  );
  expect(view.getByText('Settings')).toBeTruthy();
  view.rerender(<SettingsScreen route={{params: {section: 'appearance'}}} />);
  expect(view.getByTestId('dark-mode-switch')).toBeTruthy();
  view.rerender(<SettingsScreen route={{params: {section: 'home'}}} />);
  expect(view.queryByTestId('dark-mode-switch')).toBeNull();
  expect(view.getByText('Settings')).toBeTruthy();
});
