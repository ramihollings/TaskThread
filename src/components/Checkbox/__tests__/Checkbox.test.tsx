import React from 'react';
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
});
