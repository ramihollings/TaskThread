import * as React from 'react';
import {StyleSheet, View} from 'react-native';
import {observer} from 'mobx-react';
import {chatSessionStore, palStore} from '../../store';
import {MessageType, Theme} from '../../utils/types';
import {ThreadAvatar, useResolvedThreadAvatarConfig} from '../ThreadAvatar';

/** Historical author pictures remain in exported data; the active Thread persona is the UI identity. */
export const Avatar = observer(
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
    const activePalId = chatSessionStore?.activePalId;
    const activePal = activePalId
      ? palStore?.getPalById?.(activePalId)
      : undefined;
    const {config} = useResolvedThreadAvatarConfig(activePal?.avatarConfig);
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
