import React from 'react';
import {View, TouchableOpacity} from 'react-native';
import {Text, IconButton, Chip} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {useTheme} from '../../../hooks';
import {StarIcon} from '../../../assets/icons';
import {patternStore, type Pattern} from '../../../store/PatternStore';
import {createStyles} from '../styles';

interface PatternCardProps {
  pattern: Pattern;
  onPress: () => void;
}

export const PatternCard: React.FC<PatternCardProps> = observer(
  ({pattern, onPress}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const isFavorite = patternStore.isFavorite(pattern.id);

    return (
      <TouchableOpacity
        accessibilityRole="button"
        style={styles.cardWrapper}
        onPress={onPress}
        activeOpacity={0.7}
        testID={`pattern-card-${pattern.id}`}>
        <View style={styles.cardContent}>
          <Text style={styles.taskLabel}>
            TASK / {pattern.category.toUpperCase()}
          </Text>
          <View style={styles.cardHeader}>
            <Text
              variant="titleMedium"
              style={styles.cardTitle}
              numberOfLines={2}>
              {pattern.name}
            </Text>
            <IconButton
              icon={() => (
                <StarIcon
                  width={20}
                  height={20}
                  stroke={
                    isFavorite
                      ? theme.colors.primary
                      : theme.colors.onSurfaceVariant
                  }
                  fill={isFavorite ? theme.colors.primary : 'none'}
                />
              )}
              size={20}
              onPress={() => patternStore.toggleFavorite(pattern.id)}
              style={styles.favoriteButton}
              accessibilityLabel={
                isFavorite ? 'Remove from favorites' : 'Add to favorites'
              }
            />
          </View>
          <Text
            variant="bodyMedium"
            style={styles.cardDescription}
            numberOfLines={3}>
            {pattern.description}
          </Text>
          <View style={styles.cardFooter}>
            <Chip
              compact
              style={styles.categoryChip}
              textStyle={styles.chipText}>
              {pattern.category}
            </Chip>
            <Chip
              compact
              style={pattern.isFree ? styles.freeChip : styles.proChip}
              textStyle={styles.chipText}>
              {pattern.isFree ? 'Free' : 'Pro'}
            </Chip>
            <Text style={styles.openLabel}>Open pattern →</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  },
);
