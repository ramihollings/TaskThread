import React, {useContext} from 'react';
import {View, Text} from 'react-native';

import Clipboard from '@react-native-clipboard/clipboard';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';

import {CopyIcon} from '../../assets/icons';

import {useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {IconButton} from '../ui';

import {createStyles} from './styles';

interface CodeBlockHeaderProps {
  language: string;
  content: string;
}

const hapticOptions = {
  enableVibrateFallback: true,
  ignoreAndroidSystemSettings: false,
};

export const CodeBlockHeader: React.FC<CodeBlockHeaderProps> = ({
  language,
  content,
}) => {
  const theme = useTheme();
  const styles = createStyles(theme);
  const l10n = useContext(L10nContext);

  const handleCopy = () => {
    ReactNativeHapticFeedback.trigger('impactLight', hapticOptions);
    Clipboard.setString(content.trim());
  };

  return (
    <View style={styles.codeHeader}>
      <Text style={styles.codeLanguage} numberOfLines={1} ellipsizeMode="tail">
        {language}
      </Text>
      <IconButton
        onPress={handleCopy}
        size="s"
        style={styles.iconTouchable}
        accessibilityLabel={l10n.accessibility.copyCode}
        icon={
          <CopyIcon
            width={16}
            height={16}
            stroke={theme.colors.onSurfaceVariant}
          />
        }
      />
    </View>
  );
};
