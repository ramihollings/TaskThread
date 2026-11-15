/**
 * PatternsScreen — the curated prompt-pattern library.
 *
 * NOTE on localization: only English strings ship for now. Other locales
 * fall back to English automatically (src/locales merges every locale over
 * en.json; scripts/validate-l10n.js treats missing keys as warnings).
 *
 * A task-based list keeps the full purpose readable at narrow widths.
 * Running a pattern reuses the chat agent pipeline and existing entitlement gate.
 */
import React, {useContext, useState} from 'react';
import {View, FlatList} from 'react-native';
import {Text, Searchbar} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {useTheme} from '../../hooks';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  ThreadAvatar,
  useThreadAvatarConfig,
} from '../../components/ThreadAvatar';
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
  const {config} = useThreadAvatarConfig();

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<PatternFilter>('all');
  const [selectedPattern, setSelectedPattern] = useState<Pattern | null>(null);

  const filteredPatterns = (() => {
    let list = patternStore.search(query);
    if (activeFilter === 'favorites') {
      const favIds = new Set(patternStore.favoriteIds);
      list = list.filter(p => favIds.has(p.id));
    } else if (activeFilter !== 'all') {
      list = list.filter(p => p.category === activeFilter);
    }
    return list;
  })();

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyStateText}>
        {activeFilter === 'favorites'
          ? l10n.patternsScreen.emptyFavorites
          : l10n.patternsScreen.emptyState}
      </Text>
    </View>
  );

  return (
    <ThreadPage
      title="Patterns"
      eyebrow="Your workspace"
      description="A useful starting point for the work in front of you."
      scroll={false}
      style={styles.container}>
      <FlatList
        data={filteredPatterns}
        keyExtractor={item => item.id}
        renderItem={({item}) => (
          <PatternCard
            pattern={item}
            onPress={() => setSelectedPattern(item)}
          />
        )}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <ThreadSection>
              <View style={styles.introRow}>
                <ThreadAvatar size={68} config={config} paused />
                <View style={styles.introCopy}>
                  <Text variant="titleMedium">
                    Turn an input into a next step
                  </Text>
                  <Text style={styles.cardDescription}>
                    Choose a task, add text or a document, then run it with your
                    selected model.
                  </Text>
                </View>
              </View>
            </ThreadSection>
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
            <Text style={styles.count}>{filteredPatterns.length} patterns</Text>
          </View>
        }
        contentContainerStyle={styles.listContainer}
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        testID="patterns-flat-list"
      />

      <PatternDetailSheet
        isVisible={selectedPattern !== null}
        pattern={selectedPattern}
        onClose={() => setSelectedPattern(null)}
      />
    </ThreadPage>
  );
});

export default PatternsScreen;
