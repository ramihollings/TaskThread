import React from 'react';
import {View, TouchableOpacity} from 'react-native';
import {Text, Card, IconButton, Chip} from 'react-native-paper';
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
        style={styles.cardWrapper}
        onPress={onPress}
        activeOpacity={0.7}
        testID={`pattern-card-${pattern.id}`}>
        <Card style={styles.card}>
          <Card.Content style={styles.cardContent}>
            <View style={styles.cardHeader}>
              <Text
                variant="titleSmall"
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
              variant="bodySmall"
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
            </View>
          </Card.Content>
        </Card>
      </TouchableOpacity>
    );
  },
);
