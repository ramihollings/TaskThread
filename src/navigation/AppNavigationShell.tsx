import React, {useEffect, useState} from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {useTheme} from '../hooks';
import {ROUTES} from '../utils/navigationConstants';
import {DownloadOverlay} from '../components/DownloadOverlay';
import {getDestinationForRoute, PRIMARY_DESTINATIONS} from './destinations';

export const AppNavigationShell: React.FC<{
  routeName: string;
  onNavigate: (route: string) => void;
  children: React.ReactNode;
}> = ({routeName, onNavigate, children}) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const rail = width >= 840;
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true),
    );
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const selected = getDestinationForRoute(routeName);
  const pageOwnsHeader = [
    ROUTES.THREAD,
    ROUTES.CAPTURE,
    ROUTES.WORKSPACE,
    ROUTES.LIBRARY,
  ].some(route => route === routeName);
  const navigation = (
    <View
      testID={rail ? 'workspace-navigation-rail' : 'workspace-navigation-bar'}
      accessibilityRole="tablist"
      style={[
        styles.navigation,
        rail
          ? [
              styles.rail,
              {paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24},
            ]
          : [styles.bar, {paddingBottom: Math.max(insets.bottom, 8)}],
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outlineVariant,
        },
      ]}>
      {rail ? (
        <Text style={[styles.brand, {color: theme.colors.onSurface}]}>
          Task Thread
        </Text>
      ) : null}
      {PRIMARY_DESTINATIONS.map(item => {
        const active = selected === item.route;
        return (
          <Pressable
            key={item.route}
            testID={`destination-${item.route}`}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{selected: active}}
            onPress={() => {
              Keyboard.dismiss();
              onNavigate(item.route);
            }}
            style={({pressed}) => [
              styles.item,
              rail ? styles.railItem : styles.barItem,
              {
                backgroundColor: active
                  ? theme.colors.secondaryContainer
                  : 'transparent',
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <Icon
              name={item.icon}
              size={23}
              color={
                active
                  ? theme.colors.onSecondaryContainer
                  : theme.colors.onSurfaceVariant
              }
            />
            <Text
              style={[
                styles.label,
                rail && styles.railLabel,
                {
                  color: active
                    ? theme.colors.onSecondaryContainer
                    : theme.colors.onSurfaceVariant,
                },
              ]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
      {rail ? (
        <Text style={[styles.railNote, {color: theme.colors.onSurfaceVariant}]}>
          {'Your ideas.\nYour space.'}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View
      style={[
        styles.root,
        rail && styles.rootRail,
        {backgroundColor: theme.colors.background},
      ]}>
      {rail ? navigation : null}
      <View style={styles.contentColumn}>
        <View
          style={[styles.scene, pageOwnsHeader && {paddingTop: insets.top}]}>
          {children}
        </View>
        <DownloadOverlay />
      </View>
      {!rail && !keyboardVisible ? navigation : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {flex: 1},
  rootRail: {flexDirection: 'row'},
  contentColumn: {flex: 1, minWidth: 0},
  scene: {flex: 1, minWidth: 0, overflow: 'hidden'},
  navigation: {gap: 4},
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  rail: {
    width: 192,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    gap: 10,
  },
  brand: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600',
    paddingHorizontal: 12,
    marginBottom: 28,
  },
  item: {
    borderRadius: 20,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  barItem: {flex: 1, paddingVertical: 6, paddingHorizontal: 2},
  railItem: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    padding: 14,
    gap: 12,
  },
  label: {fontSize: 11, lineHeight: 16, fontWeight: '600', textAlign: 'center'},
  railLabel: {fontSize: 14, lineHeight: 20, flexShrink: 1, textAlign: 'left'},
  railNote: {marginTop: 'auto', padding: 14, fontSize: 14, lineHeight: 22},
});
