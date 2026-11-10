import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  FlatList,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import {Text} from 'react-native-paper';
import {observer} from 'mobx-react-lite';


import {useTheme} from '../../hooks';
import Animated from 'react-native-reanimated';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {fadeInEntering} from '../../theme/transitions';
import {createStyles} from './styles';
import {chunkIntoRows, computePalGridLayout} from './palGridLayout';


// Components
import {
  BottomActionBar,
  BottomActionType,
  ExpandableSearch,
  FilterChips,
  FilterType,
  PalGridRow,
} from './components';

// Unified pal sheet component
import {PalSheet} from '../../components/PalsSheets';

// Pal template factories
import {
  createNewAssistantPal,
  createNewRoleplayPal,
  createNewVideoPal,
  preparePalForEditing,
} from '../../utils/pal-templates';

// Services and stores
import {palStore, Pal} from '../../store';
import {hasVideoCapability} from '../../utils/pal-capabilities';

// M1: NovaHub marketplace, auth, and purchase flows removed. This screen now
// shows local pals only (create / edit / delete / chat). The marketplace
// source is disabled, not stubbed behind a flag — see REBRAND.md.
export const PalsScreen: React.FC = observer(() => {
  const theme = useTheme();
  const styles = createStyles(theme);
  const {width: windowWidth} = useWindowDimensions();

  // Navigation state
  const [activeAction, setActiveAction] = useState<BottomActionType>('search');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');

  // Search state
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [searchResults, setSearchResults] = useState<Pal[]>([]);

  // Unified pal sheet state
  const [showPalSheet, setShowPalSheet] = useState(false);
  const [currentPal, setCurrentPal] = useState<Partial<Pal> | null>(null);

  // Loading state
  const [refreshing, setRefreshing] = useState(false);

  // Refresh local data (re-read from the store; cheap, no network)
  useEffect(() => {
    loadData();
  }, []);

  const handleCreatePal = (type: 'assistant' | 'roleplay' | 'video') => {
    let newPal: Partial<Pal>;

    switch (type) {
      case 'assistant':
        newPal = createNewAssistantPal();
        break;
      case 'roleplay':
        newPal = createNewRoleplayPal();
        break;
      case 'video':
        newPal = createNewVideoPal();
        break;
      default:
        newPal = createNewAssistantPal();
    }

    setCurrentPal(newPal);
    setShowPalSheet(true);
  };

  const loadData = async () => {
    try {
      // Local pals are already loaded by PalStore.initialize(); this just
      // forces a re-render after refresh.
      palStore.getAllPals();
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData();
    } catch (error) {
      console.error('Error refreshing:', error);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const handleActionPress = (action: BottomActionType) => {
    setActiveAction(action);

    switch (action) {
      case 'search':
        setIsSearchExpanded(!isSearchExpanded);
        break;
    }
  };

  const handlePalPress = (pal: Pal) => {
    // Local pal - open the edit sheet
    handleEditPal(pal);
  };

  const handleEditPal = (pal: Pal) => {
    const preparedPal = preparePalForEditing(pal);
    setCurrentPal(preparedPal);
    setShowPalSheet(true);
  };

  // Get filtered data based on current filter and search
  const getFilteredData = (): Pal[] => {
    if (isSearchExpanded && searchResults.length > 0) {
      return searchResults;
    }

    const localPals = palStore.getLocalPals();

    switch (activeFilter) {
      case 'local':
        return localPals;
      case 'video':
        return localPals.filter(p => hasVideoCapability(p));
      case 'all':
      default:
        return localPals;
    }
  };

  const renderEmptyState = () => (
    <Animated.View entering={fadeInEntering} style={styles.emptyState}>
      <ThreadAvatar size={72} aiState="IDLE" />
      <Text style={styles.emptyStateText}>
        {'No Threads yet.\nCreate your first Thread using the + button!'}
      </Text>
    </Animated.View>
  );

  const {columns, cardWidth} = computePalGridLayout(windowWidth);
  const filteredData = getFilteredData();
  const rows = chunkIntoRows(filteredData, columns);

  return (
    <View style={styles.container}>
      {/* Expandable Search (local pals only) */}
      <ExpandableSearch
        isExpanded={isSearchExpanded}
        onToggle={() => setIsSearchExpanded(!isSearchExpanded)}
        onSearchResults={setSearchResults}
      />

      {/* Filter Chips */}
      <FilterChips activeFilter={activeFilter} onFilterChange={setActiveFilter} />

      {/* Main Content */}
      <Animated.View entering={fadeInEntering} style={styles.listWrap}>
        <FlatList
          data={rows}
          keyExtractor={row => row.key}
          renderItem={({item}) => (
            <PalGridRow
              row={item}
              cardWidth={cardWidth}
              onPalPress={handlePalPress}
            />
          )}
          contentContainerStyle={styles.listContainer}
          ListEmptyComponent={renderEmptyState}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[theme.colors.primary]}
            />
          }
          showsVerticalScrollIndicator={false}
          testID="pals-flat-list"
        />
      </Animated.View>

      {/* Bottom Action Bar */}
      <BottomActionBar
        activeAction={activeAction}
        onActionPress={handleActionPress}
        onCreatePal={handleCreatePal}
      />

      {/* Sheets */}

      {/* Unified Pal Creation/Editing Sheet */}
      {showPalSheet && currentPal && (
        <PalSheet
          isVisible={showPalSheet}
          onClose={() => {
            setShowPalSheet(false);
            setCurrentPal(null);
          }}
          pal={currentPal}
        />
      )}
    </View>
  );
});

export default PalsScreen;
