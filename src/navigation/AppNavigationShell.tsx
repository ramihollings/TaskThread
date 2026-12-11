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
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {ROUTES} from '../utils/navigationConstants';
import {DownloadOverlay} from '../components/DownloadOverlay';
import {useSuprTheme} from '../components/SuprSurface';
import {
  CompanionActionSheet,
  ThreadAttentionPill,
} from '../components/ThreadPresenceDock';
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
            borderWidth: active ? supr.borderWidth.thin : 0,
            borderColor: active ? supr.colors.borderStrong : 'transparent',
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
}> = ({routeName, onNavigate, children}) => {
  const supr = useSuprTheme();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const rail = width >= 840;
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [companionSheetVisible, setCompanionSheetVisible] = useState(false);

  // Light-veil transition pulse whenever the route or Dark/Light theme changes
  const veilOpacity = useSharedValue(0);
  const sceneOpacity = useSharedValue(1);

  useEffect(() => {
    veilOpacity.value = withSequence(
      withTiming(0.22, {
        duration: supr.motion.durationFast,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      }),
      withTiming(0, {
        duration: supr.motion.durationSlow,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      }),
    );
    sceneOpacity.value = 0.92;
    sceneOpacity.value = withTiming(1, {
      duration: supr.motion.durationBase,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [
    routeName,
    supr.mode,
    supr.motion.durationBase,
    supr.motion.durationFast,
    supr.motion.durationSlow,
    sceneOpacity,
    veilOpacity,
  ]);

  const veilStyle = useAnimatedStyle(() => ({
    opacity: veilOpacity.value,
  }));

  const sceneAnimStyle = useAnimatedStyle(() => ({
    opacity: sceneOpacity.value,
  }));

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
          onPress={() => {
            Keyboard.dismiss();
            onNavigate(item.route);
          }}
          onLongPress={
            item.route === ROUTES.THREAD
              ? () => {
                  Keyboard.dismiss();
                  setCompanionSheetVisible(true);
                }
              : undefined
          }
        />
      ))}
      {rail ? (
        <Text style={[styles.railNote, {color: supr.colors.textMuted}]}>
          {'Supr UI · Cobalt\nLocal + Firebase'}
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
        <Animated.View
          style={[
            styles.scene,
            pageOwnsHeader && {paddingTop: insets.top},
            sceneAnimStyle,
          ]}>
          {children}
          {/* Luminous Cobalt Light-Transition Veil on route & theme changes */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.lightTransitionVeil,
              {backgroundColor: supr.colors.cobaltGlowSoft},
              veilStyle,
            ]}
          />
        </Animated.View>
        {!keyboardVisible ? (
          <ThreadAttentionPill
            routeName={routeName}
            onPress={() => setCompanionSheetVisible(true)}
          />
        ) : null}
        <DownloadOverlay />
      </View>
      {!rail && !keyboardVisible ? navigation : null}
      <CompanionActionSheet
        visible={companionSheetVisible}
        onClose={() => setCompanionSheetVisible(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {flex: 1},
  rootRail: {flexDirection: 'row'},
  contentColumn: {flex: 1, minWidth: 0},
  scene: {flex: 1, minWidth: 0, overflow: 'hidden'},
  lightTransitionVeil: {
    ...StyleSheet.absoluteFillObject,
  },
  navigation: {gap: 4},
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
  barItem: {paddingVertical: 6, paddingHorizontal: 4},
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
