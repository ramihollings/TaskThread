import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {readPublic} from '../../../services/interests/store';
import {
  applyContentPolicy,
  isContentNetworkAllowed,
} from '../../../services/privacy/contentPolicy';
import {StoryArt} from '../StoryArt';

jest.mock('../../../services/interests/store', () => ({readPublic: jest.fn()}));
jest.mock('@react-navigation/native', () => ({useNavigation: () => ({})}));

const read = jest.mocked(readPublic);
const initial = AppState.currentState;
const previous = isContentNetworkAllowed();
const image = 'data:image/webp;base64,AAAA';
const story = {
  title: 'Life on Mars',
  kind: 'Space',
  url: 'https://images.example/photo',
  automatic: false,
};
const allow = (value: boolean) =>
  act(() => applyContentPolicy({hydrated: true, localOnly: !value}));

beforeEach(() => {
  AppState.currentState = 'active';
  allow(true);
});
afterEach(() => {
  allow(false);
  allow(previous);
  AppState.currentState = initial;
  jest.restoreAllMocks();
  read.mockReset();
});

it('keeps missing and unsafe URLs illustrated locally, even with auto previews', () => {
  const view = render(<StoryArt {...story} url={undefined} automatic />);
  for (const url of [
    'http://images.example/pic',
    'file:///secret.jpeg',
    'https://192.168.1.2/private.jpg',
    'https://camera.internal/picture',
    'https://me:pw@images.example/',
  ]) {
    view.rerender(<StoryArt {...story} url={url} automatic />);
    expect(view.queryByRole('button')).toBeNull();
  }
  expect(read).not.toHaveBeenCalled();
});

it('waits for a tap and only renders bytes returned by the public reader', async () => {
  read
    .mockResolvedValueOnce('https://ignored.example/unsafe')
    .mockResolvedValueOnce(image);
  const view = render(<StoryArt {...story} />);
  expect(read).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Show image'));
  fireEvent.press(await view.findByText('Retry image'));
  const preview = await view.findByLabelText('Story preview');
  expect(preview.props.source).toEqual({uri: image});
  expect(read).toHaveBeenLastCalledWith(story.url, true, expect.anything());
  view.rerender(
    <StoryArt {...story} url="https://images.example/other" compact />,
  );
  expect(view.queryByLabelText('Story preview')).toBeNull();
  expect(view.getByLabelText('Show image for Life on Mars')).toBeTruthy();
  expect(read).toHaveBeenCalledTimes(2);
});

it('cancels on background, local-only and unmount', async () => {
  const changes = jest.spyOn(AppState, 'addEventListener');
  read.mockImplementation(() => new Promise(() => {}));
  const view = render(<StoryArt {...story} automatic />);
  const change = changes.mock.calls.find(([kind]) => kind === 'change')![1] as (
    state: string,
  ) => void;
  act(() => change('background'));
  expect(read.mock.calls[0][2]?.aborted).toBe(true);
  act(() => change('active'));
  allow(false);
  expect(read.mock.calls[1][2]?.aborted).toBe(true);
  expect(view.queryByRole('button')).toBeNull();
  allow(true);
  view.unmount();
  expect(read.mock.calls[2][2]?.aborted).toBe(true);
});

it('reuses local preview bytes across layouts and evicts them on privacy changes', async () => {
  read.mockResolvedValue(image);
  const view = render(<StoryArt {...story} automatic />);
  await view.findByLabelText('Story preview');
  view.unmount();
  const other = render(<StoryArt {...story} compact automatic />);
  expect(other.getByLabelText('Story preview')).toBeTruthy();
  expect(read).toHaveBeenCalledTimes(1);
  allow(false);
  expect(other.queryByLabelText('Story preview')).toBeNull();
  allow(true);
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
});
