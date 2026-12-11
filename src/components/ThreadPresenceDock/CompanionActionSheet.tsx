import React, {useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {BottomSheetModal, BottomSheetView} from '@gorhom/bottom-sheet';
import type {BottomSheetModalMethods} from '@gorhom/bottom-sheet/lib/typescript/types';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react-lite';

import {ThreadCustomizationSheet, useThreadAvatarConfig} from '../ThreadAvatar';
import {
  SuprButton,
  SuprInput,
  SuprThemeToggle,
  useSuprTheme,
} from '../SuprSurface';
import {CustomBackdrop} from '../Sheet/CustomBackdrop';
import {SheetHandle} from '../Sheet/SheetHandle';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceStore} from '../../store/WorkspaceStore';

const fallbackAvatarConfigHook = () => undefined;
function useOptionalThreadAvatarConfig() {
  const hook =
    typeof useThreadAvatarConfig === 'function'
      ? useThreadAvatarConfig
      : fallbackAvatarConfigHook;
  return hook();
}

/**
 * Shared companion BottomSheetModal opened from the attention pill or by
 * long-pressing the Thread tab. Houses pending tool approvals, quick `#dot`
 * capture, Style Avatar, and SuprThemeToggle without mounting an always-on dock
 * or extra ThreadAvatar instances.
 */
export const CompanionActionSheet: React.FC<{
  visible: boolean;
  onClose: () => void;
}> = observer(({visible, onClose}) => {
  const supr = useSuprTheme();
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheetModalMethods>(null);
  const avatarPrefs = useOptionalThreadAvatarConfig();
  const config = avatarPrefs?.config;
  const updateConfig = avatarPrefs?.updateConfig ?? (() => undefined);

  const [quickDot, setQuickDot] = useState('');
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);
  const [customizing, setCustomizing] = useState(false);

  useEffect(() => {
    if (visible) {
      sheetRef.current?.present();
    } else {
      sheetRef.current?.dismiss();
    }
  }, [visible]);

  const pendingActions = threadHubStore?.activePendingActions ?? [];

  const handleQuickCapture = async () => {
    const trimmed = quickDot.trim();
    if (!trimmed) {
      return;
    }
    const dot = await threadHubStore.captureThoughtDot(trimmed);
    setQuickDot('');
    if (dot.intent === 'commitment') {
      await workspaceStore.addTask({title: dot.text.slice(0, 200)});
      setQuickFeedback('Saved commitment to Inbox & connected #dot.');
    } else {
      setQuickFeedback(
        `Connected #dot to ${dot.canvasPosition.cluster} (${dot.linkedDotIds.length} links).`,
      );
    }
  };

  return (
    <>
      <BottomSheetModal
        ref={sheetRef}
        enableDynamicSizing
        stackBehavior="push"
        backdropComponent={CustomBackdrop}
        handleComponent={SheetHandle}
        keyboardBlurBehavior="restore"
        backgroundStyle={{
          backgroundColor: supr.colors.surface,
          borderTopLeftRadius: supr.radii.extraRounded,
          borderTopRightRadius: supr.radii.extraRounded,
          borderWidth: supr.borderWidth.thin,
          borderColor: supr.colors.border,
        }}
        onDismiss={onClose}>
        {visible ? (
          <BottomSheetView
            testID="companion-action-sheet"
            style={[
              styles.content,
              {
                paddingHorizontal: supr.spacing[4],
                paddingTop: supr.spacing[2],
                paddingBottom: Math.max(insets.bottom, supr.spacing[4]),
                gap: supr.spacing[4],
              },
            ]}>
            <View style={styles.header}>
              <Text
                style={{
                  color: supr.colors.text,
                  fontSize: supr.typography.sizes.base.fontSize,
                  lineHeight: supr.typography.sizes.base.lineHeight,
                  fontWeight: supr.typography.weights.semibold,
                }}>
                Thread Companion
              </Text>
              <Pressable
                testID="companion-sheet-close"
                accessibilityRole="button"
                accessibilityLabel="Close companion sheet"
                onPress={() => {
                  sheetRef.current?.dismiss();
                  onClose();
                }}
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: supr.colors.surfaceRaised,
                    borderColor: supr.colors.border,
                    borderRadius: supr.radii.circular,
                  },
                ]}>
                <Icon name="close" size={18} color={supr.colors.text} />
              </Pressable>
            </View>

            {pendingActions.length > 0 ? (
              <View style={{gap: supr.spacing[2]}}>
                {pendingActions.map(action => (
                  <View
                    key={action.id}
                    testID={`companion-pending-action-${action.id}`}
                    style={{
                      backgroundColor: supr.colors.surfaceRaised,
                      borderRadius: supr.radii.rounded,
                      borderWidth: supr.borderWidth.thin,
                      borderColor: supr.colors.warning,
                      padding: supr.spacing[3],
                      gap: supr.spacing[2],
                    }}>
                    <Text
                      style={{
                        color: supr.colors.text,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                        fontWeight: supr.typography.weights.semibold,
                      }}>
                      Confirm tool: {action.tool}
                    </Text>
                    <Text
                      style={{
                        color: supr.colors.textMuted,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                      }}>
                      {action.summary}
                    </Text>
                    <View style={[styles.row, {gap: supr.spacing[2]}]}>
                      <SuprButton
                        testID={`companion-approve-${action.id}`}
                        size="sm"
                        variant="primary"
                        onPress={() => {
                          void threadHubStore
                            .resolvePendingAction(
                              action.id,
                              'approved',
                              action.argsHash,
                            )
                            .then(() => setQuickFeedback('Action approved.'));
                        }}>
                        Approve
                      </SuprButton>
                      <SuprButton
                        testID={`companion-decline-${action.id}`}
                        size="sm"
                        variant="outline"
                        onPress={() => {
                          void threadHubStore
                            .resolvePendingAction(
                              action.id,
                              'declined',
                              action.argsHash,
                            )
                            .then(() => setQuickFeedback('Action declined.'));
                        }}>
                        Decline
                      </SuprButton>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={[styles.row, {gap: supr.spacing[2]}]}>
              <SuprInput
                testID="companion-quick-dot-input"
                style={styles.flexInput}
                placeholder="Drop a quick #dot or @task from here…"
                value={quickDot}
                onChangeText={setQuickDot}
                onSubmitEditing={() => {
                  void handleQuickCapture();
                }}
              />
              <SuprButton
                testID="companion-quick-dot-pin"
                size="md"
                variant="primary"
                disabled={!quickDot.trim()}
                onPress={() => {
                  void handleQuickCapture();
                }}>
                Pin
              </SuprButton>
            </View>

            {quickFeedback ? (
              <Text
                testID="companion-quick-feedback"
                style={{
                  color: supr.colors.brand,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                }}>
                {quickFeedback}
              </Text>
            ) : null}

            <View style={[styles.actionsRow, {gap: supr.spacing[2]}]}>
              <SuprButton
                testID="companion-style-avatar"
                size="sm"
                variant="outline"
                icon={
                  <Icon
                    name="tune-variant"
                    size={15}
                    color={supr.colors.text}
                  />
                }
                onPress={() => setCustomizing(true)}>
                Style Avatar
              </SuprButton>
              <SuprThemeToggle />
            </View>
          </BottomSheetView>
        ) : null}
      </BottomSheetModal>

      {customizing &&
      typeof ThreadCustomizationSheet === 'function' &&
      config ? (
        <ThreadCustomizationSheet
          visible={customizing}
          config={config}
          onChange={updateConfig}
          onClose={() => setCustomizing(false)}
        />
      ) : null}
    </>
  );
});

const styles = StyleSheet.create({
  content: {
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  flexInput: {
    flex: 1,
  },
});
