import React, {useState} from 'react';
import {BackHandler, Text} from 'react-native';
import {act, render} from '@testing-library/react-native';

import {
  ModalContainmentBackground,
  ModalContainmentProvider,
  ModalSheetContainer,
  useModalContainment,
} from '../ModalContainmentContext';

const TestOverlay: React.FC<{isVisible: boolean; onDismiss?: () => void}> = ({
  isVisible,
  onDismiss,
}) => {
  useModalContainment(isVisible, onDismiss);
  return isVisible ? <Text>Overlay</Text> : null;
};

describe('ModalContainmentContext', () => {
  let backPressHandlers: Array<() => boolean | null | undefined>;
  let removeMock: jest.Mock;
  let addListenerSpy: jest.SpyInstance;

  beforeEach(() => {
    backPressHandlers = [];
    removeMock = jest.fn();
    addListenerSpy = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_eventName, handler) => {
        backPressHandlers.push(handler);
        return {
          remove: () => {
            removeMock();
            backPressHandlers = backPressHandlers.filter(h => h !== handler);
          },
        };
      });
  });

  afterEach(() => {
    addListenerSpy.mockRestore();
  });

  const pressHardwareBack = () => {
    const handler = backPressHandlers[backPressHandlers.length - 1];
    return handler ? handler() : false;
  };

  it('toggles importantForAccessibility and BackHandler listener as overlays open and close', () => {
    const onDismiss = jest.fn();
    const {getByTestId, rerender} = render(
      <ModalContainmentProvider>
        <ModalContainmentBackground>
          <Text>Main Screen</Text>
        </ModalContainmentBackground>
        <TestOverlay isVisible={false} onDismiss={onDismiss} />
      </ModalContainmentProvider>,
    );

    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('auto');
    expect(addListenerSpy).not.toHaveBeenCalled();

    rerender(
      <ModalContainmentProvider>
        <ModalContainmentBackground>
          <Text>Main Screen</Text>
        </ModalContainmentBackground>
        <TestOverlay isVisible={true} onDismiss={onDismiss} />
      </ModalContainmentProvider>,
    );

    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('no-hide-descendants');
    expect(addListenerSpy).toHaveBeenCalledTimes(1);

    rerender(
      <ModalContainmentProvider>
        <ModalContainmentBackground>
          <Text>Main Screen</Text>
        </ModalContainmentBackground>
        <TestOverlay isVisible={false} onDismiss={onDismiss} />
      </ModalContainmentProvider>,
    );

    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('auto');
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(backPressHandlers).toHaveLength(0);
  });

  it('dismisses stacked overlays in LIFO order on hardware Back presses', () => {
    const dismissOrder: string[] = [];

    const StackedHarness = () => {
      const [firstOpen, setFirstOpen] = useState(true);
      const [secondOpen, setSecondOpen] = useState(true);

      return (
        <ModalContainmentProvider>
          <ModalContainmentBackground>
            <Text>Main Screen</Text>
          </ModalContainmentBackground>
          <TestOverlay
            isVisible={firstOpen}
            onDismiss={() => {
              dismissOrder.push('first');
              setFirstOpen(false);
            }}
          />
          <TestOverlay
            isVisible={secondOpen}
            onDismiss={() => {
              dismissOrder.push('second');
              setSecondOpen(false);
            }}
          />
        </ModalContainmentProvider>
      );
    };

    const {getByTestId} = render(<StackedHarness />);

    expect(addListenerSpy).toHaveBeenCalledTimes(1);
    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('no-hide-descendants');

    // First Back closes the top (second) overlay only
    act(() => {
      expect(pressHardwareBack()).toBe(true);
    });
    expect(dismissOrder).toEqual(['second']);
    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('no-hide-descendants');
    expect(removeMock).not.toHaveBeenCalled();

    // Second Back closes the lower (first) overlay and resets background
    act(() => {
      expect(pressHardwareBack()).toBe(true);
    });
    expect(dismissOrder).toEqual(['second', 'first']);
    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('auto');
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(backPressHandlers).toHaveLength(0);
  });

  it('cleans up registration when an open overlay unmounts', () => {
    const {getByTestId, rerender} = render(
      <ModalContainmentProvider>
        <ModalContainmentBackground>
          <Text>Main Screen</Text>
        </ModalContainmentBackground>
        <TestOverlay isVisible={true} onDismiss={jest.fn()} />
      </ModalContainmentProvider>,
    );

    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('no-hide-descendants');

    rerender(
      <ModalContainmentProvider>
        <ModalContainmentBackground>
          <Text>Main Screen</Text>
        </ModalContainmentBackground>
      </ModalContainmentProvider>,
    );

    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('auto');
    expect(removeMock).toHaveBeenCalledTimes(1);
  });

  it('preserves stack order when onDismiss callback identity changes', () => {
    const firstDismissV1 = jest.fn();
    const firstDismissV2 = jest.fn();
    const secondDismiss = jest.fn();

    const {rerender} = render(
      <ModalContainmentProvider>
        <TestOverlay isVisible={true} onDismiss={firstDismissV1} />
        <TestOverlay isVisible={true} onDismiss={secondDismiss} />
      </ModalContainmentProvider>,
    );

    // Re-render first overlay with a new callback reference; second should stay on top
    rerender(
      <ModalContainmentProvider>
        <TestOverlay isVisible={true} onDismiss={firstDismissV2} />
        <TestOverlay isVisible={true} onDismiss={secondDismiss} />
      </ModalContainmentProvider>,
    );

    act(() => {
      pressHardwareBack();
    });

    expect(secondDismiss).toHaveBeenCalledTimes(1);
    expect(firstDismissV2).not.toHaveBeenCalled();
  });

  it('renders ModalSheetContainer with accessibilityViewIsModal={true}', () => {
    const {UNSAFE_root} = render(
      <ModalSheetContainer>
        <Text>Sheet Content</Text>
      </ModalSheetContainer>,
    );

    const containerView = UNSAFE_root.find(
      node => node.props.accessibilityViewIsModal === true,
    );
    expect(containerView).toBeTruthy();
  });
});
