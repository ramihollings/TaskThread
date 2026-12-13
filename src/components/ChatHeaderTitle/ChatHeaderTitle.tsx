import React, {useState} from 'react';
import {View} from 'react-native';
import {observer} from 'mobx-react';
import {Text} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {styles} from './styles';
import {chatSessionStore, modelStore, palStore} from '../../store';
import {ModelOrigin} from '../../utils/types';
import {hasVideoCapability} from '../../utils/pal-capabilities';
import {
  ThreadAvatar,
  ThreadCustomizationSheet,
  useThreadAvatarState,
  useThreadAvatarConfig,
} from '../ThreadAvatar';

export const ChatHeaderTitle: React.FC = observer(() => {
  const activeSessionId = chatSessionStore.activeSessionId;
  const activeSession = chatSessionStore.sessions.find(
    session => session.id === activeSessionId,
  );
  const activeModel = modelStore.activeModel;
  const activePalId = chatSessionStore.activePalId;
  const activePal = activePalId
    ? palStore.pals.find(p => p.id === activePalId)
    : undefined;
  const hasMessages =
    (chatSessionStore.currentSessionMessages?.length ?? 0) > 0;
  const isVideoPal = Boolean(activePal && hasVideoCapability(activePal));
  const hasActiveGreeting = Boolean(
    modelStore.activeModelId && activePal?.greeting?.text,
  );
  // Hide the header avatar while ChatEmptyPlaceholder (or VideoPalEmptyPlaceholder)
  // mounts its own full-size ThreadAvatar so at most one ThreadAvatar mounts at a time.
  const showHeaderAvatar = hasMessages || (!isVideoPal && hasActiveGreeting);

  const theme = useTheme();
  const {aiState, audioAmplitude} = useThreadAvatarState();
  const {config: avatarConfig, updateConfig} = useThreadAvatarConfig();
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);

  return (
    <View style={styles.row}>
      {showHeaderAvatar ? (
        <ThreadAvatar
          size={56}
          config={avatarConfig}
          aiState={aiState}
          audioAmplitude={audioAmplitude}
          onPress={() => setAvatarSheetVisible(true)}
          onLongPress={() => setAvatarSheetVisible(true)}
        />
      ) : null}
      <View style={styles.container}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          variant="titleMedium"
          style={{color: theme.colors.onSurface}}>
          {activeSession?.title || 'Task Thread'}
        </Text>
        {activeModel?.name && (
          <Text
            numberOfLines={1}
            variant="bodySmall"
            style={{
              ...theme.typography.statusLabel,
              color: theme.colors.textSecondary,
            }}>
            {activeModel.origin === ModelOrigin.REMOTE
              ? 'Cloud · ' + (activeModel.serverName || 'Connected provider')
              : 'On device'}
          </Text>
        )}
      </View>
      {showHeaderAvatar ? (
        <ThreadCustomizationSheet
          visible={avatarSheetVisible}
          config={avatarConfig}
          onChange={updateConfig}
          onClose={() => setAvatarSheetVisible(false)}
        />
      ) : null}
    </View>
  );
});
