import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {runInAction} from 'mobx';
import {ttsStore} from '../../../store';
import {ArticleReader} from '../ArticleReader';

const title = 'Field guide';
const text = 'An alpine walk.\n\nA note about [spruce].\n\nThe fox.';
const mount = (content = text) => {
  const clip = jest.fn();
  const view = render(
    <ArticleReader title={title} text={content} onClip={clip} />,
  );
  return {...view, clip};
};

it('keeps clipping explicit and shares only the selected passage', () => {
  const {getByText, queryByText, clip} = mount();
  expect(getByText('1 min read')).toBeTruthy();
  fireEvent.press(getByText('An alpine walk.'));
  expect(clip).not.toHaveBeenCalled();
  fireEvent.press(getByText('The fox.'));
  fireEvent.press(getByText('Clip to knot'));
  expect(clip).toHaveBeenCalledTimes(1);
  expect(clip).toHaveBeenCalledWith('The fox.');
  expect(queryByText('Clip to knot')).toBeNull();
});

it('finds a literal phrase across the article, even beyond the rendered preview', () => {
  const {getByText, queryByText, getByLabelText} = mount(
    'Woods\n\n'.repeat(100) + text,
  );
  expect(queryByText('The fox.')).toBeNull();
  fireEvent.press(getByLabelText('Find in text'));
  const input = getByLabelText('Search passages');
  fireEvent.changeText(input, '[SPRUCE]');
  expect(getByText('[spruce]')).toBeTruthy();
  expect(queryByText('Woods')).toBeNull();
  fireEvent.changeText(input, 'unknown');
  expect(getByText('No matching passages')).toBeTruthy();
  fireEvent.press(getByLabelText('Close find'));
  expect(getByText('Read more')).toBeTruthy();
});

it('adjusts reading size and drops stale selections when the source changes', () => {
  const {getByText, getByLabelText, rerender, queryByText, clip} = mount();
  fireEvent.press(getByLabelText('Larger text'));
  expect(getByText('The fox.')).toHaveStyle({fontSize: 20});
  fireEvent.press(getByText('The fox.'));
  rerender(<ArticleReader title={title} text="No quotes yet." onClip={clip} />);
  expect(queryByText('Clip to knot')).toBeNull();
  expect(clip).not.toHaveBeenCalled();
});

it('only plays an excerpt with a downloaded voice and never uses the system or cloud', () => {
  runInAction(() => {
    ttsStore.userTTSOverride = true;
    ttsStore.currentVoice = {engine: 'system', id: 'sys', name: 'OS'};
  });
  const {getByText, queryByText, unmount} = mount();
  fireEvent.press(getByText('The fox.'));
  expect(queryByText('Listen')).toBeNull();
  unmount();

  runInAction(() => {
    ttsStore.currentVoice = {engine: 'kitten', id: 'local', name: 'Local'};
  });
  const withVoice = mount();
  fireEvent.press(withVoice.getByText('The fox.'));
  fireEvent.press(withVoice.getByText('Listen'));
  expect(ttsStore.play).toHaveBeenCalledWith(
    expect.stringMatching(/^reader-/),
    'The fox.',
  );
  withVoice.unmount();
  runInAction(() => {
    ttsStore.userTTSOverride = null;
    ttsStore.currentVoice = null;
  });
});

it('keeps long unbroken passages intact when selecting near a surrogate pair', () => {
  const content = 'L'.repeat(999) + '🐦S';
  const {getByText, clip} = mount(content);
  fireEvent.press(getByText('🐦S'));
  fireEvent.press(getByText('Clip to knot'));
  expect(clip).toHaveBeenCalledWith('🐦S');
});

it('remembers only line spacing across items without saving text or searches', async () => {
  await AsyncStorage.clear();
  const writes = jest.spyOn(AsyncStorage, 'setItem');
  writes.mockClear();
  try {
    const view = mount();
    fireEvent.press(view.getByLabelText('Wide line spacing'));
    fireEvent.press(view.getByLabelText('Find in text'));
    fireEvent.changeText(view.getByLabelText('Search passages'), 'fox');
    expect(
      view.getByLabelText('Wide line spacing').props.accessibilityState
        .selected,
    ).toBe(true);
    expect(writes.mock.calls).toEqual([['thread.reader.spacing.v1', 'wide']]);
    view.unmount();
    const next = mount('Different article.');
    await waitFor(() =>
      expect(next.getByText('Different article.')).toHaveStyle({
        lineHeight: 35,
      }),
    );
    expect(next.queryByLabelText('Search passages')).toBeNull();
    fireEvent.press(next.getByLabelText('Wide line spacing'));
    expect(next.getByText('Different article.')).toHaveStyle({lineHeight: 28});
  } finally {
    writes.mockRestore();
    await AsyncStorage.clear();
  }
});
