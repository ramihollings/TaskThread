import React from 'react';
import {fireEvent, render} from '../../../../jest/test-utils';
import {LocalPrivacy} from '../OfflineReadinessPanel';

describe('OfflineReadinessPanel copy', () => {
  it('states that Firebase sign-in and cloud sync pause in local-only mode', () => {
    const view = render(<LocalPrivacy />, {
      withSafeArea: true,
    });

    expect(view.queryByText(/Firebase sign-in/)).toBeNull();
    fireEvent.press(view.getByText('What pauses?'));
    expect(view.getByText(/Firebase sign-in and cloud sync/i)).toBeTruthy();
    expect(
      view.queryByText(/catalog checks, sign-in and purchases still/i),
    ).toBeNull();
  });
});
