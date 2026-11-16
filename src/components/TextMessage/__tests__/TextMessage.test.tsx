import * as utils from '@flyerhq/react-native-link-preview/lib/utils';
import {fireEventAsync, renderAsync} from '@testing-library/react-native';
import * as React from 'react';
import {Image, Linking} from 'react-native';

import {derivedTextMessage} from '../../../../jest/fixtures';
import {TextMessage} from '../TextMessage';

describe('text message', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    {
      name: 'renders preview image and handles link press',
      link: 'https://github.com/flyerhq/',
      showName: true,
    },
    {
      name: 'renders preview image without https and handles link press',
      link: 'github.com/flyerhq/',
      showName: false,
    },
  ])('$name', async ({link, showName}) => {
    const expectedUrl = 'https://github.com/flyerhq/';
    const imageUrl = 'https://avatars2.githubusercontent.com/u/59206044';
    const previewData = {
      description: 'A preview fetched for this link',
      image: {height: 460, url: imageUrl, width: 460},
      link: expectedUrl,
      title: 'Flyer',
    };
    // Mock only the network boundary; exercise the actual LinkPreview and
    // ParsedText components, including async metadata rendering and URL taps.
    jest.spyOn(utils, 'getPreviewData').mockResolvedValue(previewData);
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const onPreviewDataFetched = jest.fn();
    const screen = await renderAsync(
      <TextMessage
        message={{
          ...derivedTextMessage,
          author: {id: 'newUserId', firstName: 'John'},
          text: link,
        }}
        messageWidth={440}
        onPreviewDataFetched={onPreviewDataFetched}
        showName={showName}
        usePreviewData
      />,
    );

    expect(screen.getByText(previewData.title)).toBeTruthy();
    expect(screen.getByText(previewData.description)).toBeTruthy();
    // This library's decorative Image has no accessible label/accessible
    // flag, so querying an accessibility role would misrepresent its tree.
    expect(screen.UNSAFE_getByType(Image).props.source).toEqual({
      uri: imageUrl,
    });
    expect(onPreviewDataFetched).toHaveBeenCalledWith({
      message: expect.objectContaining({id: derivedTextMessage.id, text: link}),
      previewData,
    });
    expect(screen.queryByText('John') !== null).toBe(showName);

    await fireEventAsync.press(screen.getByText(link));
    expect(openUrl).toHaveBeenCalledTimes(1);
    expect(openUrl).toHaveBeenCalledWith(expectedUrl);
  });

  it('renders and handles email press', async () => {
    const email = 'john@flyer.chat';
    jest.spyOn(utils, 'getPreviewData').mockResolvedValue({});
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const screen = await renderAsync(
      <TextMessage
        message={{
          ...derivedTextMessage,
          author: {id: 'newUserId', firstName: 'John'},
          text: email,
        }}
        messageWidth={440}
        onPreviewDataFetched={jest.fn()}
        showName
        usePreviewData
      />,
    );
    const text = await screen.findByText(email);
    await fireEventAsync.press(text);
    expect(openUrl).toHaveBeenCalledWith(`mailto:${email}`);
  });
});
