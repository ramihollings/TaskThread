import React from 'react';
import {BackHandler, Text} from 'react-native';

import {act, fireEvent, render} from '../../../../../jest/test-utils';
import {l10n} from '../../../../locales';
import {Dialog} from '../Dialog';

describe('Dialog', () => {
  it('renders a single ui-header when visible', () => {
    const {getAllByTestId} = render(
      <Dialog isVisible title="Confirm">
        <Text>body</Text>
      </Dialog>,
    );
    const headers = getAllByTestId('ui-header');
    expect(headers).toHaveLength(1);
  });

  it('renders nothing when not visible', () => {
    const {queryByTestId} = render(
      <Dialog title="Confirm">
        <Text>body</Text>
      </Dialog>,
    );
    expect(queryByTestId('ui-dialog')).toBeNull();
  });

  it('sets accessibilityViewIsModal={true}, defaults scrim label to l10n.common.dismiss, and dismisses on hardware Back', () => {
    const onDismiss = jest.fn();
    let backHandler: (() => boolean | null | undefined) | undefined;
    const spy = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, handler) => {
        backHandler = handler;
        return {remove: jest.fn()};
      });

    const {getByLabelText, UNSAFE_root} = render(
      <Dialog isVisible title="Confirm" onDismiss={onDismiss}>
        <Text>body</Text>
      </Dialog>,
    );

    const modalContainer = UNSAFE_root.find(
      node => node.props.accessibilityViewIsModal === true,
    );
    expect(modalContainer).toBeTruthy();

    const scrim = getByLabelText(l10n.en.common.dismiss);
    expect(scrim.props.accessibilityRole).toBe('button');
    fireEvent.press(scrim);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    act(() => {
      expect(backHandler?.()).toBe(true);
    });
    expect(onDismiss).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });
});
