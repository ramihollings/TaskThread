import React, {useContext, useEffect, useState} from 'react';
import {TouchableOpacity, View, Alert, SectionList} from 'react-native';
import {observer} from 'mobx-react';
import {Button, Divider, Text} from 'react-native-paper';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {ThreadAvatar} from '../ThreadAvatar';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {DrawerContentComponentProps} from '@react-navigation/drawer';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import {createStyles} from './styles';
import {chatSessionStore, SessionMetaData} from '../../store';
import {Menu, RenameModal, Checkbox} from '..';
import {
  BenchmarkIcon,
  ChatIcon,
  EditIcon,
  GridIcon,
  ModelIcon,
  PalIcon,
  SettingsIcon,
  ShareIcon,
  StarIcon,
  TrashIcon,
  AppInfoIcon,
} from '../../assets/icons';
import {L10nContext} from '../../utils';
import {t} from '../../locales';
import {ROUTES} from '../../utils/navigationConstants';
import {exportChatSession} from '../../utils/exportUtils';

// Check if app is in debug mode
const isDebugMode = __DEV__;

// Session item props interface
interface SessionItemProps {
  session: SessionMetaData;
  isActive: boolean;
  isPinned: boolean;
  onPress: (sessionId: string) => void;
  onLongPress: (sessionId: string, event: any) => void;
  menuVisible: string | null;
  menuPosition: {x: number; y: number};
  onMenuDismiss: () => void;
  onPressPin: (sessionId: string) => void;
  onPressRename: (session: SessionMetaData) => void;
  onPressDelete: (sessionId: string) => void;
  onPressExport: (sessionId: string) => void;
  onPressSelect: (sessionId: string) => void;
  isSelectionMode: boolean;
  isPreparing: boolean;
  isSelected: boolean;
  onToggleSelection: (sessionId: string) => void;
  theme: any;
  styles: any;
  l10n: any;
}

// Memoized session item component
const SessionItem = React.memo<SessionItemProps>(
  ({
    session,
    isActive,
    isPinned,
    onPress,
    onLongPress,
    menuVisible,
    menuPosition,
    onMenuDismiss,
    onPressPin,
    onPressRename,
    onPressDelete,
    onPressExport,
    onPressSelect,
    isSelectionMode,
    isPreparing,
    isSelected,
    onToggleSelection,
    theme,
    styles,
    l10n,
  }) => {
    const renderPinIcon = React.useCallback(
      () => (
        <StarIcon
          width={20}
          height={20}
          // star.svg is stroke-only and .svgrrc binds that stroke to the
          // fill prop, so fill='none' paints nothing. Omitting fill is
          // what yields an outline; no test can catch this (svg is mocked).
          {...(isPinned
            ? {fill: theme.colors.primary}
            : {stroke: theme.colors.primary})}
        />
      ),
      [isPinned, theme.colors.primary],
    );
    const renderEditIcon = React.useCallback(
      () => <EditIcon stroke={theme.colors.primary} />,
      [theme.colors.primary],
    );
    const renderShareIcon = React.useCallback(
      () => <ShareIcon stroke={theme.colors.primary} />,
      [theme.colors.primary],
    );
    const renderDeleteIcon = React.useCallback(
      () => <TrashIcon stroke={theme.colors.error} />,
      [theme.colors.error],
    );
    const handlePress = () => {
      if (isSelectionMode) {
        onToggleSelection(session.id);
      } else if (!isPreparing) {
        onPress(session.id);
      }
    };

    const handleLongPress = (event: any) => {
      if (!isSelectionMode) {
        onLongPress(session.id, event);
      }
    };

    return (
      <View style={styles.sessionItemContainer}>
        {isSelectionMode && (
          <View style={styles.sessionCheckbox}>
            <Checkbox
              checked={isSelected}
              onPress={() => onToggleSelection(session.id)}
              testID={`checkbox-${session.id}`}
            />
          </View>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={session.title}
          disabled={isPreparing && !isSelectionMode}
          accessibilityState={{
            selected: isActive,
            disabled: isPreparing && !isSelectionMode,
            busy: isPreparing && !isSelectionMode,
          }}
          onPress={handlePress}
          onLongPress={handleLongPress}
          style={[styles.sessionTouchable, isActive && styles.activeSession]}>
          <View style={styles.sessionTitleRow}>
            <View
              style={[
                styles.sessionDot,
                {
                  backgroundColor: isActive
                    ? theme.colors.primary
                    : theme.colors.outlineVariant,
                },
              ]}
            />
            <Text numberOfLines={2} style={styles.sessionTitle}>
              {session.title}
            </Text>
            {isPinned ? (
              <StarIcon width={14} height={14} fill={theme.colors.primary} />
            ) : null}
          </View>
        </TouchableOpacity>
        {!isSelectionMode ? (
          <TouchableOpacity
            testID={`session-actions-${session.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Actions for ${session.title}`}
            style={styles.sessionActions}
            onPress={event => onLongPress(session.id, event)}>
            <Icon
              name="dots-horizontal"
              size={20}
              color={theme.colors.onSurfaceVariant}
            />
          </TouchableOpacity>
        ) : null}
        {!isSelectionMode && (
          <Menu
            visible={menuVisible === session.id}
            onDismiss={onMenuDismiss}
            anchor={menuPosition}
            style={styles.menu}
            contentStyle={{}}
            anchorPosition="bottom">
            <Menu.Item
              testID={`session-pin-${session.id}`}
              onPress={() => {
                onPressPin(session.id);
                onMenuDismiss();
              }}
              label={
                isPinned
                  ? l10n.components.sidebarContent.unpin
                  : l10n.components.sidebarContent.pin
              }
              leadingIcon={renderPinIcon}
            />
            <Divider style={styles.menuDivider} />
            <Menu.Item
              onPress={() => {
                onPressRename(session);
                onMenuDismiss();
              }}
              label={l10n.common.rename}
              leadingIcon={renderEditIcon}
            />
            <Menu.Item
              onPress={() => {
                onPressExport(session.id);
                onMenuDismiss();
              }}
              label={l10n.common.export}
              leadingIcon={renderShareIcon}
            />
            <Menu.Item
              onPress={() => {
                onPressDelete(session.id);
                onMenuDismiss();
              }}
              label={l10n.common.delete}
              labelStyle={{color: theme.colors.error}}
              leadingIcon={renderDeleteIcon}
            />
            <Divider style={styles.menuDivider} />
            <Menu.Item
              onPress={() => {
                onPressSelect(session.id);
                onMenuDismiss();
              }}
              label={`${l10n.components.sidebarContent.select}...`}
            />
          </Menu>
        )}
      </View>
    );
  },
);

SessionItem.displayName = 'SessionItem';

// Selection mode header component
interface SelectionModeHeaderProps {
  selectedCount: number;
  onCancel: () => void;
  onExport: () => void;
  onDelete: () => void;
  l10n: any;
  theme: any;
  styles: any;
}

const SelectionModeHeader: React.FC<SelectionModeHeaderProps> = ({
  selectedCount,
  onCancel,
  onExport,
  onDelete,
  l10n,
  theme,
  styles,
}) => {
  return (
    <View style={styles.selectionModeHeader}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Cancel selection"
        style={styles.cancelSelection}
        onPress={onCancel}
        testID="cancel-selection-button">
        <Text style={{color: theme.colors.primary}}>{l10n.common.cancel}</Text>
      </TouchableOpacity>

      <Text style={styles.selectedCountText}>
        {t(l10n.components.sidebarContent.nSelected, {
          count: selectedCount.toString(),
        })}
      </Text>

      <View style={styles.headerActions}>
        <TouchableOpacity
          onPress={onExport}
          disabled={selectedCount === 0}
          style={[
            styles.headerActionButton,
            selectedCount === 0 && styles.headerActionButtonDisabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Export selected conversations"
          testID="bulk-export-button">
          <ShareIcon
            stroke={
              selectedCount === 0
                ? theme.colors.onSurfaceDisabled
                : theme.colors.primary
            }
          />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onDelete}
          disabled={selectedCount === 0}
          style={[
            styles.headerActionButton,
            selectedCount === 0 && styles.headerActionButtonDisabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Delete selected conversations"
          testID="bulk-delete-button">
          <TrashIcon
            stroke={
              selectedCount === 0
                ? theme.colors.onSurfaceDisabled
                : theme.colors.error
            }
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

SelectionModeHeader.displayName = 'SelectionModeHeader';

// Select all row component
interface SelectAllRowProps {
  allSelected: boolean;
  onToggle: () => void;
  l10n: any;
  styles: any;
}

const SelectAllRow: React.FC<SelectAllRowProps> = ({
  allSelected,
  onToggle,
  l10n,
  styles,
}) => {
  return (
    <Checkbox
      checked={allSelected}
      onPress={onToggle}
      style={styles.selectAllRow}
      testID="select-all-row"
      accessibilityLabel={l10n.components.sidebarContent.selectAll}>
      <Text style={styles.selectAllText}>
        {l10n.components.sidebarContent.selectAll}
      </Text>
    </Checkbox>
  );
};

SelectAllRow.displayName = 'SelectAllRow';

export const SidebarContent: React.FC<DrawerContentComponentProps> = observer(
  props => {
    const [showTools, setShowTools] = useState(false);
    const [menuVisible, setMenuVisible] = useState<string | null>(null);
    const [menuPosition, setMenuPosition] = useState({x: 0, y: 0});
    const [sessionToRename, setSessionToRename] =
      useState<SessionMetaData | null>(null);

    const theme = useTheme();
    const styles = createStyles(theme);
    const l10n = useContext(L10nContext);
    const insets = useSafeAreaInsets();
    const isPreparing = chatSessionStore.isPreparing;

    // Convert groupedSessions to SectionList format
    // observer() HOC handles MobX reactivity, transformation is cheap
    const sections = Object.entries(chatSessionStore.groupedSessions).map(
      ([dateLabel, sessions]) => ({
        title: dateLabel,
        data: sessions,
      }),
    );

    useEffect(() => {
      chatSessionStore.loadSessionList();

      // Set localized date group names whenever the component mounts
      chatSessionStore.setDateGroupNames(
        l10n.components.sidebarContent.dateGroups,
      );
    }, [l10n.components.sidebarContent.dateGroups]);

    const openMenu = React.useCallback((sessionId: string, event: any) => {
      const nativeEvent = event?.nativeEvent;
      setMenuPosition({
        x: Number.isFinite(nativeEvent?.pageX) ? nativeEvent.pageX : 24,
        y: Number.isFinite(nativeEvent?.pageY) ? nativeEvent.pageY : 80,
      });
      setMenuVisible(sessionId);
    }, []);

    const closeMenu = React.useCallback(() => {
      setMenuVisible(null);
    }, []);

    const handleSessionPress = React.useCallback(
      async (sessionId: string) => {
        if (chatSessionStore.isPreparing) {
          return;
        }
        await chatSessionStore.setActiveSession(sessionId);
        props.navigation.navigate(ROUTES.CHAT);
      },
      [props.navigation],
    );

    const handleSessionLongPress = React.useCallback(
      (sessionId: string, event: any) => {
        openMenu(sessionId, event);
      },
      [openMenu],
    );

    const handlePressRename = React.useCallback(
      (session: SessionMetaData) => {
        setSessionToRename(session);
        closeMenu();
      },
      [closeMenu],
    );

    const onPressDelete = React.useCallback(
      (sessionId: string) => {
        if (sessionId) {
          Alert.alert(
            l10n.components.sidebarContent.deleteChatTitle,
            l10n.components.sidebarContent.deleteChatMessage,
            [
              {
                text: l10n.common.cancel,
                style: 'cancel',
              },
              {
                text: l10n.common.delete,
                style: 'destructive',
                onPress: async () => {
                  chatSessionStore.resetActiveSession();
                  await chatSessionStore.deleteSession(sessionId);
                  closeMenu();
                },
              },
            ],
          );
        }
      },
      [l10n, closeMenu],
    );

    const handlePressPin = React.useCallback(async (sessionId: string) => {
      await chatSessionStore.togglePinSession(sessionId);
    }, []);

    const handlePressExport = React.useCallback(
      async (sessionId: string) => {
        try {
          await exportChatSession(sessionId);
        } catch {
          Alert.alert(
            l10n.common.error,
            l10n.components.sidebarContent.exportError,
          );
        }
      },
      [l10n],
    );

    const handlePressSelect = React.useCallback(
      (sessionId: string) => {
        chatSessionStore.enterSelectionMode(sessionId);
        closeMenu();
      },
      [closeMenu],
    );

    const handleExitSelectionMode = React.useCallback(() => {
      chatSessionStore.exitSelectionMode();
    }, []);

    const handleToggleSelection = React.useCallback((sessionId: string) => {
      chatSessionStore.toggleSessionSelection(sessionId);
    }, []);

    const handleBulkDelete = React.useCallback(() => {
      const count = chatSessionStore.selectedCount;

      Alert.alert(
        l10n.components.sidebarContent.bulkDeleteTitle,
        t(l10n.components.sidebarContent.bulkDeleteMessage, {
          count: count.toString(),
        }),
        [
          {
            text: l10n.common.cancel,
            style: 'cancel',
          },
          {
            text: l10n.common.delete,
            style: 'destructive',
            onPress: async () => {
              try {
                await chatSessionStore.bulkDeleteSessions();
              } catch {
                Alert.alert(
                  l10n.common.error,
                  l10n.components.sidebarContent.bulkDeleteError,
                );
              }
            },
          },
        ],
      );
    }, [l10n]);

    const handleBulkExport = React.useCallback(async () => {
      try {
        await chatSessionStore.bulkExportSessions();
      } catch {
        Alert.alert(
          l10n.common.error,
          l10n.components.sidebarContent.bulkExportError,
        );
      }
    }, [l10n]);

    // Key extractor for SectionList
    const keyExtractor = React.useCallback(
      (item: SessionMetaData) => item.id,
      [],
    );

    // Render section header (date labels)
    const renderSectionHeader = React.useCallback(
      ({section}: {section: {title: string}}) => (
        <View style={styles.drawerSection}>
          <Text variant="bodySmall" style={styles.dateLabel}>
            {section.title}
          </Text>
        </View>
      ),
      [styles.drawerSection, styles.dateLabel],
    );

    // Render session item
    // observer() HOC handles MobX reactivity for chatSessionStore.activeSessionId
    const renderItem = React.useCallback(
      ({item}: {item: SessionMetaData}) => {
        const isActive = chatSessionStore.activeSessionId === item.id;
        const isSelected = chatSessionStore.selectedSessionIds.has(item.id);
        return (
          <SessionItem
            session={item}
            isActive={isActive}
            isPinned={item.pinned || false}
            onPress={handleSessionPress}
            onLongPress={handleSessionLongPress}
            menuVisible={menuVisible}
            menuPosition={menuPosition}
            onMenuDismiss={closeMenu}
            onPressPin={handlePressPin}
            onPressRename={handlePressRename}
            onPressDelete={onPressDelete}
            onPressExport={handlePressExport}
            onPressSelect={handlePressSelect}
            isSelectionMode={chatSessionStore.isSelectionMode}
            isPreparing={isPreparing}
            isSelected={isSelected}
            onToggleSelection={handleToggleSelection}
            theme={theme}
            styles={styles}
            l10n={l10n}
          />
        );
      },
      [
        handleSessionPress,
        handleSessionLongPress,
        menuVisible,
        menuPosition,
        closeMenu,
        handlePressPin,
        handlePressRename,
        onPressDelete,
        handlePressExport,
        handlePressSelect,
        handleToggleSelection,
        isPreparing,
        theme,
        styles,
        l10n,
      ],
    );

    // History stays a complete workspace: direct tools above grouped conversations.
    const ListHeaderComponent = React.useMemo(() => {
      const links = [
        {
          route: ROUTES.CHAT,
          label: l10n.components.sidebarContent.menuItems.chat,
          id: 'chat',
          icon: <ChatIcon stroke={theme.colors.primary} />,
        },
        {
          route: ROUTES.PALS,
          label: l10n.components.sidebarContent.menuItems.pals,
          id: 'pals',
          icon: <PalIcon stroke={theme.colors.primary} />,
        },
        {
          route: ROUTES.PATTERNS,
          label: l10n.components.sidebarContent.menuItems.patterns,
          id: 'patterns',
          icon: <GridIcon stroke={theme.colors.primary} />,
        },
        {
          route: ROUTES.SPACES,
          label: 'Spaces',
          id: 'spaces',
          icon: <GridIcon stroke={theme.colors.primary} />,
        },
        {
          route: ROUTES.MODELS,
          label: l10n.components.sidebarContent.menuItems.models,
          id: 'models',
          icon: <ModelIcon stroke={theme.colors.primary} />,
        },
        {
          route: ROUTES.BENCHMARK,
          label: l10n.components.sidebarContent.menuItems.benchmark,
          id: 'benchmark',
          icon: <BenchmarkIcon stroke={theme.colors.primary} />,
        },
        {
          route: ROUTES.SETTINGS,
          label: l10n.components.sidebarContent.menuItems.settings,
          id: 'settings',
          icon: <SettingsIcon stroke={theme.colors.primary} />,
        },
        {
          route: ROUTES.APP_INFO,
          label: l10n.components.sidebarContent.menuItems.appInfo,
          id: 'app-info',
          icon: <AppInfoIcon stroke={theme.colors.primary} />,
        },
        ...(isDebugMode
          ? [
              {
                route: ROUTES.DEV_TOOLS,
                label: 'Dev Tools',
                id: 'dev-tools',
                icon: <SettingsIcon stroke={theme.colors.primary} />,
              },
            ]
          : []),
      ];
      return (
        <View style={styles.listHeader}>
          <View style={styles.identityRow}>
            <ThreadAvatar size={40} paused />
            <View style={styles.identityCopy}>
              <Text accessibilityRole="header" style={styles.identityTitle}>
                Your conversations
              </Text>
              <Text style={styles.identityCaption}>
                Resume a chat or start a new one.
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close history"
              style={styles.sessionActions}
              onPress={() => props.navigation.closeDrawer()}>
              <Icon
                name="close"
                size={20}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>
          </View>
          <Button
            testID="history-new-chat"
            disabled={isPreparing}
            accessibilityState={{disabled: isPreparing, busy: isPreparing}}
            mode="contained"
            icon="plus"
            contentStyle={styles.newChatContent}
            onPress={() => {
              if (chatSessionStore.isPreparing) {
                return;
              }
              chatSessionStore.resetActiveSession();
              props.navigation.navigate(ROUTES.CHAT);
            }}>
            New chat
          </Button>
          <View style={styles.toolsHeading}>
            <Text accessibilityRole="header" style={styles.eyebrow}>
              QUICK ACCESS
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Open projects"
              onPress={() => props.navigation.navigate(ROUTES.WORKSPACE)}>
              <Text style={styles.workspaceLink}>Projects →</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.toolsGrid}>
            {links
              .filter(
                link =>
                  showTools || link.id === 'models' || link.id === 'settings',
              )
              .map(link => (
                <TouchableOpacity
                  key={link.id}
                  testID={`drawer-item-${link.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={link.label}
                  style={styles.toolLink}
                  onPress={() => props.navigation.navigate(link.route)}>
                  {link.icon}
                  <Text style={styles.toolLabel}>{link.label}</Text>
                </TouchableOpacity>
              ))}
          </View>
          <Button
            accessibilityState={{expanded: showTools}}
            onPress={() => setShowTools(value => !value)}>
            {showTools ? 'Fewer tools' : 'More tools'}
          </Button>
          <View style={styles.historyHeading}>
            <Text accessibilityRole="header" style={styles.historyTitle}>
              Conversation history
            </Text>
            <Text style={styles.identityCaption}>
              Use the ••• menu to pin, rename, export or select.
            </Text>
          </View>
        </View>
      );
    }, [l10n, theme, styles, props.navigation, isPreparing, showTools]);

    return (
      <GestureHandlerRootView style={styles.sidebarContainer}>
        <View
          style={[
            styles.contentWrapper,
            {paddingTop: insets.top, paddingBottom: insets.bottom},
          ]}>
          {isPreparing ? (
            <Text
              testID="history-chat-preparing"
              accessible
              accessibilityLiveRegion="polite"
              style={styles.preparingBanner}>
              Preparing your message. You can switch conversations when it is
              ready.
            </Text>
          ) : null}
          {chatSessionStore.isSelectionMode ? (
            <>
              <SelectionModeHeader
                selectedCount={chatSessionStore.selectedCount}
                onCancel={handleExitSelectionMode}
                onExport={handleBulkExport}
                onDelete={handleBulkDelete}
                l10n={l10n}
                theme={theme}
                styles={styles}
              />
              <SelectAllRow
                allSelected={chatSessionStore.allSelected}
                onToggle={() =>
                  chatSessionStore.allSelected
                    ? chatSessionStore.deselectAllSessions()
                    : chatSessionStore.selectAllSessions()
                }
                l10n={l10n}
                styles={styles}
              />
              <Divider style={styles.selectAllDivider} />
              <SectionList
                sections={sections}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                renderSectionHeader={renderSectionHeader}
                stickySectionHeadersEnabled={false}
                contentContainerStyle={styles.scrollViewContent}
              />
            </>
          ) : (
            <SectionList
              sections={sections}
              keyExtractor={keyExtractor}
              renderItem={renderItem}
              renderSectionHeader={renderSectionHeader}
              ListHeaderComponent={ListHeaderComponent}
              stickySectionHeadersEnabled={false}
              contentContainerStyle={styles.scrollViewContent}
            />
          )}
        </View>
        <RenameModal
          visible={sessionToRename !== null}
          onClose={() => setSessionToRename(null)}
          session={sessionToRename}
        />
      </GestureHandlerRootView>
    );
  },
);
