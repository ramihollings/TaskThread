import React from 'react';
import {Alert, Share} from 'react-native';
import {fireEvent, render} from '@testing-library/react-native';
import {FeedLists} from '../FeedLists';

afterEach(() => {
  jest.restoreAllMocks();
});

it('previews a list without subscribing and follows only the chosen publisher', () => {
  const props = {sources: [], allowed: false, busy: false, follow: jest.fn()};
  const view = render(<FeedLists {...props} />);
  fireEvent.press(view.getByText('Feed lists · OPML'));
  fireEvent.changeText(
    view.getByLabelText('OPML text'),
    '<opml><body><outline xmlUrl="https://journal.example/rss"/><outline xmlUrl="https://ocean.example/feed"/></body></opml>',
  );
  fireEvent.press(view.getByText('Preview feeds'));
  const selected = 'Follow https://ocean.example/feed';
  fireEvent.press(view.getByLabelText(selected));
  expect(props.follow).not.toHaveBeenCalled();
  view.rerender(<FeedLists {...props} allowed />);
  expect(props.follow).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText(selected));
  expect(props.follow).toHaveBeenCalledTimes(1);
  expect(props.follow).toHaveBeenCalledWith({
    name: 'ocean.example',
    url: 'https://ocean.example/feed',
  });
});

it('shares only after showing the exact public list in a privacy reminder', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({action: Share.sharedAction});
  const sources = [
    {name: 'private reading', url: 'https://science.example/rss'},
    {name: 'search', url: 'https://news.example/feed?q=private'},
  ];
  const view = render(
    <FeedLists sources={sources} allowed busy={false} follow={jest.fn()} />,
  );
  fireEvent.press(view.getByText('Feed lists · OPML'));
  fireEvent.press(view.getByText('Export followed feeds'));
  expect(share).not.toHaveBeenCalled();
  const [, description, actions] = alert.mock.calls[0];
  expect(description).toContain('https://science.example/rss');
  expect(description).not.toContain('news.example');
  actions?.find(button => button.text === 'Share OPML')?.onPress?.();
  expect(share.mock.calls[0][0].message).toContain(
    'xmlUrl="https://science.example/rss"',
  );
  expect(share.mock.calls[0][0].message).not.toContain('private');
});
