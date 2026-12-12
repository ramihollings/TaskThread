import React from 'react';
import {AccessibilityInfo, Platform} from 'react-native';

import {render} from '../../../../jest/test-utils';
import {AccessibleSnackbar} from '../AccessibleSnackbar';

describe('AccessibleSnackbar', () => {
  let announceSpy: jest.SpyInstance;
  const originalOS = Platform.OS;

  beforeEach(() => {
    announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(jest.fn());
  });

  afterEach(() => {
    (Platform as any).OS = originalOS;
    announceSpy.mockRestore();
  });

  it('sets alert role and assertive live region for error severity', () => {
    (Platform as any).OS = 'android';
    const {getByTestId} = render(
      <AccessibleSnackbar
        testID="test-snackbar"
        visible={true}
        severity="error"
        onDismiss={jest.fn()}
        deferAnnouncement={false}>
        Connection failed
      </AccessibleSnackbar>,
    );

    const snackbar = getByTestId('test-snackbar');
    expect(snackbar.props.accessibilityRole).toBe('alert');
    expect(snackbar.props.accessibilityLiveRegion).toBe('assertive');
    expect(announceSpy).not.toHaveBeenCalled();
  });

  it('sets alert role and polite live region for warning and success severity', () => {
    (Platform as any).OS = 'android';
    const {getByTestId} = render(
      <AccessibleSnackbar
        testID="test-snackbar"
        visible={true}
        severity="warning"
        onDismiss={jest.fn()}
        deferAnnouncement={false}>
        Low memory warning
      </AccessibleSnackbar>,
    );

    const snackbar = getByTestId('test-snackbar');
    expect(snackbar.props.accessibilityRole).toBe('alert');
    expect(snackbar.props.accessibilityLiveRegion).toBe('polite');
  });

  it('announces on iOS when visible and resets when hidden', () => {
    (Platform as any).OS = 'ios';
    const {rerender} = render(
      <AccessibleSnackbar
        testID="test-snackbar"
        visible={true}
        severity="error"
        onDismiss={jest.fn()}
        deferAnnouncement={false}>
        Token invalid
      </AccessibleSnackbar>,
    );

    expect(announceSpy).toHaveBeenCalledWith('Token invalid');

    rerender(
      <AccessibleSnackbar
        testID="test-snackbar"
        visible={false}
        severity="error"
        onDismiss={jest.fn()}
        deferAnnouncement={false}>
        Token invalid
      </AccessibleSnackbar>,
    );

    rerender(
      <AccessibleSnackbar
        testID="test-snackbar"
        visible={true}
        severity="error"
        onDismiss={jest.fn()}
        deferAnnouncement={false}>
        Token invalid
      </AccessibleSnackbar>,
    );

    expect(announceSpy).toHaveBeenCalledTimes(2);
  });
});
