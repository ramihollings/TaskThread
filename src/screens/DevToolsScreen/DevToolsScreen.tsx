import React from 'react';
import {View, Alert} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Text, Button, Icon} from 'react-native-paper';
import {IconButton} from '../../components/ui';
import {L10nContext} from '../../utils';
import {createStackNavigator} from '@react-navigation/stack';
import {useNavigation, ParamListBase} from '@react-navigation/native';
import {DrawerNavigationProp} from '@react-navigation/drawer';

import {useTheme} from '../../hooks';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {stackFadeScaleTransition} from '../../theme/transitions';
import {createStyles} from './styles';
import {chatSessionRepository} from '../../repositories/ChatSessionRepository';
import {TestCompletionScreen, DatabaseInspectorScreen} from './screens';

// Define the stack navigator param list
type DevToolsStackParamList = {
  DevToolsHome: undefined;
  TestCompletion: undefined;
  DatabaseInspector: undefined;
};

const Stack = createStackNavigator<DevToolsStackParamList>();

// Define the navigation type
type DevToolsScreenNavigationProp = DrawerNavigationProp<ParamListBase>;

// Header button components
const BackButton = ({
  canGoBack,
  onPress,
  navigation,
}: {
  canGoBack?: boolean;
  onPress?: () => void;
  navigation: DevToolsScreenNavigationProp;
}) => {
  const theme = useTheme();
  const l10n = React.useContext(L10nContext);
  return (
    <IconButton
      icon={
        <Icon source="arrow-left" size={24} color={theme.colors.onSurface} />
      }
      accessibilityLabel={l10n.accessibility.goBack}
      onPress={() => {
        if (canGoBack && onPress) {
          onPress();
        } else {
          navigation.goBack();
        }
      }}
    />
  );
};

const MenuButton = ({
  navigation,
}: {
  navigation: DevToolsScreenNavigationProp;
}) => {
  const theme = useTheme();
  const l10n = React.useContext(L10nContext);
  return (
    <IconButton
      icon={<Icon source="menu" size={24} color={theme.colors.onSurface} />}
      accessibilityLabel={l10n.accessibility.openNavigationMenu}
      onPress={() => navigation.openDrawer()}
    />
  );
};

// Main DevTools Home Screen
const DevToolsHomeScreen: React.FC = () => {
  const navigation = useNavigation();
  const theme = useTheme();
  const styles = createStyles(theme);

  const resetMigration = async () => {
    try {
      await chatSessionRepository.resetMigration();
      Alert.alert(
        'Success',
        'Migration reset successful. Please restart the app.',
      );
    } catch (error) {
      console.error('Failed to reset migration:', error);
      Alert.alert(
        'Error',
        'Failed to reset migration: ' + (error as Error).message,
      );
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ThreadPage
        title="Developer tools"
        eyebrow="Settings / Diagnostics"
        description="Inspect the workspace and exercise model behavior. These tools are available in development builds.">
        <View style={styles.labIntro}>
          <ThreadAvatar size={72} paused />
          <Text style={styles.labCopy}>
            A workbench for checking the details behind your Thread.
          </Text>
        </View>
        <ThreadSection
          title="Model workbench"
          description="Exercise completion formats, thinking, schemas, and tools with the active model.">
          <Button
            mode="contained-tonal"
            icon="flask-outline"
            onPress={() => navigation.navigate('TestCompletion' as never)}>
            Open Test Completion
          </Button>
        </ThreadSection>
        <ThreadSection
          title="Stored workspace"
          description="Inspect database collections, individual records, and the relationships between them.">
          <Button
            mode="contained-tonal"
            icon="database-outline"
            onPress={() => navigation.navigate('DatabaseInspector' as never)}>
            Open Database Inspector
          </Button>
        </ThreadSection>
        <ThreadSection
          title="Migration maintenance"
          description="Reset the migration state to test migration from legacy JSON storage.">
          <Text style={styles.warningText}>
            This deletes all data in the database. Use only with disposable
            development data.
          </Text>
          <Button
            mode="outlined"
            textColor={theme.colors.error}
            onPress={() =>
              Alert.alert(
                'Reset Database Migration',
                'This will delete all data in the database. Are you sure you want to continue?',
                [
                  {text: 'Cancel', style: 'cancel'},
                  {
                    text: 'Reset',
                    style: 'destructive',
                    onPress: resetMigration,
                  },
                ],
              )
            }>
            Reset Migration
          </Button>
        </ThreadSection>
      </ThreadPage>
    </SafeAreaView>
  );
};

// Stack Navigator for DevTools
export const DevToolsScreen: React.FC = () => {
  const theme = useTheme();
  const drawerNavigation = useNavigation<DevToolsScreenNavigationProp>();

  // Create header left component function
  const createHeaderLeft = (props: any) => (
    <BackButton
      navigation={drawerNavigation}
      canGoBack={props.canGoBack}
      onPress={props.onPress}
    />
  );

  // Create header options
  const screenOptions = {
    ...stackFadeScaleTransition,
    headerStyle: {
      backgroundColor: theme.colors.background,
    },
    headerTintColor: theme.colors.onBackground,
    headerLeft: createHeaderLeft,
  };

  // Create header menu component function
  const createHeaderMenu = () => <MenuButton navigation={drawerNavigation} />;

  // Create home screen options
  const homeScreenOptions = {
    title: '',
    headerLeft: createHeaderMenu,
  };

  return (
    <Stack.Navigator
      initialRouteName="DevToolsHome"
      screenOptions={screenOptions}>
      <Stack.Screen
        name="DevToolsHome"
        component={DevToolsHomeScreen}
        options={homeScreenOptions}
      />
      <Stack.Screen
        name="TestCompletion"
        component={TestCompletionScreen}
        options={{
          title: '',
        }}
      />
      <Stack.Screen
        name="DatabaseInspector"
        component={DatabaseInspectorScreen}
        options={{
          title: '',
        }}
      />
    </Stack.Navigator>
  );
};
