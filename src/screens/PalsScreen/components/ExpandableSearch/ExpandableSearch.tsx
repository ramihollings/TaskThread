import React, {useState, useEffect, useCallback, useContext} from 'react';
import {View, Animated, TextInput} from 'react-native';
import {IconButton} from '../../../../components/ui';

import {observer} from 'mobx-react-lite';

import {SearchIcon, XIcon} from '../../../../assets/icons';

import {useTheme} from '../../../../hooks';
import {L10nContext} from '../../../../utils';

import {createStyles} from './styles';

import {palStore} from '../../../../store/PalStore';

import type {Pal} from '../../../../store/PalStore';

interface ExpandableSearchProps {
  isExpanded: boolean;
  onToggle: () => void;
  onSearchResults: (results: Pal[]) => void;
}

export const ExpandableSearch: React.FC<ExpandableSearchProps> = observer(
  ({isExpanded, onToggle, onSearchResults}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const l10n = useContext(L10nContext);

    const [searchQuery, setSearchQuery] = useState('');
    const [animatedHeight] = useState(new Animated.Value(0));

    useEffect(() => {
      Animated.timing(animatedHeight, {
        toValue: isExpanded ? 70 : 0,
        duration: 250,
        useNativeDriver: false,
      }).start();
    }, [isExpanded, animatedHeight]);

    // M1: marketplace removed — search local pals only.
    const performSearch = useCallback(() => {
      if (!searchQuery.trim()) {
        onSearchResults([]);
        return;
      }

      const query = searchQuery.trim().toLowerCase();
      const results = palStore.getAllPals().filter(pal => {
        const haystack = `${pal.name || ''} ${pal.description || ''} ${
          pal.systemPrompt || ''
        }`.toLowerCase();
        return haystack.includes(query);
      });
      onSearchResults(results);
    }, [searchQuery, onSearchResults]);

    useEffect(() => {
      if (searchQuery.trim()) {
        const debounceTimer = setTimeout(performSearch, 300);
        return () => clearTimeout(debounceTimer);
      } else {
        onSearchResults([]);
      }
    }, [searchQuery, performSearch, onSearchResults]);

    const handleClose = () => {
      setSearchQuery('');
      onSearchResults([]);
      onToggle();
    };

    if (!isExpanded) {
      return null;
    }

    return (
      <Animated.View
        style={[styles.container, {height: animatedHeight}]}
        testID="expandable-search">
        <View style={styles.searchContent}>
          <View style={styles.searchInputContainer}>
            <SearchIcon
              stroke={theme.colors.onSurfaceVariant}
              width={20}
              height={20}
              style={styles.searchIcon}
            />
            <TextInput
              placeholder={l10n.palsScreen.searchAllPals}
              accessibilityLabel={l10n.palsScreen.searchAllPals}
              placeholderTextColor={theme.colors.onSurfaceVariant}
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={styles.searchInput}
              autoFocus={isExpanded}
              returnKeyType="search"
              testID="search-input"
            />
            {searchQuery.length > 0 && (
              <IconButton
                onPress={() => setSearchQuery('')}
                size="s"
                style={styles.clearButton}
                testID="clear-search-button"
                accessibilityLabel={l10n.accessibility.clearSearch}
                icon={
                  <XIcon
                    stroke={theme.colors.onSurfaceVariant}
                    width={16}
                    height={16}
                  />
                }
              />
            )}
          </View>

          <View style={styles.searchActions}>
            <IconButton
              onPress={handleClose}
              size="s"
              style={styles.closeButton}
              testID="close-search-button"
              accessibilityLabel={l10n.accessibility.closeSearch}
              icon={
                <XIcon
                  stroke={theme.colors.onSurfaceVariant}
                  width={18}
                  height={18}
                />
              }
            />
          </View>
        </View>
      </Animated.View>
    );
  },
);
