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
import {observer} from 'mobx-react-lite';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import {AgreementEntry} from '../screens/WorkspaceHome/Agreements';
import {ROUTES} from '../utils/navigationConstants';
import {DownloadOverlay} from '../components/DownloadOverlay';
import {useSuprTheme} from '../components/SuprSurface';
import {
  CompanionActionSheet,
  ThreadAttentionPill,
} from '../components/ThreadPresenceDock';
import {isCloudUiVisible} from '../services/privacy/cloudVisibility';
import {getDestinationForRoute, PRIMARY_DESTINATIONS} from './destinations';

const NavTabItem: React.FC<{
  route: string;
  label: string;
  icon: string;
  active: boolean;
  rail: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}> = ({route, label, icon, active, rail, onPress, onLongPress}) => {
  const supr = useSuprTheme();
  const scale = useSharedValue(1);
  const indicatorScale = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    indicatorScale.value = withSpring(active ? 1 : 0, supr.motion.springSnappy);
  }, [active, indicatorScale, supr.motion.springSnappy]);

  const itemAnimStyle = useAnimatedStyle(() => ({
    transform: [{scale: scale.value}],
  }));

  const pillAnimStyle = useAnimatedStyle(() => ({
    opacity: indicatorScale.value,
    transform: [{scaleX: 0.6 + indicatorScale.value * 0.4}],
  }));

  return (
    <Animated.View
      style={[rail ? undefined : styles.barItemHost, itemAnimStyle]}>
      <Pressable
        testID={`destination-${route}`}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{selected: active}}
        onPressIn={() => {
          scale.value = withSpring(0.95, supr.motion.springSnappy);
        }}
        onPressOut={() => {
          scale.value = withSpring(1, supr.motion.springSnappy);
        }}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({pressed}) => [
          styles.item,
          rail ? styles.railItem : styles.barItem,
          {
            borderRadius: supr.radii.rounded, // 8px Supr UI control radius
            backgroundColor: active
              ? supr.colors.surfaceRaised
              : pressed
                ? supr.colors.surface
                : 'transparent',
          },
        ]}>
        <Animated.View
          style={[
            rail ? styles.railActiveBar : styles.topActiveBeam,
            {backgroundColor: supr.colors.brand},
            pillAnimStyle,
          ]}
        />
        <Icon
          name={icon}
          size={20}
          color={active ? supr.colors.brand : supr.colors.textMuted}
        />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[
            styles.label,
            rail && styles.railLabel,
            {
              color: active ? supr.colors.text : supr.colors.textMuted,
              fontWeight: active
                ? supr.typography.weights.semibold
                : supr.typography.weights.medium,
            },
          ]}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
};

export const AppNavigationShell: React.FC<{
  routeName: string;
  onNavigate: (route: string) => void;
  children: React.ReactNode;
}> = observer(({routeName, onNavigate, children}) => {
  const supr = useSuprTheme();
  const cloudVisible = isCloudUiVisible();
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
    ROUTES.ACTIVITY,
    ROUTES.WORKSPACE,
    ROUTES.EXPLORE,
  ].some(route => route === routeName);

  const [recap, setRecap] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const openActions = () => {
    Keyboard.dismiss();
    setTrayOpen(true);
  };
  const navigation = (
    <View
      testID={rail ? 'workspace-navigation-rail' : 'workspace-navigation-bar'}
      accessibilityRole="tablist"
      style={[
        styles.navigation,
        rail
          ? [
              styles.rail,
              {paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20},
            ]
          : [styles.bar, {paddingBottom: Math.max(insets.bottom, 8)}],
        {
          backgroundColor: supr.colors.surface,
          borderColor: supr.colors.border,
        },
      ]}>
      {rail ? (
        <View style={styles.brandRow}>
          <View
            style={[styles.brandDot, {backgroundColor: supr.colors.brand}]}
          />
          <Text style={[styles.brand, {color: supr.colors.text}]}>
            Task Thread
          </Text>
        </View>
      ) : null}
      {PRIMARY_DESTINATIONS.map(item => (
        <NavTabItem
          key={item.route}
          route={item.route}
          label={item.label}
          icon={item.icon}
          active={selected === item.route}
          rail={rail}
          onLongPress={item.route === ROUTES.THREAD ? openActions : undefined}
          onPress={() => {
            Keyboard.dismiss();
            onNavigate(item.route);
          }}
        />
      ))}
      <Pressable
        testID="quick-actions"
        accessibilityRole="button"
        accessibilityLabel="Quick actions"
        onPress={openActions}
        style={({pressed}) => [
          styles.quickButton,
          {
            opacity: pressed ? 0.75 : 1,
            backgroundColor: supr.colors.brand,
            borderRadius: supr.radii.circular,
          },
        ]}>
        <Icon name="plus" size={24} color={supr.colors.brandForeground} />
      </Pressable>
      {rail ? (
        <Text
          testID="navigation-rail-mode"
          style={[styles.railNote, {color: supr.colors.textMuted}]}>
          {cloudVisible ? 'Local + Cloud' : 'On device'}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View
      style={[
        styles.root,
        rail && styles.rootRail,
        {backgroundColor: supr.colors.background},
      ]}>
      {rail ? navigation : null}
      <View style={styles.contentColumn}>
        <View
          style={[styles.scene, pageOwnsHeader && {paddingTop: insets.top}]}>
          {children}
        </View>
        {!keyboardVisible && !trayOpen ? (
          <ThreadAttentionPill routeName={routeName} onPress={openActions} />
        ) : null}
        <DownloadOverlay />
      </View>
      {!rail && !keyboardVisible ? navigation : null}
      {recap && <AgreementEntry initial="" onClose={() => setRecap(false)} />}
      <CompanionActionSheet
        onRecap={() => setRecap(true)}
        expanded={trayOpen}
        setExpanded={setTrayOpen}
        routeName={routeName}
        onNavigate={onNavigate}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: {flex: 1},
  rootRail: {flexDirection: 'row'},
  contentColumn: {flex: 1, minWidth: 0},
  scene: {flex: 1, minWidth: 0, overflow: 'hidden'},

  navigation: {gap: 4},
  quickButton: {
    height: 48,
    width: 48,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: 8,
    gap: 4,
  },
  barItemHost: {flex: 1},
  rail: {
    width: 196,
    borderRightWidth: 1,
    paddingHorizontal: 12,
    gap: 6,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 9999,
  },
  brand: {
    fontSize: 18,
    lineHeight: 28,
    fontWeight: '700',
  },
  item: {
    position: 'relative',
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    overflow: 'hidden',
  },
  barItem: {paddingVertical: 6, paddingHorizontal: 1},
  railItem: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  topActiveBeam: {
    position: 'absolute',
    top: 0,
    width: 24,
    height: 2,
    borderRadius: 9999,
  },
  railActiveBar: {
    position: 'absolute',
    left: 0,
    width: 3,
    height: 20,
    borderRadius: 9999,
  },
  label: {fontSize: 12, lineHeight: 16, textAlign: 'center'},
  railLabel: {fontSize: 14, lineHeight: 20, flexShrink: 1, textAlign: 'left'},
  railNote: {marginTop: 'auto', padding: 12, fontSize: 12, lineHeight: 16},
});
