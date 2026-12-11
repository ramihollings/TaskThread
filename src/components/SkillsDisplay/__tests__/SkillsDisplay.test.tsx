import React from 'react';
import {StyleSheet} from 'react-native';

import {fireEvent, render} from '../../../../jest/test-utils';

import {SkillsDisplay} from '../SkillsDisplay';

describe('SkillsDisplay', () => {
  const visionModel = {
    capabilities: ['vision'],
    supportsMultimodal: true,
  };

  it('renders vision and projection warning badges as separate siblings with 24x24 dp touch targets and non-overlapping hitSlop', () => {
    const onVisionPress = jest.fn();
    const onProjectionWarningPress = jest.fn();

    const {getByTestId} = render(
      <SkillsDisplay
        model={visionModel}
        onVisionPress={onVisionPress}
        hasProjectionModelWarning={true}
        onProjectionWarningPress={onProjectionWarningPress}
        visionEnabled={true}
      />,
    );

    const visionBadge = getByTestId('vision-skill-touchable');
    const warningBadge = getByTestId('projection-warning-badge');

    // Warning badge must not be nested inside vision-skill-touchable
    let ancestor = warningBadge.parent;
    while (ancestor) {
      expect(ancestor.props?.testID).not.toBe('vision-skill-touchable');
      ancestor = ancestor.parent;
    }

    const visionStyle = StyleSheet.flatten(visionBadge.props.style);
    expect(visionStyle.minWidth).toBeGreaterThanOrEqual(24);
    expect(visionStyle.minHeight).toBeGreaterThanOrEqual(24);
    expect(visionStyle.padding).toBe(4);
    expect(visionBadge.props.hitSlop).toEqual({
      top: 6,
      bottom: 6,
      left: 2,
      right: 2,
    });

    const warningStyle = StyleSheet.flatten(warningBadge.props.style);
    expect(warningStyle.minWidth).toBeGreaterThanOrEqual(24);
    expect(warningStyle.minHeight).toBeGreaterThanOrEqual(24);
    expect(warningStyle.padding).toBe(4);
    expect(warningStyle.marginLeft).toBe(8);
    expect(warningBadge.props.hitSlop).toEqual({
      top: 6,
      bottom: 6,
      left: 2,
      right: 2,
    });

    fireEvent.press(visionBadge);
    expect(onVisionPress).toHaveBeenCalledTimes(1);
    expect(onProjectionWarningPress).not.toHaveBeenCalled();

    fireEvent.press(warningBadge);
    expect(onProjectionWarningPress).toHaveBeenCalledTimes(1);
    expect(onVisionPress).toHaveBeenCalledTimes(1);
  });

  it('renders non-clickable vision badge when onVisionPress is omitted', () => {
    const {queryByTestId, getByText} = render(
      <SkillsDisplay model={visionModel} />,
    );

    expect(queryByTestId('vision-skill-touchable')).toBeNull();
    expect(getByText('Vision')).toBeTruthy();
  });
});
