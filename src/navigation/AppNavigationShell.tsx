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
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {observer} from 'mobx-react-lite';
import {threadGlass} from '../theme/threadGlass';
import {AddOrb, GlassIcon, GlassLens, type Illustration} from './GlassArt';
import {AddSource} from '../screens/inbox/AddSource';
import {SUPR_BASE_MS, SUPR_EASE_OUT} from '../theme/transitions';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  useReducedMotion,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {createTabRefs, TabScroll} from './TabScroll';
import {ROUTES} from '../utils/navigationConstants';
import {DownloadOverlay} from '../components/DownloadOverlay';
import {useSuprTheme} from '../components/SuprSurface';
import {ThreadAttentionPill} from '../components/ThreadPresenceDock';
import {isCloudUiVisible} from '../services/privacy/cloudVisibility';
import {getDestinationForRoute, PRIMARY_DESTINATIONS} from './destinations';

const NavTabItem: React.FC<{
  route: string;
  label: string;
  icon: Illustration;
  active: boolean;
  rail: boolean;
  onPress: () => void;
}> = ({route, label, icon, active, rail, onPress}) => {
  const theme = useSuprTheme();
  const dark = theme.mode === 'dark';
  const reduced = useReducedMotion();
  const selection = useSharedValue(Number(active));
  const scale = useSharedValue(1);
  useEffect(() => {
    selection.value = reduced
      ? Number(active)
      : withSpring(Number(active), theme.motion.springSnappy);
  }, [active, reduced, selection, theme.motion.springSnappy]);
  const art = useAnimatedStyle(() => ({
    opacity: 0.74 + selection.value * 0.26,
    transform: [
      {translateY: rail ? 0 : -1.5 * selection.value},
      {scale: scale.value * (0.92 + 0.16 * selection.value)},
    ],
  }));
  const lens = useAnimatedStyle(() => ({
    opacity: selection.value,
    transform: [{scale: 0.86 + 0.14 * selection.value}],
  }));
  return (
    <Pressable
      testID={`destination-${route}`}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{selected: active}}
      onPressIn={() => {
        if (!reduced) scale.value = withTiming(0.89, {duration: 90});
      }}
      onPressOut={() => {
        if (!reduced) scale.value = withSpring(1, theme.motion.springSnappy);
      }}
      onPress={onPress}
      style={[styles.item, rail ? styles.railItem : styles.barItem]}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.lens,
          {
            backgroundColor: threadGlass[theme.mode].selection,
            borderColor: threadGlass[theme.mode].edge,
            borderTopColor: threadGlass[theme.mode].shine,
          },
          lens,
        ]}
      />
      <Animated.View pointerEvents="none" style={art}>
        <GlassIcon name={icon} size={rail ? 27 : 29} dark={dark} />
      </Animated.View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        style={[
          styles.label,
          rail && styles.railLabel,
          {
            color: active
              ? threadGlass[theme.mode].selectedText
              : dark
                ? '#D7DCEF'
                : '#485472',
            fontWeight: active
              ? theme.typography.weights.semibold
              : theme.typography.weights.medium,
          },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
};

function DockAdd({
  open,
  rail,
  onPress,
}: {
  open: boolean;
  rail: boolean;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const theme = useSuprTheme();
  const spin = useSharedValue(0);
  const scale = useSharedValue(1);
  useEffect(() => {
    spin.value = reduced
      ? Number(open)
      : withTiming(Number(open), {
          duration: SUPR_BASE_MS,
          easing: SUPR_EASE_OUT,
        });
  }, [open, reduced, spin]);
  const style = useAnimatedStyle(() => ({
    transform: [{rotate: spin.value * 45 + 'deg'}, {scale: scale.value}],
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{expanded: open}}
      testID="add-to-thread"
      accessibilityLabel="Add to Task Thread"
      accessibilityHint="Voice, files, links, feeds, mail and connections"
      onPress={onPress}
      onPressIn={() => {
        if (!reduced) scale.value = withTiming(0.9, {duration: 90});
      }}
      onPressOut={() => {
        if (!reduced) scale.value = withSpring(1, theme.motion.springSnappy);
      }}
      style={[styles.add, rail && styles.railAdd]}>
      {!rail && (
        <View
          pointerEvents="none"
          style={[
            styles.orbit,
            {
              borderColor: threadGlass[theme.mode].shine,
              backgroundColor: threadGlass[theme.mode].selection,
            },
          ]}
        />
      )}
      <Animated.View pointerEvents="none" style={[styles.orb, style]}>
        <AddOrb size={rail ? 58 : 66} />
      </Animated.View>
    </Pressable>
  );
}

export const AppNavigationShell: React.FC<{
  routeName: string;
  onNavigate: (route: string, params?: Record<string, string>) => void;
  children: React.ReactNode;
}> = observer(({routeName, onNavigate, children}) => {
  const supr = useSuprTheme();
  const cloudVisible = isCloudUiVisible();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const rail = width >= 840;
  const [tabRefs] = useState(createTabRefs);
  const reduced = useReducedMotion();
  const returnToTop = (route: string) =>
    tabRefs.get(route)?.current?.scrollTo?.({y: 0, animated: !reduced});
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
      show?.remove();
      hide?.remove();
    };
  }, []);

  const [adding, showAdd] = useState(false);
  const dark = supr.mode === 'dark';
  const selected = getDestinationForRoute(routeName);
  const scene = useSharedValue(1);
  useEffect(() => {
    if (reduced) {
      scene.value = 1;
      return;
    }
    scene.value = 0;
    scene.value = withTiming(1, {
      duration: SUPR_BASE_MS,
      easing: SUPR_EASE_OUT,
    });
  }, [routeName, scene, reduced]);
  const transition = useAnimatedStyle(() => ({
    opacity: 0.85 + scene.value * 0.15,
    transform: [{translateY: 5 * (1 - scene.value)}],
  }));
  const go = (route: string, params?: Record<string, string>) => {
    showAdd(false);
    returnToTop(route);
    if (params) onNavigate(route, params);
    else onNavigate(route);
  };
  const add = (
    <DockAdd
      rail={rail}
      open={adding}
      onPress={() => {
        Keyboard.dismiss();
        if (!adding && !reduced) {
          try {
            ReactNativeHapticFeedback?.trigger?.('impactLight', {
              enableVibrateFallback: false,
              ignoreAndroidSystemSettings: false,
            });
          } catch {
            // A missing vibration service must never block capture.
          }
        }
        showAdd(!adding);
      }}
    />
  );
  const pageOwnsHeader = [
    ROUTES.THREAD,
    ROUTES.ACTIVITY,
    ROUTES.WORKSPACE,
    ROUTES.EXPLORE,
  ].some(route => route === routeName);

  const navigation = (
    <View
      testID={rail ? 'workspace-navigation-rail' : 'workspace-navigation-bar'}
      accessibilityRole="tablist"
      style={[
        rail
          ? [
              styles.rail,
              {
                paddingTop: insets.top + 24,
                backgroundColor: supr.colors.surface,
                borderColor: supr.colors.border,
              },
            ]
          : styles.bar,
      ]}>
      {!rail && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.glass,
            {
              borderColor: threadGlass[supr.mode].edge,
              borderTopColor: threadGlass[supr.mode].shine,
            },
          ]}>
          <GlassLens dark={dark} />
        </View>
      )}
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
      {rail && add}
      {PRIMARY_DESTINATIONS.map((item, index) => (
        <React.Fragment key={item.route}>
          {!rail && index === 2 && add}
          <NavTabItem
            route={item.route}
            label={item.label}
            icon={item.icon}
            active={selected === item.route}
            rail={rail}
            onPress={() => {
              Keyboard.dismiss();
              if (routeName === item.route) {
                returnToTop(item.route);
                return;
              }
              onNavigate(item.route);
            }}
          />
        </React.Fragment>
      ))}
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
        <Animated.View
          style={[
            styles.scene,
            pageOwnsHeader && {paddingTop: insets.top},
            transition,
          ]}>
          <TabScroll.Provider value={tabRefs}>{children}</TabScroll.Provider>
        </Animated.View>
        {!keyboardVisible ? (
          <ThreadAttentionPill
            routeName={routeName}
            onPress={route => {
              returnToTop(route);
              onNavigate(route);
            }}
          />
        ) : null}
        <DownloadOverlay />
      </View>
      {!rail && !keyboardVisible && (
        <View
          style={[
            styles.shelf,
            {
              paddingBottom: Math.max(insets.bottom, 8),
              backgroundColor: supr.colors.background,
            },
          ]}>
          {navigation}
        </View>
      )}
      {adding && (
        <AddSource
          close={() => showAdd(false)}
          voice={() => go(ROUTES.CAPTURE)}
          email={() => go(ROUTES.ACTIVITY, {section: 'email'})}
          connections={() => go(ROUTES.ACTIVITY, {section: 'connections'})}
          added={notice => go(ROUTES.ACTIVITY, {section: 'inbox', notice})}
          saved={reviewId =>
            go(ROUTES.WORKSPACE, {section: 'notebook', reviewId})
          }
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: {flex: 1},
  rootRail: {flexDirection: 'row'},
  contentColumn: {flex: 1, minWidth: 0},
  scene: {flex: 1, minWidth: 0, overflow: 'hidden'},

  shelf: {paddingHorizontal: 12, paddingTop: 8, alignItems: 'center'},
  bar: {
    width: '100%',
    maxWidth: 510,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    gap: 1,
  },
  glass: {overflow: 'hidden', borderWidth: 1, borderRadius: 36},
  lens: {borderRadius: 26, borderWidth: 1},
  add: {width: 66, height: 58, alignItems: 'center', justifyContent: 'center'},
  railAdd: {alignSelf: 'center', marginBottom: 10},
  orbit: {
    position: 'absolute',
    height: 62,
    width: 62,
    borderRadius: 31,
    borderWidth: 1,
  },
  orb: {
    shadowColor: '#827BFF',
    shadowOpacity: 0.3,
    shadowRadius: 9,
    shadowOffset: {width: 0, height: 4},
  },
  barItem: {flex: 1, height: 58, minWidth: 0, gap: 1},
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
  railItem: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  label: {fontSize: 12, lineHeight: 16, textAlign: 'center'},
  railLabel: {fontSize: 14, lineHeight: 20, flexShrink: 1, textAlign: 'left'},
  railNote: {marginTop: 'auto', padding: 12, fontSize: 12, lineHeight: 16},
});
