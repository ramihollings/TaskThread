import React from 'react';
import {ScrollView} from 'react-native';
import {Chip} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {useTheme} from '../../../hooks';
import {patternStore} from '../../../store/PatternStore';
import {createStyles} from '../styles';

export type PatternFilter = 'all' | 'favorites' | string;

interface CategoryChipsProps {
  activeFilter: PatternFilter;
  onFilterChange: (filter: PatternFilter) => void;
  searchLabel: string;
  favoritesLabel: string;
}

export const CategoryChips: React.FC<CategoryChipsProps> = observer(
  ({activeFilter, onFilterChange, searchLabel, favoritesLabel}) => {
    const theme = useTheme();
    const styles = createStyles(theme);

    const options: Array<{key: PatternFilter; label: string}> = [
      {key: 'all', label: searchLabel},
      {key: 'favorites', label: favoritesLabel},
      ...patternStore.categories.map(category => ({
        key: category,
        label: category,
      })),
    ];

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsContainer}>
        {options.map(option => (
          <Chip
            key={option.key}
            selected={activeFilter === option.key}
            showSelectedOverlay
            onPress={() => onFilterChange(option.key)}
            style={[
              styles.chip,
              activeFilter === option.key && {
                borderColor: theme.colors.activeBorder,
                backgroundColor: theme.colors.surface,
              },
            ]}
            testID={`pattern-filter-${option.key}`}>
            {option.label}
          </Chip>
        ))}
      </ScrollView>
    );
  },
);
