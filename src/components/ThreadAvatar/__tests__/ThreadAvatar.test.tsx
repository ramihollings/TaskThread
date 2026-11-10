import {fireEvent, render} from '@testing-library/react-native';
import * as React from 'react';

import {DEFAULT_THREAD_AVATAR_CONFIG} from '../threadKnot';
import {ThreadAvatar} from '../ThreadAvatar';

describe('ThreadAvatar', () => {
  it('renders one strand path per density step plus glow paths', () => {
    const {getByTestId, queryByTestId} = render(
      <ThreadAvatar size={100} config={DEFAULT_THREAD_AVATAR_CONFIG} />,
    );
    expect(getByTestId('thread-avatar')).toBeTruthy();
    expect(getByTestId('thread-avatar-svg')).toBeTruthy();
    for (let i = 0; i < DEFAULT_THREAD_AVATAR_CONFIG.density; i++) {
      expect(getByTestId(`thread-strand-${i}`)).toBeTruthy();
    }
    // GLOWING_FIBERS: 3 background glow paths + radial floor bloom (size >= 56).
    expect(getByTestId('thread-glow-0')).toBeTruthy();
    expect(getByTestId('thread-glow-4')).toBeTruthy();
    expect(getByTestId('thread-glow-8')).toBeTruthy();
    expect(queryByTestId('thread-glow-1')).toBeNull();
    expect(getByTestId('thread-floor-bloom')).toBeTruthy();
  });

  it('renders no glow paths for ORIGAMI_RIBBON and renders bevel ribbon edges', () => {
    const {getByTestId, queryByTestId} = render(
      <ThreadAvatar
        size={100}
        config={{...DEFAULT_THREAD_AVATAR_CONFIG, dimension: 'ORIGAMI_RIBBON'}}
      />,
    );
    expect(queryByTestId('thread-glow-0')).toBeNull();
    expect(getByTestId('thread-ribbon-edge-0')).toBeTruthy();
  });

  it('renders dark carrier tracks under non-SOLID patterns', () => {
    const {getByTestId} = render(
      <ThreadAvatar
        size={100}
        config={{...DEFAULT_THREAD_AVATAR_CONFIG, pattern: 'DASHED'}}
      />,
    );
    expect(getByTestId('thread-track-0')).toBeTruthy();
  });

  it('carries the spec stroke props on each strand', () => {
    const {getByTestId} = render(
      <ThreadAvatar
        size={100}
        config={{...DEFAULT_THREAD_AVATAR_CONFIG, pattern: 'DASHED'}}
      />,
    );
    const strand = getByTestId('thread-strand-0');
    // RN normalizes the color prop in Jest (processed-color object),
    // so only assert it is present; the raw value is covered by
    // getStrandStroke / config tests in threadKnot.test.ts.
    expect(strand.props.stroke).toBeTruthy();
    expect(strand.props.strokeWidth).toBe(2);
    // react-native-svg parses the dash string into an array in Jest.
    expect(strand.props.strokeDasharray).toEqual(['16', '12']);
    expect(typeof strand.props.d).toBe('string');
    expect(strand.props.d.startsWith('M')).toBe(true);
  });

  it('honours a custom density', () => {
    const {getByTestId, queryByTestId} = render(
      <ThreadAvatar
        size={100}
        config={{...DEFAULT_THREAD_AVATAR_CONFIG, density: 4}}
      />,
    );
    expect(getByTestId('thread-strand-3')).toBeTruthy();
    expect(queryByTestId('thread-strand-4')).toBeNull();
  });

  it('fires onPress and onLongPress', () => {
    const onPress = jest.fn();
    const onLongPress = jest.fn();
    const {getByTestId} = render(
      <ThreadAvatar
        size={100}
        config={DEFAULT_THREAD_AVATAR_CONFIG}
        onPress={onPress}
        onLongPress={onLongPress}
      />,
    );
    fireEvent.press(getByTestId('thread-avatar'));
    expect(onPress).toHaveBeenCalledTimes(1);
    fireEvent(getByTestId('thread-avatar'), 'onLongPress');
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });
});
