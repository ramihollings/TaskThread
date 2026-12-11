import React from 'react';
import {Text} from 'react-native';
import {fireEvent} from '@testing-library/react-native';

import {render} from '../../../../../jest/test-utils';
import {LabeledSwitchRow} from '../LabeledSwitchRow';

describe('LabeledSwitchRow', () => {
  it('exposes switch role, label, hint, and checked state in one focus stop', () => {
    const onValueChange = jest.fn();
    const {getAllByRole, getByRole} = render(
      <LabeledSwitchRow
        testID="dark-mode-switch"
        label="Dark Mode"
        description="Use dark theme across the app"
        value={true}
        onValueChange={onValueChange}
      />,
    );

    const switches = getAllByRole('switch');
    expect(switches).toHaveLength(1);

    const row = getByRole('switch', {name: 'Dark Mode'});
    expect(row.props.accessible).toBe(true);
    expect(row.props.accessibilityHint).toBe('Use dark theme across the app');
    expect(row.props.accessibilityState).toEqual({
      checked: true,
      disabled: false,
    });
  });

  it('toggles value when the row is pressed', () => {
    const onValueChange = jest.fn();
    const {getByRole} = render(
      <LabeledSwitchRow
        label="Enable Memory Lock"
        value={false}
        onValueChange={onValueChange}
      />,
    );

    fireEvent.press(getByRole('switch', {name: 'Enable Memory Lock'}));
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('does not toggle when disabled and exposes disabled state', () => {
    const onValueChange = jest.fn();
    const {getByRole} = render(
      <LabeledSwitchRow
        label="Use HF Token"
        value={false}
        disabled={true}
        onValueChange={onValueChange}
      />,
    );

    const row = getByRole('switch', {name: 'Use HF Token'});
    expect(row.props.accessibilityState).toEqual({
      checked: false,
      disabled: true,
    });
    fireEvent.press(row);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('hides inner PaperSwitch and decorative leading icon from assistive tech while preserving switch testID', () => {
    const onValueChange = jest.fn();
    const {getByTestId} = render(
      <LabeledSwitchRow
        testID="tts-switch"
        label="Voice"
        leading={<Text>icon</Text>}
        value={false}
        onValueChange={onValueChange}
      />,
    );

    const innerSwitch = getByTestId('tts-switch');
    expect(innerSwitch.props.accessible).toBe(false);
    expect(innerSwitch.props.importantForAccessibility).toBe('no');

    fireEvent(innerSwitch, 'valueChange', true);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });
});
