import React from 'react';
import {render} from '@testing-library/react-native';
import {runInAction} from 'mobx';
import {LibraryHomeScreen} from '../LibraryHomeScreen';
import {privacyStore} from '../../../store/PrivacyStore';
import {firebaseNativeBridge} from '../../../services/firebase/firebaseNativeBridge';
import {isCloudUiVisible} from '../../../services/privacy/cloudVisibility';

jest.mock('@env', () => ({STANDALONE_APK: 'true'}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: jest.fn()}),
}));

it('hides Firebase in the standalone build even with provider networking on', () => {
  runInAction(() => {
    privacyStore.hydrated = true;
    privacyStore.localOnly = false;
  });
  const refresh = jest.spyOn(firebaseNativeBridge, 'fetchRemoteConfig');
  expect(isCloudUiVisible()).toBe(false);
  const view = render(<LibraryHomeScreen />);
  expect(view.getByText(/Coming soon · Account sync/)).toBeTruthy();
  expect(view.queryByText('Create account')).toBeNull();
  expect(view.getByText('Update saved memories')).toBeTruthy();
  expect(refresh).not.toHaveBeenCalled();
});
