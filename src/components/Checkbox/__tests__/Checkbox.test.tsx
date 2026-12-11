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
