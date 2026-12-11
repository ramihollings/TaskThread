import React, {useContext, useEffect, useState} from 'react';
import {View} from 'react-native';
import {observer} from 'mobx-react';
import {Text} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {styles} from './styles';
import {chatSessionStore, modelStore, palStore} from '../../store';
import {L10nContext} from '../../utils';
import {
  ThreadAvatar,
  ThreadCustomizationSheet,
  useThreadAvatarState,
  useResolvedThreadAvatarConfig,
  type ThreadAvatarConfig,
} from '../ThreadAvatar';

export const ChatHeaderTitle: React.FC = observer(() => {
  const l10n = useContext(L10nContext);
  const activeSessionId = chatSessionStore.activeSessionId;
  const activeSession = chatSessionStore.sessions.find(
    session => session.id === activeSessionId,
  );
  const activePalId = activeSession?.activePalId ?? chatSessionStore.activePalId;
  const activePal = activePalId ? palStore.getPalById(activePalId) : undefined;
  const activeModel = modelStore.activeModel;
  const theme = useTheme();
  const {aiState} = useThreadAvatarState();
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);
  const [draftPalAvatar, setDraftPalAvatar] = useState<
    Partial<ThreadAvatarConfig> | null | undefined
  >(undefined);

  useEffect(() => {
    setDraftPalAvatar(undefined);
  }, [activePal?.id]);

  const effectivePalOverride =
    activePal && avatarSheetVisible && draftPalAvatar !== undefined
      ? draftPalAvatar
      : activePal?.avatarConfig;

  const {
    config: avatarConfig,
    updateConfig: updateGlobalConfig,
    hasCustomConfig,
  } = useResolvedThreadAvatarConfig(effectivePalOverride);

  const handleAvatarChange = (nextConfig: ThreadAvatarConfig) => {
    if (activePal) {
      setDraftPalAvatar(nextConfig);
      void palStore.updatePal(activePal.id, {avatarConfig: nextConfig});
    } else {
      updateGlobalConfig(nextConfig);
    }
  };

  const handleAvatarReset = () => {
    if (activePal) {
      setDraftPalAvatar(null);
      void palStore.updatePal(activePal.id, {avatarConfig: undefined});
    }
  };

  const handleCloseSheet = () => {
    setAvatarSheetVisible(false);
    setDraftPalAvatar(undefined);
  };

  return (
    <View style={styles.row}>
      <ThreadAvatar
        size={56}
        config={avatarConfig}
        aiState={aiState}
        onPress={() => setAvatarSheetVisible(true)}
        onLongPress={() => setAvatarSheetVisible(true)}
      />
      <View style={styles.container}>
        <Text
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
        onChange={handleAvatarChange}
        onReset={activePal ? handleAvatarReset : undefined}
        onClose={handleCloseSheet}
        title={activePal ? `${activePal.name}'s look` : 'Your Thread'}
        statusText={
          activePal
            ? hasCustomConfig
              ? 'Custom look saved with this Thread.'
              : 'Using your workspace default look.'
            : undefined
        }
        resetLabel={activePal ? 'Reset to default' : 'Reset to defaults'}
        persistGlobal={!activePal}
      />
    </View>
  );
});
