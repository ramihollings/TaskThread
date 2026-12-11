import React from 'react';
import {Text} from 'react-native';
import {fireEvent} from '@testing-library/react-native';

import {render} from '../../../../../../jest/test-utils';

import {SelectableRow} from '../SelectableRow';

describe('SelectableRow primitive', () => {
  it('defaults accessibilityRole to button and exposes selected state', () => {
    const {getByTestId} = render(
      <SelectableRow testID="row" selected onPress={jest.fn()}>
        <Text>Option A</Text>
      </SelectableRow>,
    );
    const el = getByTestId('row');
    expect(el.props.accessibilityRole).toBe('button');
    expect(el.props.accessibilityState).toMatchObject({selected: true});
  });

  it('sets selected to false by default and forwards custom accessibilityRole', () => {
    const {getByTestId} = render(
      <SelectableRow testID="row" accessibilityRole="radio" onPress={jest.fn()}>
        <Text>Option B</Text>
      </SelectableRow>,
    );
    const el = getByTestId('row');
    expect(el.props.accessibilityRole).toBe('radio');
    expect(el.props.accessibilityState).toMatchObject({selected: false});
  });

  it('maps disabled to accessibilityState.disabled and blocks presses', () => {
    const onPress = jest.fn();
    const {getByTestId} = render(
      <SelectableRow testID="row" selected disabled onPress={onPress}>
        <Text>Option C</Text>
      </SelectableRow>,
    );
    const el = getByTestId('row');
    expect(el.props.accessibilityState).toMatchObject({
      selected: true,
      disabled: true,
    });
    fireEvent.press(el);
    expect(onPress).not.toHaveBeenCalled();
  });
});
