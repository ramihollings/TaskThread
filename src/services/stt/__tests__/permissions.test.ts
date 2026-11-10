import {PermissionsAndroid, Platform} from 'react-native';

import {checkMicPermission, requestMicPermission} from '../permissions';

const rationale = {
  title: 'Microphone access',
  message: 'To turn speech into text.',
  buttonPositive: 'Continue',
  buttonNegative: 'Cancel',
};

describe('mic permission', () => {
  const originalOs = Platform.OS;

  afterEach(() => {
    (Platform as any).OS = originalOs;
    jest.restoreAllMocks();
  });

  it('is granted on iOS without a prompt (native capture prompts)', async () => {
    (Platform as any).OS = 'ios';
    await expect(checkMicPermission()).resolves.toBe('granted');
    await expect(requestMicPermission(rationale)).resolves.toBe('granted');
  });

  it('returns granted on Android when already granted', async () => {
    (Platform as any).OS = 'android';
    jest
      .spyOn(PermissionsAndroid, 'check')
      .mockResolvedValue(true as never);
    const request = jest.spyOn(PermissionsAndroid, 'request');
    await expect(checkMicPermission()).resolves.toBe('granted');
    await expect(requestMicPermission(rationale)).resolves.toBe('granted');
    expect(request).not.toHaveBeenCalled();
  });

  it('requests on Android and maps the result', async () => {
    (Platform as any).OS = 'android';
    jest
      .spyOn(PermissionsAndroid, 'check')
      .mockResolvedValue(false as never);
    const request = jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED as never);
    await expect(requestMicPermission(rationale)).resolves.toBe('granted');
    expect(request).toHaveBeenCalledWith(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      rationale,
    );

    request.mockResolvedValue(PermissionsAndroid.RESULTS.DENIED as never);
    await expect(requestMicPermission(rationale)).resolves.toBe('denied');

    request.mockResolvedValue(
      PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN as never,
    );
    await expect(requestMicPermission(rationale)).resolves.toBe(
      'never-ask-again',
    );
  });
});
