import React from 'react';

import {render} from '../../../../jest/test-utils';
import {l10n} from '../../../locales';
import {CircularActivityIndicator} from '../CircularActivityIndicator';

describe('CircularActivityIndicator', () => {
  it('exposes progressbar role and default localized accessibilityLabel', () => {
    const {getByTestId} = render(<CircularActivityIndicator color="#000" />);

    const indicator = getByTestId('CircularActivityIndicator');
    expect(indicator.props.accessibilityRole).toBe('progressbar');
    expect(indicator.props.accessibilityLabel).toBe(
      l10n.en.accessibility.loading,
    );
  });

  it('uses custom accessibilityLabel when provided', () => {
    const {getByTestId} = render(
      <CircularActivityIndicator
        color="#000"
        accessibilityLabel="Loading earlier messages"
      />,
    );

    const indicator = getByTestId('CircularActivityIndicator');
    expect(indicator.props.accessibilityRole).toBe('progressbar');
    expect(indicator.props.accessibilityLabel).toBe('Loading earlier messages');
  });
});
