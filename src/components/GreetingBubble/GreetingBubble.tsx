import React, {useMemo} from 'react';
import {Text, View, useWindowDimensions} from 'react-native';

import {useTheme} from '../../hooks';

import {createStyles} from './styles';
import {DEFAULT_THREAD_AVATAR_CONFIG, ThreadAvatar} from '../ThreadAvatar';

interface GreetingBubbleProps {
  text: string;
}

/**
 * Non-persistent greeting rendered as a chat header for empty sessions.
 * A quiet brand moment above the Thread's own greeting and prompt chips.
 *
 * IMPORTANT: This is UI scaffolding only. It is NOT a `session.messages` entry,
 * is NOT persisted to the DB, and is NOT included in `convertToChatMessages`.
 */
export const GreetingBubble: React.FC<GreetingBubbleProps> = ({text}) => {
  const theme = useTheme();
  const {height} = useWindowDimensions();

  const styles = useMemo(
    () =>
      createStyles({
        background: theme.colors.surface,
        border: theme.colors.dividerChampagne,
        text: theme.colors.onSurfaceVariant,
      }),
    [theme],
  );
  const avatarConfig = useMemo(
    () => ({
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: theme.colors.champagne,
    }),
    [theme.colors.champagne],
  );

  return (
    <View style={styles.container} testID="greeting-bubble">
      <ThreadAvatar
        size={height < 700 ? 88 : 128}
        config={avatarConfig}
        paused
      />
      <View style={styles.card}>
        <Text style={styles.text}>{text}</Text>
      </View>
    </View>
  );
};
