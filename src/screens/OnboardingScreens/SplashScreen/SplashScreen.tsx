import React from 'react';
import {View} from 'react-native';
import Animated from 'react-native-reanimated';
import {useNavigation} from '@react-navigation/native';

import {ThreadAvatar} from '../../../components/ThreadAvatar';
import {useTheme} from '../../../hooks';
import {ROUTES} from '../../../utils/navigationConstants';
import {fadeInEntering} from '../../../theme/transitions';
import {createStyles} from './styles';

const SPLASH_MIN_DWELL_MS = 600;

/**
 * Brand splash — post-hydration, pre-Onboarding-1. Renders the
 * 112×112 procedural ThreadAvatar knot then transitions after
 * `SPLASH_MIN_DWELL_MS`.
 */
export const SplashScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const theme = useTheme();
  const styles = createStyles(theme);

  React.useEffect(() => {
    const t = setTimeout(() => {
      navigation.replace(ROUTES.ONBOARDING.STEP_1);
    }, SPLASH_MIN_DWELL_MS);
    return () => clearTimeout(t);
  }, [navigation]);

  return (
    <View testID="onboarding-splash" style={styles.root}>
      <Animated.View entering={fadeInEntering} style={styles.root}>
        <ThreadAvatar size={112} testID="splash-thread-avatar" />
        <View style={styles.filament} />
      </Animated.View>
    </View>
  );
};
