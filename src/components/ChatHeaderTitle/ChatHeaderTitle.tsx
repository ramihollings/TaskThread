import React, {useContext, useState} from 'react';
import {View} from 'react-native';
import {observer} from 'mobx-react';
import {Text} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {styles} from './styles';
import {chatSessionStore, modelStore} from '../../store';
import {L10nContext} from '../../utils';
import {
  ThreadAvatar,
  ThreadCustomizationSheet,
  useThreadAvatarState,
  useThreadAvatarConfig,
} from '../ThreadAvatar';

export const ChatHeaderTitle: React.FC = observer(() => {
  const l10n = useContext(L10nContext);
  const activeSessionId = chatSessionStore.activeSessionId;
  const activeSession = chatSessionStore.sessions.find(
    session => session.id === activeSessionId,
  );
  const activeModel = modelStore.activeModel;
  const theme = useTheme();
  const {aiState, audioAmplitude} = useThreadAvatarState();
  const {config: avatarConfig, updateConfig} = useThreadAvatarConfig();
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);

  return (
    <View style={styles.row}>
      <ThreadAvatar
        size={56}
        config={avatarConfig}
        aiState={aiState}
        audioAmplitude={audioAmplitude}
        onPress={() => setAvatarSheetVisible(true)}
        onLongPress={() => setAvatarSheetVisible(true)}
      />
      <View style={styles.container}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          variant="titleMedium"
          style={{color: theme.colors.onSurface}}>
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
        onChange={updateConfig}
        onClose={() => setAvatarSheetVisible(false)}
      />
    </View>
  );
});
