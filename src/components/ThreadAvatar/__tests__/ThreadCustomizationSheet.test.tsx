// See threadKnot.test.ts: the repo's AsyncStorage Jest mock wrapper is
// broken (circular self-import), so these tests use an inline mock.
jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
    },
  };
});
import AsyncStorage from '@react-native-async-storage/async-storage';
import {fireEvent, render} from '@testing-library/react-native';
import * as React from 'react';

import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  THREAD_AVATAR_STORAGE_KEY,
} from '../threadKnot';
import {ThreadCustomizationSheet} from '../ThreadCustomizationSheet';

const renderSheet = (onChange = jest.fn()) =>
  render(
    <ThreadCustomizationSheet
      visible
      config={DEFAULT_THREAD_AVATAR_CONFIG}
      onChange={onChange}
      onClose={jest.fn()}
    />,
  );

describe('ThreadCustomizationSheet', () => {
  beforeEach(async () => {
    await AsyncStorage.removeItem(THREAD_AVATAR_STORAGE_KEY);
  });

  it('renders density/motion sliders and all segmented groups', () => {
    const {getByTestId, getByText} = renderSheet();
    expect(getByTestId('thread-customization-content')).toBeTruthy();
    expect(getByTestId('thread-customization-preview')).toBeTruthy();
    expect(getByTestId('thread-density-slider')).toBeTruthy();
    expect(getByTestId('thread-motion-slider')).toBeTruthy();
    expect(getByTestId('thread-pattern-segmented')).toBeTruthy();
    expect(getByTestId('thread-dimension-segmented')).toBeTruthy();
    expect(getByTestId('thread-geometry-segmented')).toBeTruthy();
    expect(getByText('Density')).toBeTruthy();
    expect(getByText('Motion')).toBeTruthy();
  });

  it('changes pattern and persists it', async () => {
    const onChange = jest.fn();
    const {getByText} = renderSheet(onChange);
    fireEvent.press(getByText('Braided'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({pattern: 'BRAIDED'}),
    );
    const stored = JSON.parse(
      (await AsyncStorage.getItem(THREAD_AVATAR_STORAGE_KEY)) ?? '{}',
    );
    expect(stored.pattern).toBe('BRAIDED');
  });

  it('names the native density and motion sliders for screen readers', () => {
    const {getByTestId} = renderSheet();
    expect(
      getByTestId('thread-density-slider').props.accessibilityLabel,
    ).toBe('Density');
    expect(
      getByTestId('thread-motion-slider').props.accessibilityLabel,
    ).toBe('Motion');
  });

  it('changes dimension and geometry via segmented pills', () => {
    const onChange = jest.fn();
    const {getByText} = renderSheet(onChange);
    fireEvent.press(getByText('Origami ribbon'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({dimension: 'ORIGAMI_RIBBON'}),
    );
    fireEvent.press(getByText('2:3 Trefoil'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({geometryPreset: {p: 2, q: 3}}),
    );
  });

  it('changes density through the slider and persists it', async () => {
    const onChange = jest.fn();
    const {getByTestId} = renderSheet(onChange);
    fireEvent(getByTestId('thread-density-slider'), 'valueChange', 20);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({density: 20}),
    );
    const stored = JSON.parse(
      (await AsyncStorage.getItem(THREAD_AVATAR_STORAGE_KEY)) ?? '{}',
    );
    expect(stored.density).toBe(20);
  });

  it('resets to defaults', async () => {
    const onChange = jest.fn();
    const {getByTestId} = renderSheet(onChange);
    fireEvent.press(getByTestId('thread-reset-button'));
    expect(onChange).toHaveBeenCalledWith(DEFAULT_THREAD_AVATAR_CONFIG);
    await expect(
      AsyncStorage.getItem(THREAD_AVATAR_STORAGE_KEY),
    ).resolves.toBe(JSON.stringify(DEFAULT_THREAD_AVATAR_CONFIG));
  });
});
