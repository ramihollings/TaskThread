import {avatarPresence} from '../../services/avatarPresence';
import React, {useRef, useState} from 'react';
import {PanResponder, Pressable, StyleSheet, View} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {useAnimationGate} from '../ThreadAvatar/useAnimationGate';

export function snapPortrait(dx: number, limit: number) {
  return Math.abs(dx) < limit * 0.5 ? 0 : Math.sign(dx) * limit;
}

/** A horizontal drag moves only the portrait. Vertical gestures stay with the page. */
export function PortraitDock({
  size,
  children,
  onPress,
  motion,
}: {
  size: number;
  children: React.ReactNode;
  onPress: () => void;
  motion: boolean;
}) {
  const [width, setWidth] = useState(0);
  const dock = useRef(0);
  const start = useRef(0);
  const offset = useSharedValue(0);
  const limit = Math.max(0, (width - size) / 2 - 5);
  const animate = useAnimationGate() && motion;
  const [side, setSide] = useState(0);
  const settle = React.useCallback(
    (next: number) => {
      dock.current = next;
      setSide(Math.sign(next));
      offset.value = animate
        ? withSpring(next, {damping: 18, stiffness: 185})
        : next;
    },
    [animate, offset],
  );
  React.useEffect(() => {
    settle(Math.sign(dock.current) * limit);
  }, [limit, settle]);
  const pan = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          limit > 0 &&
          Math.abs(g.dx) > 9 &&
          Math.abs(g.dx) > Math.abs(g.dy) * 1.45,
        onPanResponderGrant: () => {
          start.current = dock.current;
        },
        onPanResponderMove: (_, g) => {
          offset.value = Math.max(
            -limit,
            Math.min(limit, start.current + g.dx),
          );
        },
        onPanResponderRelease: (_, g) =>
          settle(snapPortrait(start.current + g.dx, limit)),
        onPanResponderTerminate: () => settle(start.current),
      }),
    [limit, offset, settle],
  );
  const position = useAnimatedStyle(() => ({
    transform: [{translateX: offset.value}],
  }));
  return (
    <View
      testID="home-presence-dock"
      style={styles.dock}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <Animated.View style={position} {...pan.panHandlers}>
        <Pressable
          testID="home-presence-customize"
          accessibilityRole="button"
          accessibilityLabel="Personalize your Thread avatar"
          accessibilityHint="Tap to change the look. Hold to focus or drag sideways to move."
          accessibilityValue={{
            text: side === 0 ? 'Centered' : side < 0 ? 'Left' : 'Right',
          }}
          accessibilityActions={[
            {name: 'left', label: 'Move left'},
            {name: 'center', label: 'Center avatar'},
            {name: 'right', label: 'Move right'},
          ]}
          onAccessibilityAction={e =>
            settle(
              e.nativeEvent.actionName === 'left'
                ? -limit
                : e.nativeEvent.actionName === 'right'
                  ? limit
                  : 0,
            )
          }
          onLongPress={() => avatarPresence.signal('FOCUS')}
          onPress={onPress}>
          {children}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {width: '100%', overflow: 'hidden', alignItems: 'center'},
});
