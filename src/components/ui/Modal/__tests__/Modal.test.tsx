import React from 'react';
import {BackHandler, Text} from 'react-native';

import {act, render} from '../../../../../jest/test-utils';
import {Modal} from '../Modal';

describe('Modal', () => {
  it('renders a single ui-header when visible', () => {
    const {getAllByTestId} = render(
      <Modal isVisible title="Settings">
        <Text>body</Text>
      </Modal>,
    );
    const headers = getAllByTestId('ui-header');
    expect(headers).toHaveLength(1);
  });

  it('renders nothing when not visible', () => {
    const {queryByTestId} = render(
      <Modal title="Settings">
        <Text>body</Text>
      </Modal>,
    );
    expect(queryByTestId('ui-modal')).toBeNull();
  });

  it('sets accessibilityViewIsModal={true} and dismisses on hardware Back', () => {
    const onDismiss = jest.fn();
    let backHandler: (() => boolean | null | undefined) | undefined;
    const spy = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, handler) => {
        backHandler = handler;
        return {remove: jest.fn()};
      });

    const {getByTestId} = render(
      <Modal isVisible title="Settings" onDismiss={onDismiss}>
        <Text>body</Text>
      </Modal>,
    );

    expect(getByTestId('ui-modal').props.accessibilityViewIsModal).toBe(true);

    act(() => {
      expect(backHandler?.()).toBe(true);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
