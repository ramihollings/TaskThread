import React from 'react';
import {TouchableOpacity, View} from 'react-native';
import {DrawerNavigationProp} from '@react-navigation/drawer';
import {useNavigation, NavigationRouteContext} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {ROUTES} from '../../utils/navigationConstants';
import {styles} from './styles';
import {useTheme} from '../../hooks';
import {
  getDestinationForRoute,
  PRIMARY_DESTINATIONS,
} from '../../navigation/destinations';

export const HeaderLeft: React.FC<{compact?: boolean}> = ({
  compact = false,
}) => {
  const theme = useTheme();
  const navigation = useNavigation<DrawerNavigationProp<any>>();
  const route = React.useContext(NavigationRouteContext);
  const parent = getDestinationForRoute(route?.name ?? 'Chat');
  const parentLabel = PRIMARY_DESTINATIONS.find(
    item => item.route === parent,
  )?.label;
  return (
    <View style={styles.row}>
      {!compact && route && parent !== route.name ? (
        <TouchableOpacity
          style={styles.backIcon}
          accessibilityRole="button"
          accessibilityLabel={
            navigation.canGoBack() ? 'Back' : `Back to ${parentLabel}`
          }
          onPress={() =>
            navigation.canGoBack()
              ? navigation.goBack()
              : navigation.navigate(parent)
          }>
          <Icon name="arrow-left" size={23} color={theme.colors.onSurface} />
        </TouchableOpacity>
      ) : null}
      {(!route || route.name === ROUTES.CHAT) && (
        <TouchableOpacity
          style={styles.menuIcon}
          testID="menu-button"
          accessibilityRole="button"
          accessibilityLabel="Open conversation history"
          onPress={() => navigation.openDrawer()}>
          <Icon
            name="history"
            size={23}
            color={theme.colors.onSurfaceVariant}
          />
        </TouchableOpacity>
      )}
    </View>
  );
};
