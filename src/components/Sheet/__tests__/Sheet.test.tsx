import React from 'react';
import {Text} from 'react-native';

import {fireEvent, render} from '../../../../jest/test-utils';
import {Sheet} from '../Sheet';

describe('Sheet', () => {
  it('exposes accessibilityRole="header" on the sheet title while keeping close button interactive', () => {
    const onClose = jest.fn();
    const {getByRole, getByTestId, getByText} = render(
      <Sheet isVisible title="Model settings" onClose={onClose}>
        <Text>Sheet body</Text>
      </Sheet>,
      {withBottomSheetProvider: true, withSafeArea: true},
    );

    const heading = getByRole('header', {name: 'Model settings'});
    expect(heading).toBeTruthy();
    expect(getByText('Model settings').props.accessibilityRole).toBe('header');

    const closeBtn = getByTestId('sheet-close-button');
    expect(closeBtn.props.accessibilityRole).toBe('button');
    fireEvent.press(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps accessible={false} on BottomSheetModal for iOS Appium compatibility', () => {
    const {UNSAFE_getByProps} = render(
      <Sheet isVisible title="Pal details">
        <Text>Body</Text>
      </Sheet>,
      {withBottomSheetProvider: true, withSafeArea: true},
    );

    expect(UNSAFE_getByProps({accessible: false})).toBeTruthy();
  });
});
