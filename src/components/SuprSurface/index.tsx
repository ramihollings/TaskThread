/**
 * Supr UI Native Design System Surface (`src/components/SuprSurface/`)
 *
 * Implements:
 * 1. `useSuprTheme()`: Reactive dark/light Supr UI token hook (`#000000` / `#1456F0` dark,
 *    `#FFFFFF` / `#1456F0` light) synced with `uiStore.colorScheme`.
 * 2. `SuprLightSweepSvg`: Animated SVG cobalt light-filament & optical grid header
 *    that breathes and sweeps across screen transitions while respecting reduced motion.
 * 3. Canonical Supr UI Milestone 1 primitives styled strictly from `suprTokens.ts`:
 *    - `SuprButton` (`primary` | `secondary` | `outline` | `ghost` | `danger`; solid
 *      `brandHover: #1045C0` and `dangerHover: #B91C1C` press states — zero opacity wash)
 *    - `SuprCard` (`Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`)
 *    - `SuprTabs` (`Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` with snappy spring indicator)
 *    - `SuprSwitch` (`track: #737373` unchecked, `brand: #1456F0` checked, snappy spring `400/30`)
 *    - `SuprThemeToggle`: Crisp 1-tap Dark / Light mode switcher with luminous beam transition.
 */

import React, {createContext, useContext, useEffect, useState} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {useAnimationGate} from '../ThreadAvatar/useAnimationGate';
import {uiStore} from '../../store/UIStore';
import {
  SUPR_BORDER_WIDTH,
  SUPR_MOTION,
  SUPR_RADII,
  SUPR_SPACING,
  SUPR_TYPOGRAPHY,
  type SuprSemanticColors,
  type SuprTheme,
  type SuprThemeMode,
} from '../../theme/suprTokens';
import {threadGlass} from '../../theme/threadGlass';
import {darkColors, lightColors} from '../../theme/tokens/colors';

const CANONICAL_DARK_COLORS: SuprSemanticColors = {
  background: darkColors.background,
  surface: darkColors.surface,
  surfaceRaised: darkColors.surfaceContainerHigh,
  border: darkColors.border,
  borderStrong: darkColors.activeBorder,
  text: darkColors.text,
  textMuted: darkColors.textSecondary,
  brand: darkColors.primary,
  brandHover: darkColors.btnPrimaryText,
  brandForeground: darkColors.onPrimary,
  danger: darkColors.error,
  dangerHover: darkColors.errorContainer,
  dangerSolid: darkColors.error,
  track: darkColors.bgStatusIdle,
  success: darkColors.bgStatusActive,
  warning: darkColors.secondary,
  cobaltGlowSoft: darkColors.dividerChampagne,
  cobaltGlowLine: darkColors.activeBorder,
};

const CANONICAL_LIGHT_COLORS: SuprSemanticColors = {
  background: lightColors.background,
  surface: lightColors.surface,
  surfaceRaised: lightColors.surfaceVariant,
  border: lightColors.divider,
  borderStrong: lightColors.activeBorder,
  text: lightColors.text,
  textMuted: lightColors.textSecondary,
  brand: lightColors.primary,
  brandHover: lightColors.btnPrimaryText,
  brandForeground: lightColors.onPrimary,
  danger: lightColors.error,
  dangerHover: lightColors.onErrorContainer,
  dangerSolid: lightColors.error,
  track: lightColors.bgStatusIdle,
  success: lightColors.bgStatusActive,
  warning: lightColors.secondary,
  cobaltGlowSoft: lightColors.menuBackgroundActive,
  cobaltGlowLine: lightColors.dividerChampagne,
};

const canonicalSurfaceTheme: Record<SuprThemeMode, SuprTheme> = {
  dark: {
    mode: 'dark',
    colors: CANONICAL_DARK_COLORS,
    spacing: SUPR_SPACING,
    radii: SUPR_RADII,
    borderWidth: SUPR_BORDER_WIDTH,
    typography: SUPR_TYPOGRAPHY,
    motion: SUPR_MOTION,
  },
  light: {
    mode: 'light',
    colors: CANONICAL_LIGHT_COLORS,
    spacing: SUPR_SPACING,
    radii: SUPR_RADII,
    borderWidth: SUPR_BORDER_WIDTH,
    typography: SUPR_TYPOGRAPHY,
    motion: SUPR_MOTION,
  },
};

export function useSuprTheme(overrideMode?: SuprThemeMode): SuprTheme {
  const activeMode: SuprThemeMode =
    overrideMode ?? (uiStore.colorScheme === 'light' ? 'light' : 'dark');
  return activeMode === 'light'
    ? canonicalSurfaceTheme.light
    : canonicalSurfaceTheme.dark;
}

/**
 * Animated SVG Cobalt Light-Field & Optical Grid (`SuprLightSweepSvg`)
 * Renders subtle architectural hairlines + a sweeping cobalt light filament
 * across page headers and transitions.
 */
export const SuprLightSweepSvg: React.FC<{
  height?: number;
  triggerKey?: string;
}> = ({height = 96, triggerKey}) => {
  const t = useSuprTheme();
  const sweep = useSharedValue(0);
  const pulse = useSharedValue(0.65);
  const shouldAnimate = useAnimationGate();

  useEffect(() => {
    if (!shouldAnimate) {
      cancelAnimation(sweep);
      cancelAnimation(pulse);
      sweep.value = 0.5;
      pulse.value = 0.85;
      return;
    }
    sweep.value = 0;
    sweep.value = withTiming(1, {
      duration: t.motion.durationSlow,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, {duration: 2400}),
        withTiming(0.55, {duration: 2400}),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sweep);
      cancelAnimation(pulse);
    };
  }, [triggerKey, pulse, shouldAnimate, sweep, t.motion.durationSlow]);

  const beamAnimatedStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
    transform: [{translateX: (sweep.value - 0.5) * 36}],
  }));

  const isDark = t.mode === 'dark';

  return (
    <View
      pointerEvents="none"
      style={[styles.svgHost, {height}]}
      testID="supr-light-sweep">
      <Animated.View style={[StyleSheet.absoluteFill, beamAnimatedStyle]}>
        <Svg
          width="100%"
          height={height}
          viewBox="0 0 800 120"
          preserveAspectRatio="none">
          <Defs>
            <RadialGradient id="suprCobaltOrb" cx="28%" cy="15%" r="65%">
              <Stop
                offset="0%"
                stopColor={t.colors.brand}
                stopOpacity={isDark ? 0.16 : 0.12}
              />
              <Stop
                offset="55%"
                stopColor={t.colors.brandHover}
                stopOpacity={isDark ? 0.06 : 0.04}
              />
              <Stop
                offset="100%"
                stopColor={t.colors.background}
                stopOpacity={0}
              />
            </RadialGradient>
            <LinearGradient
              id="suprFilamentBeam"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%">
              <Stop offset="0%" stopColor={t.colors.brand} stopOpacity={0} />
              <Stop
                offset="35%"
                stopColor={t.colors.brand}
                stopOpacity={isDark ? 0.65 : 0.55}
              />
              <Stop
                offset="70%"
                stopColor={t.colors.brandHover}
                stopOpacity={isDark ? 0.35 : 0.25}
              />
              <Stop offset="100%" stopColor={t.colors.brand} stopOpacity={0} />
            </LinearGradient>
          </Defs>

          <Rect
            x="0"
            y="0"
            width="800"
            height="120"
            fill="url(#suprCobaltOrb)"
          />

          {/* Architectural hairline grid */}
          <Line
            x1="0"
            y1="36"
            x2="800"
            y2="36"
            stroke={t.colors.border}
            strokeWidth="0.75"
            strokeOpacity={isDark ? 0.55 : 0.75}
          />
          <Line
            x1="0"
            y1="84"
            x2="800"
            y2="84"
            stroke={t.colors.border}
            strokeWidth="0.75"
            strokeOpacity={isDark ? 0.4 : 0.6}
          />
          <Line
            x1="180"
            y1="0"
            x2="240"
            y2="120"
            stroke={t.colors.brand}
            strokeWidth="0.8"
            strokeOpacity={isDark ? 0.22 : 0.16}
          />
          <Line
            x1="540"
            y1="0"
            x2="470"
            y2="120"
            stroke={t.colors.brandHover}
            strokeWidth="0.8"
            strokeOpacity={isDark ? 0.18 : 0.12}
          />

          {/* Sweeping optical filament arc */}
          <Path
            d="M 0 92 Q 260 18 520 64 T 800 28"
            fill="none"
            stroke="url(#suprFilamentBeam)"
            strokeWidth="1.6"
          />
          <Circle cx="248" cy="44" r="2.6" fill={t.colors.brand} />
          <Circle cx="518" cy="64" r="2" fill={t.colors.brandHover} />
        </Svg>
      </Animated.View>
    </View>
  );
};

// ===============================================================
// Supr UI Milestone 1 Canonical Native Components
// ===============================================================

export type SuprButtonVariant =
  'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type SuprButtonSize = 'sm' | 'md' | 'lg';

export const SuprButton: React.FC<{
  variant?: SuprButtonVariant;
  size?: SuprButtonSize;
  shape?: 'control' | 'pill';
  disabled?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}> = ({
  variant = 'primary',
  size = 'md',
  shape = 'control',
  disabled = false,
  onPress,
  accessibilityLabel,
  testID,
  icon,
  children,
}) => {
  const t = useSuprTheme();
  const scale = useSharedValue(1);

  const animatedPressStyle = useAnimatedStyle(() => ({
    transform: [{scale: scale.value}],
  }));

  const height =
    size === 'sm'
      ? t.spacing[8]
      : size === 'lg'
        ? t.spacing[12]
        : t.spacing[10];
  const typeSize =
    size === 'sm'
      ? t.typography.sizes.sm
      : size === 'lg'
        ? t.typography.sizes.base
        : t.typography.sizes.sm;

  const textColor =
    variant === 'primary' || variant === 'danger'
      ? t.colors.brandForeground
      : t.colors.text;

  return (
    <Animated.View style={animatedPressStyle}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ??
          (typeof children === 'string' ? children : undefined)
        }
        accessibilityState={{disabled}}
        disabled={disabled}
        onPressIn={() => {
          scale.value = withSpring(0.978, t.motion.springSnappy);
        }}
        onPressOut={() => {
          scale.value = withSpring(1, t.motion.springSnappy);
        }}
        onPress={onPress}
        style={({pressed}) => {
          // Solid darker token for hover/pressed — never opacity (Supr UI D22)
          let bg = t.colors.brand;
          let border = t.colors.brand;
          if (variant === 'primary') {
            bg = pressed ? t.colors.brandHover : t.colors.brand;
            border = bg;
          } else if (variant === 'secondary') {
            bg = pressed ? t.colors.surfaceRaised : t.colors.surface;
            border = t.colors.border;
          } else if (variant === 'outline') {
            bg = pressed ? t.colors.surface : 'transparent';
            border = pressed ? t.colors.borderStrong : t.colors.border;
          } else if (variant === 'ghost') {
            bg = pressed ? t.colors.surface : 'transparent';
            border = 'transparent';
          } else if (variant === 'danger') {
            bg = pressed ? t.colors.dangerHover : t.colors.dangerSolid;
            border = bg;
          }
          return {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: Math.max(44, height),
            paddingVertical: t.spacing[2],
            paddingHorizontal: t.spacing[4],
            gap: t.spacing[2],
            borderRadius: shape === 'pill' ? t.radii.circular : t.radii.rounded,
            borderWidth: t.borderWidth.thin,
            borderColor: border,
            backgroundColor: bg,
            opacity: disabled ? 0.5 : 1,
          };
        }}>
        {icon}
        {typeof children === 'string' ? (
          <Text
            style={{
              ...styles.buttonCopy,
              color: textColor,
              fontSize: typeSize.fontSize,
              lineHeight: typeSize.lineHeight,
              fontWeight: t.typography.weights.semibold,
            }}>
            {children}
          </Text>
        ) : (
          children
        )}
      </Pressable>
    </Animated.View>
  );
};

export const SuprCard: React.FC<{
  raised?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}> = ({raised = false, style, children}) => {
  const t = useSuprTheme();
  const glass = threadGlass[t.mode];
  return (
    <View
      style={[
        {
          backgroundColor: raised ? t.colors.surfaceRaised : glass.fill,
          borderRadius: t.radii.extraRounded,
          borderWidth: 1,
          borderColor: raised ? t.colors.cobaltGlowLine : glass.edge,
          borderTopColor: glass.shine,
          padding: t.spacing[4],
          gap: t.spacing[3],
        },
        style,
      ]}>
      {children}
    </View>
  );
};

export const SuprSwitch: React.FC<{
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
}> = ({
  checked,
  onCheckedChange,
  label,
  accessibilityLabel,
  disabled = false,
  testID,
}) => {
  const t = useSuprTheme();
  const trackWidth = t.spacing[12]; // 48
  const trackHeight = t.spacing[6]; // 24
  const thumbSize = t.spacing[5]; // 20
  const travel = trackWidth - thumbSize - t.spacing[1];
  const pos = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    pos.value = withSpring(checked ? 1 : 0, t.motion.springSnappy);
  }, [checked, pos, t.motion.springSnappy]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{translateX: pos.value * travel}],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{checked, disabled}}
      disabled={disabled}
      onPress={() => onCheckedChange(!checked)}
      style={{
        ...styles.switchLine,
        gap: t.spacing[2],
        ...(disabled ? styles.mutedControl : {}),
      }}>
      <View
        style={{
          width: trackWidth,
          height: trackHeight,
          borderRadius: t.radii.circular,
          backgroundColor: checked ? t.colors.brand : t.colors.track,
          ...styles.trackCenter,
          paddingHorizontal: t.spacing[1] / 2,
        }}>
        <Animated.View
          style={[
            {
              width: thumbSize,
              height: thumbSize,
              borderRadius: t.radii.circular,
              backgroundColor: t.colors.brandForeground,
            },
            thumbStyle,
          ]}
        />
      </View>
      {label ? (
        <Text
          style={{
            color: t.colors.text,
            fontSize: t.typography.sizes.sm.fontSize,
            lineHeight: t.typography.sizes.sm.lineHeight,
            fontWeight: t.typography.weights.medium,
          }}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
};

const TabsCtx = createContext<{
  value: string;
  onValueChange: (val: string) => void;
}>({value: '', onValueChange: () => undefined});

export const SuprTabs: React.FC<{
  value: string;
  onValueChange: (val: string) => void;
  children: React.ReactNode;
}> = ({value, onValueChange, children}) => (
  <TabsCtx.Provider value={{value, onValueChange}}>{children}</TabsCtx.Provider>
);

export const SuprTabsList: React.FC<{children: React.ReactNode}> = ({
  children,
}) => {
  const t = useSuprTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        ...styles.horizontal,
        gap: t.spacing[1],
        backgroundColor: t.colors.surface,
        borderRadius: t.radii.rounded,
        borderWidth: t.borderWidth.thin,
        borderColor: t.colors.border,
        padding: t.spacing[1],
      }}>
      {children}
    </View>
  );
};

export const SuprTabsTrigger: React.FC<{
  value: string;
  label: string;
  badge?: number;
}> = ({value, label, badge}) => {
  const t = useSuprTheme();
  const ctx = useContext(TabsCtx);
  const active = ctx.value === value;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{selected: active}}
      onPress={() => ctx.onValueChange(value)}
      style={{
        ...styles.tab,
        gap: t.spacing[1],
        paddingHorizontal: t.spacing[3],
        paddingVertical: t.spacing[2],
        borderRadius: t.radii.rounded,
        borderWidth: t.borderWidth.thin,
        ...(active
          ? {
              backgroundColor: t.colors.surfaceRaised,
              borderColor: t.colors.brand,
            }
          : {}),
      }}>
      <Text
        style={{
          color: active ? t.colors.text : t.colors.textMuted,
          fontSize: t.typography.sizes.sm.fontSize,
          lineHeight: t.typography.sizes.sm.lineHeight,
          fontWeight: active
            ? t.typography.weights.semibold
            : t.typography.weights.medium,
        }}>
        {label}
      </Text>
      {typeof badge === 'number' && badge > 0 ? (
        <View
          style={{
            backgroundColor: active ? t.colors.brand : t.colors.surfaceRaised,
            borderRadius: t.radii.circular,
            paddingHorizontal: t.spacing[2] - 2,
            ...styles.badge,
          }}>
          <Text
            style={{
              color: active ? t.colors.brandForeground : t.colors.textMuted,
              fontSize: t.typography.sizes.xs.fontSize,
              lineHeight: t.typography.sizes.xs.lineHeight,
              fontWeight: t.typography.weights.semibold,
            }}>
            {badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
};

export const SuprInput: React.FC<{
  inputRef?: React.Ref<TextInput>;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  label?: string;
  accessibilityLabel?: string;
  error?: string | null;
  secureTextEntry?: boolean;
  selectTextOnFocus?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  maxLength?: number;
  multiline?: boolean;
  numberOfLines?: number;
  editable?: boolean;
  onSubmitEditing?: () => void;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  testID?: string;
}> = ({
  inputRef,
  value,
  onChangeText,
  placeholder,
  label,
  accessibilityLabel,
  error,
  secureTextEntry,
  selectTextOnFocus,
  keyboardType,
  autoCapitalize,
  maxLength,
  multiline = false,
  numberOfLines,
  editable = true,
  onSubmitEditing,
  style,
  inputStyle,
  testID,
}) => {
  const t = useSuprTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{gap: t.spacing[1]}, style]}>
      {label ? (
        <Text
          style={{
            color: t.colors.textMuted,
            fontSize: t.typography.sizes.xs.fontSize,
            lineHeight: t.typography.sizes.xs.lineHeight,
            fontWeight: t.typography.weights.medium,
          }}>
          {label}
        </Text>
      ) : null}
      <TextInput
        ref={inputRef}
        testID={testID}
        accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={t.colors.textMuted}
        secureTextEntry={secureTextEntry}
        selectTextOnFocus={selectTextOnFocus}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        maxLength={maxLength}
        multiline={multiline}
        numberOfLines={numberOfLines}
        editable={editable}
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          {
            ...(multiline ? styles.longInput : styles.shortInput),
            paddingTop: multiline ? t.spacing[3] : t.spacing[2],
            paddingHorizontal: t.spacing[3],
            paddingBottom: multiline ? t.spacing[3] : t.spacing[2],
            borderRadius: t.radii.rounded,
            borderWidth: t.borderWidth.thin,
            borderColor: error
              ? t.colors.danger
              : focused
                ? t.colors.brand
                : t.colors.border,
            backgroundColor: t.colors.surfaceRaised,
            color: t.colors.text,
            fontSize: t.typography.sizes.sm.fontSize,
            ...(!editable ? styles.mutedControl : {}),
          },
          inputStyle,
        ]}
      />
      {error ? (
        <Text
          accessibilityRole="alert"
          style={{
            color: t.colors.danger,
            fontSize: t.typography.sizes.xs.fontSize,
            lineHeight: t.typography.sizes.xs.lineHeight,
          }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
};

export const SuprChip: React.FC<{
  selected?: boolean;
  onPress: () => void;
  children: string;
  testID?: string;
}> = ({selected = false, onPress, children, testID}) => {
  const t = useSuprTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{selected}}
      onPress={onPress}
      style={({pressed}) => ({
        height: t.spacing[8],
        paddingHorizontal: t.spacing[3],
        borderRadius: t.radii.circular,
        borderWidth: t.borderWidth.thin,
        borderColor: selected
          ? t.colors.brand
          : pressed
            ? t.colors.borderStrong
            : t.colors.border,
        backgroundColor: selected
          ? t.colors.brand
          : pressed
            ? t.colors.surfaceRaised
            : t.colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
      })}>
      <Text
        style={{
          color: selected ? t.colors.brandForeground : t.colors.textMuted,
          fontSize: t.typography.sizes.xs.fontSize,
          lineHeight: t.typography.sizes.xs.lineHeight,
          fontWeight: selected
            ? t.typography.weights.semibold
            : t.typography.weights.medium,
        }}>
        {children}
      </Text>
    </Pressable>
  );
};

export const SuprThemeToggle: React.FC = () => {
  const t = useSuprTheme();
  const isLight = t.mode === 'light';
  return (
    <Pressable
      testID="supr-theme-toggle"
      accessibilityRole="button"
      accessibilityLabel={
        isLight ? 'Switch to Dark theme' : 'Switch to Light theme'
      }
      onPress={() => uiStore.setColorScheme(isLight ? 'dark' : 'light')}
      style={({pressed}) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing[2],
        height: t.spacing[8],
        paddingHorizontal: t.spacing[3],
        borderRadius: t.radii.circular,
        borderWidth: t.borderWidth.thin,
        borderColor: pressed ? t.colors.brand : t.colors.border,
        backgroundColor: pressed ? t.colors.surfaceRaised : t.colors.surface,
      })}>
      <View
        style={{
          width: t.spacing[2],
          height: t.spacing[2],
          borderRadius: t.radii.circular,
          backgroundColor: t.colors.brand,
        }}
      />
      <Text
        style={{
          color: t.colors.text,
          fontSize: t.typography.sizes.xs.fontSize,
          lineHeight: t.typography.sizes.xs.lineHeight,
          fontWeight: t.typography.weights.semibold,
        }}>
        {isLight ? 'Light' : 'Dark'}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  buttonCopy: {flexShrink: 1, textAlign: 'center'},
  horizontal: {flexDirection: 'row'},
  switchLine: {flexDirection: 'row', alignItems: 'center', minHeight: 44},
  mutedControl: {opacity: 0.55},
  trackCenter: {justifyContent: 'center'},
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
  },
  badge: {paddingVertical: 1},
  longInput: {minHeight: 120, textAlignVertical: 'top'},
  shortInput: {minHeight: 44, textAlignVertical: 'center'},
  svgHost: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
});
