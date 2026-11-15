import {render} from '@testing-library/react-native';
import * as React from 'react';

import {user} from '../../../../jest/fixtures';
import {Avatar} from '../Avatar';
import {lightTheme} from '../../../utils/theme';

describe('avatar', () => {
  it(`should render container with a placeholder`, () => {
    expect.assertions(1);
    const {getByTestId} = render(
      <Avatar
        author={user}
        currentUserIsAuthor={false}
        showAvatar={false}
        showUserAvatars
        theme={lightTheme}
      />,
    );
    expect(getByTestId('AvatarContainer')).toBeDefined();
  });

  it('uses the personal Thread identity for a named assistant', () => {
    expect.assertions(1);
    const authorWithName = {...user, firstName: 'John'};
    const {getByTestId} = render(
      <Avatar
        author={authorWithName}
        currentUserIsAuthor={false}
        showAvatar
        showUserAvatars
        theme={lightTheme}
      />,
    );
    expect(getByTestId('assistant-message-avatar')).toBeDefined();
  });

  it('does not restore legacy Pal photographs from saved message authors', () => {
    expect.assertions(2);
    const imageUrl = 'https://avatars.githubusercontent.com/u/14123304?v=4';
    const {getByTestId, queryByTestId} = render(
      <Avatar
        author={{
          ...user,
          imageUrl,
        }}
        currentUserIsAuthor={false}
        showAvatar
        showUserAvatars
        theme={lightTheme}
      />,
    );
    expect(queryByTestId('avatar-image')).toBeNull();
    expect(getByTestId('assistant-message-avatar')).toBeDefined();
  });
});
