import React from 'react';
import {AccessibilityInfo} from 'react-native';

import {render} from '../../../../jest/test-utils';
import {AccessibleActivityIndicator} from '../AccessibleActivityIndicator';

describe('AccessibleActivityIndicator', () => {
  let announceSpy: jest.SpyInstance;

  beforeEach(() => {
    announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(jest.fn());
  });

  afterEach(() => {
    announceSpy.mockRestore();
  });

  it('exposes progressbar role and localized accessibilityLabel without announcing by default', () => {
    const {getByTestId} = render(
      <AccessibleActivityIndicator
        testID="spinner"
        accessibilityLabel="Loading projects"
      />,
    );

    const indicator = getByTestId('spinner');
    expect(indicator.props.accessibilityRole).toBe('progressbar');
    expect(indicator.props.accessibilityLabel).toBe('Loading projects');
    expect(announceSpy).not.toHaveBeenCalled();
  });

  it('politely announces accessibilityLabel on mount when announceOnMount is true', () => {
    render(
      <AccessibleActivityIndicator
        testID="spinner"
        accessibilityLabel="Loading skills"
        announceOnMount
      />,
    );

    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith('Loading skills');
  });
});
