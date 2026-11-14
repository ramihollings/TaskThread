import React, {useContext, useEffect, useState} from 'react';
import {View, useWindowDimensions} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {observer} from 'mobx-react';
import Animated from 'react-native-reanimated';

import {useTheme} from '../../hooks';
import {fadeInEntering, springLayout} from '../../theme/transitions';
import {createStyles} from './styles';
import {modelStore, palStore} from '../../store';
import {useNavigation} from '@react-navigation/native';
import {NavigationProp} from '@react-navigation/native';
import {L10nContext} from '../../utils';
import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  ThreadAvatar,
  ThreadCustomizationSheet,
  loadThreadAvatarConfig,
  useThreadAvatarState,
  type ThreadAvatarConfig,
} from '../ThreadAvatar';

interface ChatEmptyPlaceholderProps {
  onSelectModel: () => void;
  bottomComponentHeight: number;
}

export const ChatEmptyPlaceholder = observer(
  ({onSelectModel, bottomComponentHeight}: ChatEmptyPlaceholderProps) => {
    const theme = useTheme();
    const navigation = useNavigation<NavigationProp<any>>();
    const l10n = useContext(L10nContext);
    const styles = createStyles({theme});
    const {height} = useWindowDimensions();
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

    const hasAvailableModels = modelStore.availableModels.length > 0;
    const hasActiveModel = modelStore.activeModelId !== undefined;
    // When the user lands here from onboarding-finish, the pal exists
    // and its defaultModel is downloading. The DownloadOverlay banner is
    // already showing progress at the top of the screen — the empty
    // state's job is just to telegraph "your pal is on the way, no
    // model picker needed."
    const pendingPalDownload = modelStore.activeDownloads
      .map(d =>
        palStore.pals.find(
          p =>
            p.source === 'local' &&
            p.defaultModel &&
            p.defaultModel.id === d.modelId,
        ),
      )
      .find(p => p !== undefined);

    const getContent = () => {
      if (pendingPalDownload) {
        return {
          title:
            l10n.components.chatEmptyPlaceholder.gettingReadyTitle?.replace(
              '{{name}}',
              pendingPalDownload.name,
            ) ?? `${pendingPalDownload.name} is getting ready`,
          description:
            l10n.components.chatEmptyPlaceholder.gettingReadyDescription ??
            'We’ll let you know the moment your thread can chat. Tap the banner up top to see how it’s going.',
          buttonText: null,
          onPress: () => {},
        };
      }

      if (!hasAvailableModels) {
        return {
          title: l10n.components.chatEmptyPlaceholder.noModelsTitle,
          description: l10n.components.chatEmptyPlaceholder.noModelsDescription,
          buttonText: l10n.components.chatEmptyPlaceholder.noModelsButton,
          onPress: () => {
            navigation.navigate('Models');
          },
        };
      }

      return {
        title: l10n.components.chatEmptyPlaceholder.activateModelTitle,
        description:
          l10n.components.chatEmptyPlaceholder.activateModelDescription,
        buttonText: l10n.components.chatEmptyPlaceholder.activateModelButton,
        onPress: onSelectModel,
      };
    };

    const {title, description, buttonText, onPress} = getContent();

    if (hasActiveModel) {
      return <View />;
    }
    return (
      <View
        style={[styles.container, {marginBottom: bottomComponentHeight + 24}]}>
        {/* Smooth mount/reposition (UI-polish spec Part 2 §3): the avatar
            fades in and springs to place instead of popping when the
            empty state appears or gives way to chat. */}
        <Animated.View entering={fadeInEntering} layout={springLayout}>
          <ThreadAvatar
            size={height < 700 ? 128 : 168}
            config={avatarConfig}
            aiState={aiState}
            onPress={() => setAvatarSheetVisible(true)}
            onLongPress={() => setAvatarSheetVisible(true)}
          />
        </Animated.View>
        <ThreadCustomizationSheet
          visible={avatarSheetVisible}
          config={avatarConfig}
          onChange={setAvatarConfig}
          onClose={() => setAvatarSheetVisible(false)}
        />
        <View style={styles.content}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </View>
        {buttonText ? (
          <Button
            mode="contained"
            onPress={onPress}
            style={styles.button}
            loading={modelStore.isContextLoading}
            disabled={hasActiveModel}>
            {modelStore.isContextLoading
              ? l10n.components?.chatEmptyPlaceholder?.loading
              : buttonText}
          </Button>
        ) : null}
      </View>
    );
  },
);
