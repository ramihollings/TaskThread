import {assertContentNetworkAllowed} from '../../services/privacy/contentPolicy';
import React, {useContext, useState} from 'react';
import {Linking, TouchableOpacity, View} from 'react-native';

import {Text} from 'react-native-paper';
import {AccessibleSnackbar} from '../AccessibleSnackbar';

import {Sheet} from '../Sheet';
import {useTheme} from '../../hooks';

import {sheetStyles} from './styles';

import {L10nContext} from '../../utils';
import {t} from '../../locales';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {WebSearchResultItem} from '../../services/talents/types';

interface WebSearchResultsSheetProps {
  isVisible: boolean;
  query: string;
  results: WebSearchResultItem[];
  onDismiss: () => void;
}

// Only follow plain http(s) links from a result row. Untrusted page content
// could otherwise smuggle a `file:`/`javascript:`/`data:` URL into a hit.
const isOpenableUrl = (url: string): boolean => /^https?:\/\//i.test(url);

export const WebSearchResultsSheet: React.FC<WebSearchResultsSheetProps> = ({
  isVisible,
  query,
  results,
  onDismiss,
}) => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const [showOpenError, setShowOpenError] = useState(false);

  const styles = sheetStyles({theme});

  const openUrl = async (url: string) => {
    if (!isOpenableUrl(url)) {
      return;
    }
    try {
      assertContentNetworkAllowed('Opening a web source');
      await Linking.openURL(url);
    } catch {
      setShowOpenError(true);
    }
  };

  return (
    <Sheet
      isVisible={isVisible}
      onClose={onDismiss}
      title={l10n.chat.webSearch.searchResultsTitle}
      snapPoints={['60%']}>
      <Sheet.ScrollView
        contentContainerStyle={styles.container}
        testID="web-search-results-sheet">
        <Text style={styles.eyebrow}>FOLLOW THE SOURCES</Text>
        <Text style={styles.subtitle}>
          {t(l10n.chat.webSearch.searched, {query})}
        </Text>

        {results.length === 0 ? (
          <Text style={styles.empty} testID="web-search-results-sheet-empty">
            {l10n.chat.webSearch.noResults}
          </Text>
        ) : (
          results.map((item, i) => {
            const rowContent = (
              <>
                <View style={styles.resultHeading}>
                  <Text style={styles.resultNumber}>
                    {String(i + 1).padStart(2, '0')}
                  </Text>
                  <Text style={styles.sourceKind}>
                    {isOpenableUrl(item.url) ? 'Web source' : 'Source'}
                  </Text>
                  {isOpenableUrl(item.url) ? (
                    <Icon
                      name="arrow-top-right"
                      size={18}
                      color={theme.colors.onSurfaceVariant}
                    />
                  ) : null}
                </View>
                <Text style={styles.title}>{item.title || item.url}</Text>
                <Text style={styles.url}>{item.url}</Text>
                {item.snippet ? (
                  <Text style={styles.snippet}>{item.snippet}</Text>
                ) : null}
              </>
            );
            // A non-openable URL must not present as a tappable button.
            return isOpenableUrl(item.url) ? (
              <TouchableOpacity
                key={`${item.url}-${i}`}
                style={styles.result}
                hitSlop={{top: 8, bottom: 8}}
                onPress={() => openUrl(item.url)}
                accessibilityRole="button"
                accessibilityLabel={item.title || item.url}
                accessibilityHint="Open this source in your browser"
                testID="web-search-result-row">
                {rowContent}
              </TouchableOpacity>
            ) : (
              <View
                key={`${item.url}-${i}`}
                style={styles.result}
                testID="web-search-result-row">
                {rowContent}
              </View>
            );
          })
        )}
        <View style={styles.bottomSpacer} />
      </Sheet.ScrollView>
      {/* Inside the sheet's modal layer — the gorhom portal paints above
            siblings and paper Portals, which would hide this feedback. */}
      <AccessibleSnackbar
        visible={showOpenError}
        onDismiss={() => setShowOpenError(false)}
        duration={3000}
        severity="error"
        action={{
          label: l10n.common.dismiss,
          onPress: () => setShowOpenError(false),
        }}>
        {l10n.chat.webSearch.openLinkError}
      </AccessibleSnackbar>
    </Sheet>
  );
};
