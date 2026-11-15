import React, {useCallback, useState} from 'react';
import {FlatList, RefreshControl, View} from 'react-native';
import {Text, Searchbar} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {useTheme} from '../../hooks';
import {
  ThreadAvatar,
  useThreadAvatarConfig,
} from '../../components/ThreadAvatar';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {PalHeaderRight} from '../../components/PalHeaderRight';
import {PalSheet} from '../../components/PalsSheets';
import {createStyles} from './styles';
import {FilterChips, FilterType} from './components';
import {AddPalMenu} from './components/AddPalMenu';
import {SquarePalCard} from './components/SquarePalCard';
import {
  createNewAssistantPal,
  createNewRoleplayPal,
  createNewVideoPal,
  preparePalForEditing,
} from '../../utils/pal-templates';
import {palStore, Pal} from '../../store';
import {hasVideoCapability} from '../../utils/pal-capabilities';

export const PalsScreen: React.FC = observer(() => {
  const theme = useTheme();
  const styles = createStyles(theme);
  const {config} = useThreadAvatarConfig();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [currentPal, setCurrentPal] = useState<Partial<Pal> | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const handleCreatePal = (type: 'assistant' | 'roleplay' | 'video') => {
    const factory =
      type === 'video'
        ? createNewVideoPal
        : type === 'roleplay'
          ? createNewRoleplayPal
          : createNewAssistantPal;
    setCurrentPal(factory());
  };
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      palStore.getAllPals();
    } finally {
      setRefreshing(false);
    }
  }, []);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredData = palStore.getLocalPals().filter(pal => {
    if (activeFilter === 'video' && !hasVideoCapability(pal)) {
      return false;
    }
    return (
      !normalizedQuery ||
      `${pal.name || ''} ${pal.description || ''} ${pal.systemPrompt || ''}`
        .toLowerCase()
        .includes(normalizedQuery)
    );
  });

  return (
    <ThreadPage
      title="Assistant modes"
      eyebrow="Your library"
      description="Give your Thread a different focus for each kind of work."
      action={<PalHeaderRight />}
      scroll={false}
      style={styles.container}>
      <FlatList
        data={filteredData}
        keyExtractor={pal => pal.id}
        renderItem={({item}) => (
          <SquarePalCard
            pal={item}
            onPress={() => setCurrentPal(preparePalForEditing(item))}
          />
        )}
        contentContainerStyle={styles.listContainer}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <ThreadSection>
              <View style={styles.identityRow}>
                <ThreadAvatar size={88} aiState="IDLE" config={config} paused />
                <View style={styles.identityCopy}>
                  <Text variant="titleLarge">
                    One Thread, many ways to work
                  </Text>
                  <Text style={styles.supporting}>
                    Your personal avatar stays with you. Each mode keeps its own
                    instructions, tools and preferred model.
                  </Text>
                </View>
              </View>
              <AddPalMenu
                iconColor={theme.colors.primary}
                iconSize={20}
                onCreatePal={handleCreatePal}
              />
            </ThreadSection>
            <Searchbar
              placeholder="Search assistant modes"
              value={query}
              onChangeText={setQuery}
              style={styles.search}
              testID="search-input"
            />
            <FilterChips
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
            />
            <Text style={styles.resultCount}>
              {filteredData.length}{' '}
              {filteredData.length === 1 ? 'mode' : 'modes'}
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text variant="titleMedium">
              {normalizedQuery
                ? 'No matching modes'
                : 'Create your first Thread mode'}
            </Text>
            <Text style={styles.emptyStateText}>
              {normalizedQuery
                ? 'Try another search or change the filter.'
                : 'Choose an assistant, roleplay or video mode above to get started.'}
            </Text>
          </View>
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
          />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        testID="pals-flat-list"
      />
      {currentPal && (
        <PalSheet
          isVisible
          onClose={() => setCurrentPal(null)}
          pal={currentPal}
        />
      )}
    </ThreadPage>
  );
});

export default PalsScreen;
