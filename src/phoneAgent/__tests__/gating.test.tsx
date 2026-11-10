/**
 * Lane B gating tests.
 *
 * jest/setup.ts defaults `__PHONE_AGENT__` to false — the prod Play
 * posture. Under that flag every public entry must throw or render a
 * stub, so the agent cannot exist in a prod build.
 */
import React from 'react';
import {render} from '../../../jest/test-utils';

import {PhoneAgentSession} from '../PhoneAgentSession';
import {PhoneAgentBridge} from '../bridge';
import {resolvePhoneAgentEngine} from '../engine';
import {PhoneAgentScreen} from '../../screens/PhoneAgent/PhoneAgentScreen';
import type {CompletionEngine} from '../../utils/completionTypes';

const fakeEngine: CompletionEngine = {
  completion: jest.fn(async () => ({text: '', content: ''}) as never),
  stopCompletion: jest.fn(async () => {}),
};

describe('phone agent gating (__PHONE_AGENT__ = false)', () => {
  test('global defaults to false in Jest (prod posture)', () => {
    expect((global as any).__PHONE_AGENT__).toBe(false);
  });

  test('PhoneAgentSession constructor throws', () => {
    expect(
      () => new PhoneAgentSession({goal: 'do a thing', engine: fakeEngine}),
    ).toThrow(/sideload-only/);
  });

  test('PhoneAgentBridge constructor throws', () => {
    expect(() => new PhoneAgentBridge()).toThrow(/sideload-only/);
  });

  test('resolvePhoneAgentEngine throws', () => {
    expect(() => resolvePhoneAgentEngine()).toThrow(/sideload-only/);
  });

  test('PhoneAgentScreen renders a stub, not the agent UI', () => {
    const {getByText, queryByTestId} = render(<PhoneAgentScreen />);
    expect(getByText('Phone agent not available')).toBeTruthy();
    // The real agent UI (goal input / start button) must not mount.
    expect(queryByTestId('phone-agent-goal-input')).toBeNull();
    expect(queryByTestId('phone-agent-start')).toBeNull();
  });
});
