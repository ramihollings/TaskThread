jest.mock('@react-native-async-storage/async-storage', () => {
  const values: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => values[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        values[key] = value;
      }),
    },
  };
});
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, render} from '@testing-library/react-native';
import * as React from 'react';
import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  THREAD_AVATAR_STORAGE_KEY,
} from '../threadKnot';
import {threadAvatarPreferences} from '../avatarPreferences';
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
    threadAvatarPreferences.resetConfig();
    await threadAvatarPreferences.flush();
  });
  it('offers curated materials, palettes and separate speed and energy controls', () => {
    const {getByText, getByTestId} = renderSheet();
    for (const label of [
      'Champagne filament',
      'Pearl silk',
      'Brushed',
      'Lavender',
      'Movement speed',
      'Movement energy',
    ]) {
      expect(getByText(label)).toBeTruthy();
    }
    for (const id of [
      'thread-speed-slider',
      'thread-glow-slider',
      'thread-depth-slider',
      'thread-width-slider',
      'thread-density-slider',
      'thread-motion-slider',
    ]) {
      expect(getByTestId(id).props.accessibilityLabel).toBeTruthy();
    }
  });
  it('applies curated appearances to the shared source and supplied controlled callback', () => {
    const onChange = jest.fn();
    const {getByTestId} = renderSheet(onChange);
    fireEvent.press(getByTestId('thread-style-ribbon'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        dimension: 'ORIGAMI_RIBBON',
        material: 'BRUSHED',
      }),
    );
    expect(threadAvatarPreferences.getSnapshot().config).toMatchObject({
      dimension: 'ORIGAMI_RIBBON',
      material: 'BRUSHED',
    });
  });
  it('updates pattern live and serializes the final preference when flushed', async () => {
    const onChange = jest.fn();
    const {getByText} = renderSheet(onChange);
    fireEvent.press(getByText('Braided'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({pattern: 'BRAIDED'}),
    );
    await act(async () => threadAvatarPreferences.flush());
    expect(
      JSON.parse((await AsyncStorage.getItem(THREAD_AVATAR_STORAGE_KEY))!),
    ).toMatchObject({pattern: 'BRAIDED'});
  });
  it('changes construction, geometry and palette without discarding compatibility fields', () => {
    const onChange = jest.fn();
    const {getByText} = renderSheet(onChange);
    fireEvent.press(getByText('Origami ribbon'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({dimension: 'ORIGAMI_RIBBON'}),
    );
    fireEvent.press(getByText('Open trefoil'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({geometryPreset: {p: 2, q: 3}}),
    );
    fireEvent.press(getByText('Lavender'));
    expect(threadAvatarPreferences.getSnapshot().config.baseColor).toBe(
      '#D7C3F1',
    );
  });
  it('keeps speed independent of energy and resets every physical choice', async () => {
    const onChange = jest.fn();
    const {getByTestId} = renderSheet(onChange);
    fireEvent(getByTestId('thread-speed-slider'), 'valueChange', 0);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        motionSpeed: 0,
        motionChaos: DEFAULT_THREAD_AVATAR_CONFIG.motionChaos,
      }),
    );
    fireEvent.press(getByTestId('thread-reset-button'));
    expect(onChange).toHaveBeenLastCalledWith(DEFAULT_THREAD_AVATAR_CONFIG);
    await act(async () => threadAvatarPreferences.flush());
    expect(threadAvatarPreferences.getSnapshot().config).toEqual(
      DEFAULT_THREAD_AVATAR_CONFIG,
    );
  });
  it('customizes personality, eye expression, surface texture, dual-tone rim accent and live emotes', () => {
    const onChange = jest.fn();
    const {getByText, getByTestId} = renderSheet(onChange);

    fireEvent.press(getByText('Playful'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({personality: 'PLAYFUL'}),
    );

    fireEvent.press(getByText('Star core'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({eyeStyle: 'STAR_CORE'}),
    );

    fireEvent.press(getByText('Spun silk'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({texture: 'SILK_WEAVE'}),
    );

    fireEvent.press(getByText('Rose Prism'));
    expect(threadAvatarPreferences.getSnapshot().config.accentColor).toBe(
      '#F472B6',
    );

    fireEvent(getByTestId('thread-texture-slider'), 'valueChange', 0.9);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({textureIntensity: 0.9}),
    );

    fireEvent(getByTestId('thread-attentiveness-slider'), 'valueChange', 0.95);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({attentiveness: 0.95}),
    );

    fireEvent(getByTestId('thread-eye-size-slider'), 'valueChange', 1.15);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({eyeSize: 1.15}),
    );

    fireEvent(getByTestId('thread-core-depth-slider'), 'valueChange', 0.9);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({coreDepth: 0.9}),
    );

    fireEvent.press(getByTestId('thread-emote-pet'));
    fireEvent.press(getByTestId('thread-emote-spin'));
    fireEvent.press(getByTestId('thread-emote-tilt'));
    fireEvent.press(getByTestId('thread-randomize-button'));
    expect(onChange).toHaveBeenCalled();
  });

  it('keeps per-Pal edits and resets scoped without mutating global preferences when persistGlobal is false', () => {
    const onChange = jest.fn();
    const onReset = jest.fn();
    const initialGlobal = threadAvatarPreferences.getSnapshot().config;

    const {getByTestId, getByText} = render(
      <ThreadCustomizationSheet
        visible
        config={DEFAULT_THREAD_AVATAR_CONFIG}
        onChange={onChange}
        onReset={onReset}
        onClose={jest.fn()}
        title="Lookie's look"
        resetLabel="Reset to default"
        persistGlobal={false}
      />,
    );

    fireEvent.press(getByTestId('thread-style-ribbon'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        dimension: 'ORIGAMI_RIBBON',
        material: 'BRUSHED',
      }),
    );
    expect(threadAvatarPreferences.getSnapshot().config).toEqual(initialGlobal);

    fireEvent.press(getByText('Reset to default'));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(threadAvatarPreferences.getSnapshot().config).toEqual(initialGlobal);
  });
});
