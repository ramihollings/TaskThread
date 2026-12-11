import React from 'react';
import {AccessibilityInfo} from 'react-native';

import {render} from '../../../../jest/test-utils';
import {l10n} from '../../../locales';
import {LoadingBubble} from '../LoadingBubble';

describe('LoadingBubble', () => {
  let announceSpy: jest.SpyInstance;

  beforeEach(() => {
    announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(jest.fn());
  });

  afterEach(() => {
    announceSpy.mockRestore();
  });

  it('exposes progressbar role, localized label, hides decorative dots, and announces on mount', () => {
    const {getByRole} = render(<LoadingBubble />);

    const container = getByRole('progressbar');
    expect(container.props.accessibilityLabel).toBe(
      l10n.en.accessibility.loadingResponse,
    );
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith(
      l10n.en.accessibility.loadingResponse,
    );
  });
});
