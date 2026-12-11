import React from 'react';
import {StyleSheet} from 'react-native';
import {Checkbox} from '../Checkbox';
import {fireEvent, render} from '../../../../jest/test-utils';

describe('Checkbox', () => {
  it('renders correctly in unchecked state', () => {
    const onPress = jest.fn();
    const {queryByTestId} = render(
      <Checkbox checked={false} onPress={onPress} />,
    );

    expect(queryByTestId('check-icon')).toBeNull();
  });

  it('renders correctly in checked state', async () => {
    const onPress = jest.fn();
    const {findByTestId} = render(
      <Checkbox checked={true} onPress={onPress} />,
    );

    const checkIcon = await findByTestId('check-icon', {
      includeHiddenElements: true,
    });
    expect(checkIcon).toBeDefined();
  });

  it('calls onPress when clicked and not disabled', () => {
    const onPress = jest.fn();
    const {getByTestId} = render(
      <Checkbox checked={false} onPress={onPress} />,
    );

    fireEvent.press(getByTestId('checkbox'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not call onPress when disabled', () => {
    const onPress = jest.fn();
    const {getByTestId} = render(
      <Checkbox checked={false} onPress={onPress} disabled={true} />,
    );

    fireEvent.press(getByTestId('checkbox'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('exposes checkbox accessibilityRole, accessibilityState, and accessibilityLabel', () => {
    const {getByTestId, rerender} = render(
      <Checkbox
        checked={false}
        disabled={false}
        accessibilityLabel="Select all"
        onPress={jest.fn()}
      />,
    );

    const el = getByTestId('checkbox');
    expect(el.props.accessibilityRole).toBe('checkbox');
    expect(el.props.accessibilityLabel).toBe('Select all');
    expect(el.props.accessibilityState).toEqual({
      checked: false,
      disabled: false,
    });

    rerender(
      <Checkbox
        checked={true}
        disabled={true}
        accessibilityLabel="Select all"
        onPress={jest.fn()}
      />,
    );
    const updated = getByTestId('checkbox');
    expect(updated.props.accessibilityState).toEqual({
      checked: true,
      disabled: true,
    });
  });

  it('enforces 24x24 dp minimum touch target frame and hitSlop', () => {
    const onPress = jest.fn();
    const {getByTestId} = render(
      <Checkbox checked={false} onPress={onPress} />,
    );

    const checkbox = getByTestId('checkbox');
    const style = StyleSheet.flatten(checkbox.props.style);
    expect(style.minWidth).toBeGreaterThanOrEqual(24);
    expect(style.minHeight).toBeGreaterThanOrEqual(24);
    expect(style.justifyContent).toBe('center');
    expect(checkbox.props.hitSlop).toBe(10);
  });
});
