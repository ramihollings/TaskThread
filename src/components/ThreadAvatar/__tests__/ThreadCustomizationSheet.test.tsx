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
  THREAD_STYLE_PRESETS,
  isLoop,
  type ThreadAvatarConfig,
} from '../threadKnot';
import {threadAvatarPreferences} from '../avatarPreferences';
import {ThreadCustomizationSheet} from '../ThreadCustomizationSheet';

const renderSheet = (
  onChange = jest.fn(),
  onClose = jest.fn(),
  config: ThreadAvatarConfig = DEFAULT_THREAD_AVATAR_CONFIG,
) =>
  render(
    <ThreadCustomizationSheet
      visible
      config={config}
      onChange={onChange}
      onClose={onClose}
    />,
  );

describe('ThreadCustomizationSheet', () => {
  beforeEach(async () => {
    threadAvatarPreferences.resetConfig();
    await threadAvatarPreferences.flush();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('cycles through all eight preview states without changing saved preferences', () => {
    const change = jest.fn();
    const {getByTestId} = renderSheet(change);
    for (const name of [
      'LISTENING',
      'THINKING',
      'SPEAKING',
      'SUCCESS',
      'ERROR',
      'STANDBY',
      'FOCUS',
      'IDLE',
    ]) {
      fireEvent.press(getByTestId('thread-next-expression'));
      expect(getByTestId('thread-expression-' + name)).toBeTruthy();
    }
    expect(change).not.toHaveBeenCalled();
  });

  it('keeps custom colors and geometry behind Advanced', () => {
    const {getByText, getByTestId, queryByTestId, queryByText} = renderSheet();

    for (const label of [
      'Style',
      'Sunrise',
      'Pearl silk',
      'Personality',
      'Curious',
      'Advanced',
      'Reset to defaults',
      'Done',
    ]) {
      expect(getByText(label)).toBeTruthy();
    }

    const expander = getByTestId('thread-advanced-expander');
    expect(expander.props.accessibilityState).toEqual({expanded: false});

    // Advanced controls are hidden until expanded
    expect(queryByTestId('thread-advanced-controls')).toBeNull();
    expect(queryByTestId('thread-speed-slider')).toBeNull();
    expect(queryByTestId('thread-eye-segmented')).toBeNull();
    expect(queryByText('Brushed')).toBeNull();
    expect(queryByText('Primary color')).toBeNull();

    // Specialist jargon is removed
    for (const jargon of [
      'OPTICAL PRESENCE STUDIO',
      'Ocular architecture',
      'Knot topology',
      'Kinematics',
      /edge caustics/i,
      /astroid light-core/i,
    ]) {
      expect(queryByText(jargon)).toBeNull();
    }
  });

  it('reveals fine-tuning pickers and sliders with numeric readouts when Advanced is expanded', () => {
    const {getByText, getByTestId} = renderSheet();
    fireEvent.press(getByTestId('thread-advanced-expander'));

    expect(
      getByTestId('thread-advanced-expander').props.accessibilityState,
    ).toEqual({expanded: true});

    for (const label of [
      'Primary color',
      'Lavender',
      'Preview state',
      'Eyes',
      'Surface finish',
      'Accent color',
      'Material',
      'Brushed',
      'Shape',
      'Pattern',
      'Knot shape',
      'Motion',
      'Movement speed',
      'Movement energy',
    ]) {
      expect(getByText(label)).toBeTruthy();
    }

    for (const id of [
      'thread-attentiveness-slider',
      'thread-eye-size-slider',
      'thread-eye-spacing-slider',
      'thread-core-depth-slider',
      'thread-texture-slider',
      'thread-glow-slider',
      'thread-density-slider',
      'thread-width-slider',
      'thread-depth-slider',
      'thread-speed-slider',
      'thread-motion-slider',
    ]) {
      expect(getByTestId(id).props.accessibilityLabel).toBeTruthy();
      expect(getByTestId(`${id}-input`)).toBeTruthy();
    }
  });

  it('hides eye spacing slider for single-iris eye styles inside Advanced', () => {
    const {getByTestId, queryByTestId} = renderSheet(jest.fn(), jest.fn(), {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      eyeStyle: 'SOUL_IRIS',
    });
    fireEvent.press(getByTestId('thread-advanced-expander'));
    expect(queryByTestId('thread-eye-spacing-slider')).toBeNull();
  });

  it('previews motion profiles independently from custom appearance and sliders', async () => {
    const onChange = jest.fn();
    const config = {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      personality: 'FOCUSED' as const,
      accentColor: '#F3D291',
      motionSpeed: 1.23,
      attentiveness: 0.77,
    };
    const {getByRole, getByText} = renderSheet(onChange, jest.fn(), config);
    expect(
      getByRole('button', {name: 'Focused'}).props.accessibilityState.selected,
    ).toBe(true);
    expect(getByText(/holds eye contact/i)).toBeTruthy();
    const dreamy = getByRole('button', {name: 'Dreamy'});
    expect(dreamy.props.accessibilityHint).toMatch(/orbit/);
    fireEvent.press(dreamy);
    expect(onChange).toHaveBeenLastCalledWith({
      ...config,
      personality: 'DREAMY',
    });
    await act(async () => threadAvatarPreferences.flush());
    expect(
      JSON.parse((await AsyncStorage.getItem(THREAD_AVATAR_STORAGE_KEY))!),
    ).toMatchObject({personality: 'DREAMY'});
  });
  it('keeps a stopped avatar still through a preset and shuffle', () => {
    const onChange = jest.fn();
    const {getByText, getByTestId} = renderSheet(onChange, jest.fn(), {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      motionSpeed: 0,
    });
    expect(getByText(/Motion is paused/)).toBeTruthy();
    fireEvent.press(getByTestId('thread-style-aurora'));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({motionSpeed: 0, personality: 'PLAYFUL'}),
    );
    fireEvent.press(getByTestId('thread-randomize-button'));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({motionSpeed: 0}),
    );
  });
  it('restores the same pearl and two eyes from any advanced shape in every look and shuffle', () => {
    const onChange = jest.fn();
    const {getByTestId} = renderSheet(onChange, jest.fn(), {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      dimension: 'ORIGAMI_RIBBON',
      geometryPreset: {p: 5, q: 8},
      eyeStyle: 'STAR_CORE',
    });
    for (const preset of THREAD_STYLE_PRESETS) {
      fireEvent.press(getByTestId('thread-style-' + preset.id));
      const {config} = threadAvatarPreferences.getSnapshot();
      expect(isLoop(config)).toBe(true);
      expect(config.eyeStyle).toBe('EXPRESSIVE_PAIR');
      expect(onChange).toHaveBeenLastCalledWith(preset.config);
    }
    fireEvent.press(getByTestId('thread-randomize-button'));
    const {config} = threadAvatarPreferences.getSnapshot();
    expect(isLoop(config)).toBe(true);
    expect(config.eyeStyle).toBe('EXPRESSIVE_PAIR');
  });

  it('updates pattern live inside Advanced and serializes the final preference when flushed', async () => {
    const onChange = jest.fn();
    const {getByText, getByTestId} = renderSheet(onChange);
    fireEvent.press(getByTestId('thread-advanced-expander'));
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
    const {getByText, getByTestId} = renderSheet(onChange);
    fireEvent.press(getByTestId('thread-advanced-expander'));
    fireEvent.press(getByText('Lavender'));
    expect(threadAvatarPreferences.getSnapshot().config.baseColor).toBe(
      '#D7C3F1',
    );

    fireEvent.press(getByText('Origami ribbon'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({dimension: 'ORIGAMI_RIBBON'}),
    );
    fireEvent.press(getByText('Open trefoil'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({geometryPreset: {p: 2, q: 3}}),
    );
  });

  it('debounces slider updates, keeps speed independent of energy, and resets every physical choice', async () => {
    jest.useFakeTimers();
    const onChange = jest.fn();
    const {getByTestId} = renderSheet(onChange);
    fireEvent.press(getByTestId('thread-advanced-expander'));

    fireEvent(getByTestId('thread-speed-slider'), 'valueChange', 0);
    // Debounced: should not dispatch before 120ms
    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(120);
    });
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

  it('flushes pending slider changes before closing via Done', () => {
    jest.useFakeTimers();
    const onChange = jest.fn();
    const onClose = jest.fn();
    const {getByTestId} = renderSheet(onChange, onClose);
    fireEvent.press(getByTestId('thread-advanced-expander'));

    fireEvent(getByTestId('thread-density-slider'), 'valueChange', 22);
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.press(getByTestId('thread-done-button'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({density: 22}),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('customizes personality, eye expression, surface texture, accent color, sliders, and live emotes', () => {
    jest.useFakeTimers();
    const onChange = jest.fn();
    const {getByText, getByTestId} = renderSheet(onChange);

    fireEvent.press(getByText('Playful'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({personality: 'PLAYFUL'}),
    );

    fireEvent.press(getByTestId('thread-advanced-expander'));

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
    fireEvent(getByTestId('thread-attentiveness-slider'), 'valueChange', 0.95);
    fireEvent(getByTestId('thread-eye-size-slider'), 'valueChange', 1.15);
    fireEvent(getByTestId('thread-core-depth-slider'), 'valueChange', 0.9);

    act(() => {
      jest.advanceTimersByTime(120);
    });

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({textureIntensity: 0.9}),
    );
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({attentiveness: 0.95}),
    );
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({eyeSize: 1.15}),
    );
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({coreDepth: 0.9}),
    );

    fireEvent.press(getByTestId('thread-emote-pet'));
    fireEvent.press(getByTestId('thread-emote-spin'));
    fireEvent.press(getByTestId('thread-emote-tilt'));
    fireEvent.press(getByTestId('thread-randomize-button'));
    expect(onChange).toHaveBeenCalled();
  });
});
