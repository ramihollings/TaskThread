import React from 'react';
import {BackHandler, Text} from 'react-native';

import {act, render} from '../../../../../jest/test-utils';
import {CustomBackdrop} from '../../../Sheet/CustomBackdrop';
import {Sheet} from '../Sheet';

describe('Sheet', () => {
  it('renders a single ui-header in the tree', () => {
    const {getAllByTestId} = render(
      <Sheet isVisible title="Pick a model" subtitle="Loaded models only">
        <Text>body</Text>
        <Sheet.Actions
          primary={{label: 'Apply', onPress: () => {}}}
          secondary={{label: 'Cancel', onPress: () => {}}}
        />
      </Sheet>,
      {withBottomSheetProvider: true, withSafeArea: true},
    );
    const headers = getAllByTestId('ui-header');
    expect(headers).toHaveLength(1);
  });

  it('sets accessibilityViewIsModal={true}, accessible={false}, CustomBackdrop, and dismisses on hardware Back', () => {
    const onDismiss = jest.fn();
    let backHandler: (() => boolean | null | undefined) | undefined;
    const spy = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, handler) => {
        backHandler = handler;
        return {remove: jest.fn()};
      });

    const {getByTestId, UNSAFE_root} = render(
      <Sheet isVisible title="Pick a model" onDismiss={onDismiss}>
        <Text>body</Text>
      </Sheet>,
      {withBottomSheetProvider: true, withSafeArea: true},
    );

    expect(getByTestId('ui-sheet').props.accessibilityViewIsModal).toBe(true);

    const modalNode = UNSAFE_root.find(
      node =>
        node.props.accessible === false &&
        node.props.accessibilityViewIsModal === true &&
        node.props.backdropComponent === CustomBackdrop,
    );
    expect(modalNode).toBeTruthy();

    act(() => {
      expect(backHandler?.()).toBe(true);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
