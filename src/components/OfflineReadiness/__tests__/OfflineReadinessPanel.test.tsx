import React from 'react';
import {render} from '../../../../jest/test-utils';
import {OfflineReadinessPanel} from '../OfflineReadinessPanel';

describe('OfflineReadinessPanel copy', () => {
  it('states that Firebase sign-in and cloud sync pause in local-only mode', () => {
    const view = render(<OfflineReadinessPanel />, {
      withSafeArea: true,
    });

    expect(view.getByText(/Firebase sign-in and cloud sync/i)).toBeTruthy();
    expect(
      view.queryByText(/catalog checks, sign-in and purchases still/i),
    ).toBeNull();
  });
});
