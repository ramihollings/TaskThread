import * as React from 'react';
import {StyleSheet, View} from 'react-native';
import {MessageType, Theme} from '../../utils/types';
import {ThreadAvatar, useThreadAvatarConfig} from '../ThreadAvatar';

/** Historical author pictures remain in exported data; the personal Thread is the UI identity. */
export const Avatar = React.memo(
  ({
    currentUserIsAuthor,
    showAvatar,
    showUserAvatars,
  }: {
    author: MessageType.Any['author'];
    currentUserIsAuthor: boolean;
    showAvatar: boolean;
    showUserAvatars?: boolean;
    theme: Theme;
  }) => {
    const {config} = useThreadAvatarConfig();
    return !currentUserIsAuthor && showUserAvatars ? (
      <View testID="AvatarContainer" style={styles.container}>
        {showAvatar ? (
          <ThreadAvatar
            size={32}
            config={config}
            paused
            testID="assistant-message-avatar"
          />
        ) : (
          <View style={styles.placeholder} />
        )}
      </View>
    ) : null;
  },
);
const styles = StyleSheet.create({
  container: {marginRight: 8},
  placeholder: {width: 32},
});
