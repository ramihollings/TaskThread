import React from 'react';
import {fireEvent, render} from '@testing-library/react-native';
import {Text} from 'react-native';
import {PortraitDock, snapPortrait} from '../PortraitDock';

jest.mock('../../ThreadAvatar/useAnimationGate', () => ({
  useAnimationGate: () => false,
}));

describe('Home avatar docking', () => {
  it('snaps to the nearest anchor within available space', () => {
    expect(
      [-240, -60, -29, 0, 29, 60, 240].map(x => snapPortrait(x, 60)),
    ).toEqual([-60, -60, 0, 0, 0, 60, 60]);
  });
  it('moves with accessibility actions and keeps the customize button usable', () => {
    const press = jest.fn();
    const {getByTestId} = render(
      <PortraitDock size={128} motion={false} onPress={press}>
        <Text>Avatar</Text>
      </PortraitDock>,
    );
    const button = getByTestId('home-presence-customize');
    fireEvent(getByTestId('home-presence-dock'), 'layout', {
      nativeEvent: {layout: {width: 320}},
    });
    for (const [name, text] of [
      ['left', 'Left'],
      ['right', 'Right'],
      ['center', 'Centered'],
    ]) {
      fireEvent(button, 'accessibilityAction', {
        nativeEvent: {actionName: name},
      });
      expect(button.props.accessibilityValue.text).toBe(text);
    }
    expect(press).not.toHaveBeenCalled();
    fireEvent.press(button);
    expect(press).toHaveBeenCalledTimes(1);
  });
});
