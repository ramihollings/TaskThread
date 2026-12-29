/**
 * ConnectedAccountsSection under the sideload-only OSS test
 * posture. Kept as a separate file from
 * ConnectedAccountsSection.test.tsx because `chatgptOssLoopbackEnabled`
 * is evaluated at config import time: this file mocks the config
 * module (commercial OFF, OSS test ON, Grok OFF) before the section
 * loads, which is the same import-time value the babel
 * transform-define inlines for `__PHONE_AGENT__` in sideload
 * builds. The prod-posture tests in the sibling file are untouched.
 */
import React from 'react';

import {render, fireEvent} from '../../../../jest/test-utils';

jest.mock('../../../api/providerConnect/config', () => {
  const actual = jest.requireActual('../../../api/providerConnect/config');
  return {
    ...actual,
    chatgptPlanEnabled: false,
    chatgptOssLoopbackEnabled: true,
    grokPlanEnabled: false,
  };
});

import {ConnectedAccountsSection} from '../ConnectedAccountsSection';

describe('ConnectedAccountsSection (sideload OSS test posture)', () => {
  beforeAll(() => {
    // Both the configuration and compile-time edition gate must be sideload.
    (global as typeof global & {__PHONE_AGENT__: boolean}).__PHONE_AGENT__ =
      true;
  });
  afterAll(() => {
    (global as typeof global & {__PHONE_AGENT__: boolean}).__PHONE_AGENT__ =
      false;
  });
  it('enables Continue with ChatGPT with sideload-test labeling, unavailable Grok sign-in hidden', () => {
    const {getByText, getByTestId, queryByText} = render(
      <ConnectedAccountsSection />,
    );

    expect(
      getByTestId('plan-connect-chatgpt').props.accessibilityState.disabled,
    ).toBe(false);
    expect(getByText(/Sideload-only test/)).toBeTruthy();
    expect(getByText(/your own Plus or Pro account/)).toBeTruthy();
    expect(queryByText(/Coming soon · ChatGPT sign-in/)).toBeNull();
    expect(queryByText(/Coming soon · Grok plan sign-in/)).toBeNull();
    fireEvent.press(getByText('Other providers'));
    fireEvent.press(getByTestId('choose-provider-xai'));
    expect(queryByText(/Coming soon · Grok plan sign-in/)).toBeNull();
    expect(getByTestId('provider-key-xai')).toBeTruthy();
  });
});
