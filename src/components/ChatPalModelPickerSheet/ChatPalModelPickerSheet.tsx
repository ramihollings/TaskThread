import React, {useRef, useContext, useEffect, useCallback} from 'react';
import {
  Alert,
  Dimensions,
  View,
  Pressable,
  Keyboard,
  TouchableOpacity,
} from 'react-native';
import {observer} from 'mobx-react';
import {Text} from 'react-native-paper';
import {
  BottomSheetFlatList,
  BottomSheetFlatListMethods,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import type {BottomSheetModalMethods} from '@gorhom/bottom-sheet/lib/typescript/types';

import {useTheme} from '../../hooks';
import {
  ModalSheetContainer,
  useModalContainment,
} from '../../contexts/ModalContainmentContext';
import {createStyles} from './styles';
import {useThreadAvatarConfig, ThreadAvatar} from '../ThreadAvatar';
import {modelStore, palStore, chatSessionStore} from '../../store';
import {routerStore} from '../../store/RouterStore';
import {resolveCloudTargetFromModels} from '../../services/router';
import {CustomBackdrop} from '../Sheet/CustomBackdrop';
import {getModelSkills, L10nContext, Model} from '../../utils';
import {t} from '../../locales';
import type {Pal} from '../../types/pal';
import {CloseIcon, SettingsIcon} from '../../assets/icons';
import {IconButton} from '../ui';
import {SkillsDisplay} from '../SkillsDisplay';
import {SelectableRow} from '../ui/primitives/SelectableRow';

type Tab = 'models' | 'pals';

interface ChatPalModelPickerSheetProps {
  isVisible: boolean;
  chatInputHeight: number;
  onClose: () => void;
  onModelSelect?: (modelId: string) => void;
  onPalSelect?: (palId: string | undefined) => void;
  onPalSettingsSelect?: (pal: Pal) => void;
}

const ObservedSkillsDisplay = observer(({model}) => {
  const hasProjectionModelWarning =
    model.supportsMultimodal &&
    model.visionEnabled &&
    modelStore.getProjectionModelStatus(model).state === 'missing';

  const toggleVision = async () => {
    if (!model.supportsMultimodal) {
      return;
    }
    try {
      await modelStore.setModelVisionEnabled(
        model.id,
        !modelStore.getModelVisionPreference(model),
      );
    } catch (error) {
      console.error('Failed to toggle vision setting:', error);
      // The error is already handled in setModelVisionEnabled (vision state is reverted)
      // We could show a toast/snackbar here if needed
    }
  };
  const visionEnabled = modelStore.getModelVisionPreference(model);

  return (
    <SkillsDisplay
      model={model}
      hasProjectionModelWarning={hasProjectionModelWarning}
      onVisionPress={toggleVision}
      onProjectionWarningPress={() =>
        model.defaultProjectionModel &&
        modelStore.checkSpaceAndDownload(model.defaultProjectionModel)
      }
      visionEnabled={visionEnabled}
    />
  );
});

export const ChatPalModelPickerSheet = observer(
  ({
    isVisible,
    onClose,
    onModelSelect,
    onPalSelect,
    onPalSettingsSelect,
    chatInputHeight,
  }: ChatPalModelPickerSheetProps) => {
    const [activeTab, setActiveTab] = React.useState<Tab>('models');
    const theme = useTheme();
    const {config: avatarConfig} = useThreadAvatarConfig();
    const l10n = useContext(L10nContext);
    const styles = createStyles({theme});
    const bottomSheetRef = useRef<BottomSheetModalMethods>(null);
    const flatListRef = useRef<BottomSheetFlatListMethods>(null);

    useEffect(() => {
      if (isVisible) {
        bottomSheetRef.current?.present();
      } else {
        bottomSheetRef.current?.dismiss();
      }
    }, [isVisible]);

    const handleClose = useCallback(() => {
      bottomSheetRef.current?.dismiss();
      onClose();
    }, [onClose]);

    useModalContainment(isVisible, handleClose);

    const TABS = React.useMemo(
      () => [
        {
          id: 'pals' as Tab,
          label: l10n.components.chatPalModelPickerSheet.palsTab,
        },
        {
          id: 'models' as Tab,
          label: l10n.components.chatPalModelPickerSheet.modelsTab,
        },
      ],
      [
        l10n.components.chatPalModelPickerSheet.palsTab,
        l10n.components.chatPalModelPickerSheet.modelsTab,
      ],
    );

    // Dismiss keyboard when sheet becomes visible
    useEffect(() => {
      if (isVisible) {
        Keyboard.dismiss();
      }
    }, [isVisible]);

    // Close sheet when keyboard opens
    useEffect(() => {
      const keyboardDidShowListener = Keyboard.addListener(
        'keyboardDidShow',
        () => {
          if (isVisible) {
            onClose();
          }
        },
      );

      return () => {
        keyboardDidShowListener.remove();
      };
    }, [isVisible, onClose]);

    const handleTabPress = (tab: Tab, index: number) => {
      setActiveTab(tab);
      flatListRef.current?.scrollToIndex({
        index,
        animated: true,
      });
    };

    const renderTab = (tab: Tab, label: string, index: number) => (
      <Pressable
        key={tab}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{selected: activeTab === tab}}
        style={[styles.tab, activeTab === tab && styles.activeTab]}
        onPress={() => handleTabPress(tab, index)}>
        <Text
          style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
          {label}
        </Text>
      </Pressable>
    );

    const handleModelSelect = React.useCallback(
      async (model: (typeof modelStore.availableModels)[0]) => {
        try {
          onModelSelect?.(model.id);
          onClose();
          await modelStore.chooseForChat(model);
        } catch (e) {
          console.log(`Error: ${e}`);
        }
      },
      [onModelSelect, onClose],
    );

    // Auto (local-first router) state for this chat. New chats default
    // ON; existing chats stay manual until the user turns Auto on here.
    const routerMode = routerStore.routerModeFor(
      chatSessionStore.activeSessionId ?? undefined,
    );
    const routerCloudTarget = resolveCloudTargetFromModels(
      modelStore.remoteModels,
    );
    const handleAutoToggle = React.useCallback(() => {
      routerStore.setRouterMode(
        chatSessionStore.activeSessionId ?? undefined,
        routerMode === 'auto' ? 'manual' : 'auto',
      );
    }, [routerMode]);

    const renderAutoItem = React.useCallback(() => {
      const isAuto = routerMode === 'auto';
      const cloudLabel = routerCloudTarget
        ? `${routerCloudTarget.serverName} · ${routerCloudTarget.remoteModelId}`
        : undefined;
      return (
        <SelectableRow
          key="router-auto"
          testID="router-auto-row"
          selected={isAuto}
          style={[styles.listItem, isAuto && styles.activeListItem]}
          onPress={handleAutoToggle}>
          <View style={styles.itemContent}>
            <Text style={[styles.itemTitle, isAuto && styles.activeItemTitle]}>
              {l10n.components.chatPalModelPickerSheet.autoMode}
            </Text>
            <Text
              style={[
                styles.itemSubtitle,
                isAuto && styles.activeItemSubtitle,
              ]}>
              {isAuto
                ? l10n.components.chatPalModelPickerSheet.autoModeOn
                : l10n.components.chatPalModelPickerSheet.autoModeOff}
            </Text>
            <Text
              style={[
                styles.itemSubtitle,
                isAuto && styles.activeItemSubtitle,
              ]}>
              {cloudLabel
                ? t(l10n.components.chatPalModelPickerSheet.autoCloud, {
                    label: cloudLabel,
                  })
                : l10n.components.chatPalModelPickerSheet.autoNoCloud}
            </Text>
          </View>
        </SelectableRow>
      );
    }, [styles, routerMode, routerCloudTarget, handleAutoToggle, l10n]);

    const handlePalSelect = React.useCallback(
      async (pal: (typeof palStore.pals)[0] | undefined) => {
        await chatSessionStore.setActivePal(pal?.id);
        if (
          pal?.defaultModel &&
          modelStore.activeModel &&
          pal.defaultModel?.id !== modelStore.activeModelId
        ) {
          const palDefaultModel = modelStore.availableModels.find(
            m => m.id === pal.defaultModel?.id,
          );
          if (palDefaultModel) {
            Alert.alert(
              l10n.components.chatPalModelPickerSheet.confirmationTitle,
              t(l10n.components.chatPalModelPickerSheet.modelSwitchMessage, {
                modelName: palDefaultModel.name,
              }),
              [
                {
                  text: l10n.components.chatPalModelPickerSheet.keepButton,
                  style: 'cancel',
                },
                {
                  text: l10n.components.chatPalModelPickerSheet.switchButton,
                  onPress: () => {
                    modelStore.selectModel(palDefaultModel);
                  },
                },
              ],
            );
          }
        }
        onPalSelect?.(pal?.id);
        onClose();
      },
      [onPalSelect, onClose, l10n.components.chatPalModelPickerSheet],
    );

    // "No Thread" is a proper option, not a system-default row: it is
    // always listed, and reads as the current selection (champagne
    // active state) when no Thread is active.
    const noActivePal = !chatSessionStore.activePalId;

    const renderDisablePalItem = React.useCallback(() => {
      return (
        <SelectableRow
          key="disable-pal"
          testID="no-thread-row"
          selected={noActivePal}
          style={[styles.listItem, noActivePal && styles.activeListItem]}
          onPress={() => handlePalSelect(undefined)}>
          <CloseIcon
            stroke={
              noActivePal && theme.dark
                ? theme.colors.champagne
                : theme.colors.onSurface
            }
          />
          <View style={styles.itemContent}>
            <Text
              style={[styles.itemTitle, noActivePal && styles.activeItemTitle]}>
              {l10n.components.chatPalModelPickerSheet.noPal}
            </Text>
            <Text
              style={[
                styles.itemSubtitle,
                noActivePal && styles.activeItemSubtitle,
              ]}>
              {l10n.components.chatPalModelPickerSheet.disablePal}
            </Text>
          </View>
        </SelectableRow>
      );
    }, [
      styles,
      theme.colors.onSurface,
      theme.colors.champagne,
      theme.dark,
      noActivePal,
      l10n.components.chatPalModelPickerSheet.noPal,
      l10n.components.chatPalModelPickerSheet.disablePal,
      handlePalSelect,
    ]);

    const renderModelItem = React.useCallback(
      (model: Model) => {
        const isActiveModel = model.id === modelStore.activeModelId;
        const modelSkills = getModelSkills(model)
          .flatMap(skill => skill.labelKey)
          .join(', ');
        return (
          <SelectableRow
            key={model.id}
            selected={isActiveModel}
            style={[styles.listItem, isActiveModel && styles.activeListItem]}
            onPress={() => handleModelSelect(model)}>
            <View style={styles.itemContent}>
              <Text
                style={[
                  styles.itemTitle,
                  isActiveModel && styles.activeItemTitle,
                ]}>
                {model.name}
              </Text>
              {modelSkills && <ObservedSkillsDisplay model={model} />}
            </View>
          </SelectableRow>
        );
      },
      [styles, handleModelSelect],
    );

    const getCapabilityText = React.useCallback(
      (pal: Pal): string => {
        if (pal.capabilities?.video) {
          return l10n.components.chatPalModelPickerSheet.videoType;
        }

        // TODO: Add support for other capabilities
        // Use assistant for now.
        return l10n.components.chatPalModelPickerSheet.assistantType;
      },
      [l10n.components.chatPalModelPickerSheet],
    );

    const renderPalItem = React.useCallback(
      (pal: (typeof palStore.pals)[0]) => {
        const isActivePal = pal.id === chatSessionStore.activePalId;
        return (
          <View
            key={pal.id}
            style={[styles.listItem, isActivePal && styles.activeListItem]}>
            <SelectableRow
              selected={isActivePal}
              style={styles.palRowSelectable}
              onPress={() => handlePalSelect(pal)}>
              <ThreadAvatar
                size={36}
                aiState="IDLE"
                config={avatarConfig}
                paused
                testID={`thread-avatar-${pal.id}`}
              />
              <View style={styles.itemContent}>
                <View style={styles.itemTextContent}>
                  <Text
                    style={[
                      styles.itemTitle,
                      isActivePal && styles.activeItemTitle,
                    ]}>
                    {pal.name}
                  </Text>
                  <Text
                    style={[
                      styles.itemSubtitle,
                      isActivePal && styles.activeItemSubtitle,
                    ]}>
                    {getCapabilityText(pal)}
                  </Text>
                </View>
              </View>
            </SelectableRow>
            {isActivePal && pal.type === 'local' && onPalSettingsSelect && (
              <IconButton
                size="s"
                style={styles.settingsButton}
                accessibilityLabel={t(l10n.accessibility.openPalSettings, {
                  name: pal.name,
                })}
                onPress={() => onPalSettingsSelect(pal)}
                icon={
                  <SettingsIcon
                    width={16}
                    height={16}
                    stroke={
                      isActivePal
                        ? styles.activeItemTitle.color
                        : styles.itemSubtitle.color
                    }
                  />
                }
              />
            )}
          </View>
        );
      },
      [
        avatarConfig,
        l10n.accessibility.openPalSettings,
        styles.listItem,
        styles.activeListItem,
        styles.palRowSelectable,
        styles.itemContent,
        styles.itemTextContent,
        styles.settingsButton,
        styles.itemTitle,
        styles.activeItemTitle,
        styles.itemSubtitle,
        styles.activeItemSubtitle,
        getCapabilityText,
        handlePalSelect,
        onPalSettingsSelect,
      ],
    );

    const renderContent = React.useCallback(
      ({item}: {item: (typeof TABS)[0]}) => (
        <View style={{width: Dimensions.get('window').width}}>
          <BottomSheetScrollView
            contentContainerStyle={{paddingBottom: chatInputHeight + 66}}>
            {item.id === 'models'
              ? [
                  renderAutoItem(),
                  ...modelStore.availableModels.map(renderModelItem),
                ]
              : [renderDisablePalItem(), ...palStore.pals.map(renderPalItem)]}
          </BottomSheetScrollView>
        </View>
      ),
      [
        chatInputHeight,
        renderAutoItem,
        renderDisablePalItem,
        renderModelItem,
        renderPalItem,
      ],
    );

    const onViewableItemsChanged = React.useCallback(
      ({viewableItems}: {viewableItems: any[]}) => {
        if (viewableItems[0]) {
          setActiveTab(viewableItems[0].item.id);
        }
      },
      [],
    );

    const viewabilityConfig = React.useRef({
      itemVisiblePercentThreshold: 90,
      minimumViewTime: 100,
    }).current;

    // If the snapPoints not memoized, the sheet gets closed when the tab is changed for the first time.
    const snapPoints = React.useMemo(() => ['70%'], []);

    return (
      <BottomSheetModal
        ref={bottomSheetRef}
        onDismiss={onClose}
        stackBehavior="push"
        enablePanDownToClose
        snapPoints={snapPoints} // Dynamic sizing is not working properly in all situations, like keyboard open/close android/ios ...
        enableDynamicSizing={false}
        backdropComponent={CustomBackdrop}
        containerComponent={ModalSheetContainer}
        backgroundStyle={styles.sheetBackground}
        handleIndicatorStyle={{
          backgroundColor: theme.colors.champagne,
        }}
        // Add these props to better handle gestures
        enableContentPanningGesture={false}
        enableHandlePanningGesture
        // Disable accessible so Appium/e2e tests can access child elements on iOS.
        // Without this, BottomSheet sets accessible={true} which collapses all
        // children from the accessibility tree. Same fix as Sheet.tsx.
        // See: https://github.com/gorhom/react-native-bottom-sheet/issues/1141
        accessible={false}
        accessibilityViewIsModal={isVisible}>
        <View style={styles.identity}>
          <ThreadAvatar size={44} config={avatarConfig} paused />
          <View style={styles.headingCopy}>
            <Text accessibilityRole="header" style={styles.title}>
              Choose your Thread
            </Text>
            <Text style={styles.subtitle}>
              Pair an assistant mode with the model that fits your work.
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.closeBtn,
              {backgroundColor: theme.colors.surfaceVariant},
            ]}
            onPress={handleClose}
            hitSlop={10}
            testID="chat-pal-model-picker-close-button"
            accessibilityLabel={l10n.common.close}
            accessibilityRole="button">
            <CloseIcon stroke={theme.colors.primary} />
          </TouchableOpacity>
        </View>
        <View style={styles.tabs}>
          {TABS.map((tab, index) => renderTab(tab.id, tab.label, index))}
        </View>
        <BottomSheetFlatList
          ref={flatListRef}
          data={TABS}
          renderItem={renderContent}
          bounces={false}
          showsVerticalScrollIndicator={false}
          keyExtractor={item => item.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
        />
      </BottomSheetModal>
    );
  },
);
