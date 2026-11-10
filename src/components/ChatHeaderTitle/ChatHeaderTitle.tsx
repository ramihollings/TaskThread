import React, {useContext, useEffect, useState} from 'react';
import {View} from 'react-native';
import {observer} from 'mobx-react';
import {Text} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {styles} from './styles';
import {chatSessionStore, modelStore} from '../../store';
import {L10nContext} from '../../utils';
import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  ThreadAvatar,
  ThreadCustomizationSheet,
  loadThreadAvatarConfig,
  useThreadAvatarState,
  type ThreadAvatarConfig,
} from '../ThreadAvatar';

export const ChatHeaderTitle: React.FC = observer(() => {
  const l10n = useContext(L10nContext);
  const activeSessionId = chatSessionStore.activeSessionId;
  const activeSession = chatSessionStore.sessions.find(
    session => session.id === activeSessionId,
  );
  const activeModel = modelStore.activeModel;
  const theme = useTheme();
  const {aiState} = useThreadAvatarState();
  const [avatarConfig, setAvatarConfig] = useState<ThreadAvatarConfig>(
    DEFAULT_THREAD_AVATAR_CONFIG,
  );
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);

  useEffect(() => {
    let mounted = true;
    void loadThreadAvatarConfig().then(loaded => {
      if (mounted) {
        setAvatarConfig(loaded);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <View style={styles.row}>
      <ThreadAvatar
        size={28}
        config={avatarConfig}
        aiState={aiState}
        onPress={() => setAvatarSheetVisible(true)}
        onLongPress={() => setAvatarSheetVisible(true)}
      />
      <View style={styles.container}>
        <Text numberOfLines={1} variant="titleSmall">
          {activeSession?.title || l10n.components.chatHeaderTitle.defaultTitle}
        </Text>
        {activeModel?.name && (
          <Text
            numberOfLines={1}
            variant="bodySmall"
            style={{
              ...theme.typography.statusLabel,
              color: theme.colors.textSecondary,
            }}>
            {activeModel?.name}
          </Text>
        )}
      </View>
      <ThreadCustomizationSheet
        visible={avatarSheetVisible}
        config={avatarConfig}
        onChange={setAvatarConfig}
        onClose={() => setAvatarSheetVisible(false)}
      />
    </View>
  );
});
