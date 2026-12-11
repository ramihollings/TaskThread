import React from 'react';
import {BackHandler, Text} from 'react-native';

import {act, fireEvent, render} from '../../../../jest/test-utils';
import {ModalContainmentBackground} from '../../../contexts/ModalContainmentContext';
import {l10n} from '../../../locales';
import {CustomBackdrop} from '../CustomBackdrop';
import {Sheet} from '../Sheet';

describe('Sheet', () => {
  let backPressHandlers: Array<() => boolean | null | undefined>;
  let addListenerSpy: jest.SpyInstance;

  beforeEach(() => {
    backPressHandlers = [];
    addListenerSpy = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_eventName, handler) => {
        backPressHandlers.push(handler);
        return {
          remove: () => {
            backPressHandlers = backPressHandlers.filter(h => h !== handler);
          },
        };
      });
  });

  afterEach(() => {
    addListenerSpy.mockRestore();
  });

  it('applies modal containment, accessible={false}, header role, and localized close label', () => {
    const onClose = jest.fn();
    const {getByRole, getByTestId, UNSAFE_root} = render(
      <>
        <ModalContainmentBackground>
          <Text>Background</Text>
        </ModalContainmentBackground>
        <Sheet isVisible title="Sheet Title" onClose={onClose}>
          <Text>Body</Text>
        </Sheet>
      </>,
      {withBottomSheetProvider: true, withSafeArea: true},
    );

    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('no-hide-descendants');

    const modalNode = UNSAFE_root.find(
      node =>
        node.props.accessibilityViewIsModal === true &&
        node.props.accessible === false,
    );
    expect(modalNode).toBeTruthy();

    const header = getByRole('header');
    expect(header.props.children).toBe('Sheet Title');

    const closeBtn = getByTestId('sheet-close-button');
    expect(closeBtn.props.accessibilityRole).toBe('button');
    expect(closeBtn.props.accessibilityLabel).toBe(l10n.en.common.close);

    fireEvent.press(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('dismisses stacked sheets in LIFO order on hardware Back press', () => {
    const onCloseLower = jest.fn();
    const onCloseTop = jest.fn();

    const {rerender} = render(
      <>
        <Sheet isVisible title="Lower Sheet" onClose={onCloseLower}>
          <Text>Lower</Text>
        </Sheet>
        <Sheet isVisible title="Top Sheet" onClose={onCloseTop}>
          <Text>Top</Text>
        </Sheet>
      </>,
      {withBottomSheetProvider: true, withSafeArea: true},
    );

    act(() => {
      backPressHandlers[backPressHandlers.length - 1]?.();
    });
    expect(onCloseTop).toHaveBeenCalledTimes(1);
    expect(onCloseLower).not.toHaveBeenCalled();

    rerender(
      <>
        <Sheet isVisible title="Lower Sheet" onClose={onCloseLower}>
          <Text>Lower</Text>
        </Sheet>
        <Sheet isVisible={false} title="Top Sheet" onClose={onCloseTop}>
          <Text>Top</Text>
        </Sheet>
      </>,
    );

    act(() => {
      backPressHandlers[backPressHandlers.length - 1]?.();
    });
    expect(onCloseLower).toHaveBeenCalledTimes(1);
  });
});

describe('CustomBackdrop', () => {
  it('exposes localized dismiss label, role, and hint', () => {
    const {UNSAFE_root} = render(
      <CustomBackdrop
        animatedIndex={{value: 0} as any}
        animatedPosition={{value: 0} as any}
      />,
    );

    const backdrop = UNSAFE_root.find(
      node => node.props.accessibilityLabel === l10n.en.common.dismiss,
    );
    expect(backdrop).toBeTruthy();
    expect(backdrop.props.accessibilityRole).toBe('button');
    expect(backdrop.props.accessibilityHint).toBeTruthy();
  });
});
