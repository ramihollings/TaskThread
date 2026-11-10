/**
 * PatternsScreen — the curated prompt-pattern library.
 *
 * NOTE on localization: only English strings ship for now. Other locales
 * fall back to English automatically (src/locales merges every locale over
 * en.json; scripts/validate-l10n.js treats missing keys as warnings).
 *
 * Structure mirrors src/screens/PalsScreen (grid + search + filter chips +
 * detail sheet), but there is no marketplace/auth here — patterns are
 * bundled content, and running one reuses the chat agent pipeline via
 * PatternStore.runPattern → patternRunner.runPatternTurn.
 */
import React, {useContext, useMemo, useState} from 'react';
import {View, FlatList, useWindowDimensions} from 'react-native';
import {Text, Searchbar} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {useTheme} from '../../hooks';
import Animated from 'react-native-reanimated';
import {fadeInEntering} from '../../theme/transitions';
import {L10nContext} from '../../utils';
import {patternStore, type Pattern} from '../../store';
import {createStyles} from './styles';

import {
  PatternCard,
  CategoryChips,
  PatternDetailSheet,
  type PatternFilter,
} from './components';

export const PatternsScreen: React.FC = observer(() => {
  const theme = useTheme();
  const styles = createStyles(theme);
  const l10n = useContext(L10nContext);
  const {width: windowWidth} = useWindowDimensions();

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<PatternFilter>('all');
  const [selectedPattern, setSelectedPattern] = useState<Pattern | null>(null);

  const numColumns = windowWidth > 700 ? 3 : 2;

  const filteredPatterns = useMemo(() => {
    let list = patternStore.search(query);
    if (activeFilter === 'favorites') {
      const favIds = new Set(patternStore.favoriteIds);
      list = list.filter(p => favIds.has(p.id));
    } else if (activeFilter !== 'all') {
      list = list.filter(p => p.category === activeFilter);
    }
    return list;
  }, [query, activeFilter]);

  const renderEmptyState = () => (
    <Animated.View entering={fadeInEntering} style={styles.emptyState}>
      <Text style={styles.emptyStateText}>
        {activeFilter === 'favorites'
          ? l10n.patternsScreen.emptyFavorites
          : l10n.patternsScreen.emptyState}
      </Text>
    </Animated.View>
  );

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder={l10n.patternsScreen.searchPlaceholder}
        onChangeText={setQuery}
        value={query}
        style={styles.searchBar}
        testID="patterns-search"
      />

      <CategoryChips
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        searchLabel={l10n.patternsScreen.filterAll}
        favoritesLabel={l10n.patternsScreen.filterFavorites}
      />

      <FlatList
        data={filteredPatterns}
        keyExtractor={item => item.id}
        numColumns={numColumns}
        key={`patterns-grid-${numColumns}`}
        renderItem={({item}) => (
          <PatternCard
            pattern={item}
            onPress={() => setSelectedPattern(item)}
          />
        )}
        columnWrapperStyle={
          filteredPatterns.length > 1 ? styles.row : undefined
        }
        contentContainerStyle={styles.listContainer}
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
        testID="patterns-flat-list"
      />

      <PatternDetailSheet
        isVisible={selectedPattern !== null}
        pattern={selectedPattern}
        onClose={() => setSelectedPattern(null)}
      />
    </View>
  );
});

export default PatternsScreen;
