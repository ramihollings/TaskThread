import * as React from 'react';
import {ScrollView, TextInput, TouchableOpacity, View} from 'react-native';
import {Text} from 'react-native-paper';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import {createStyles} from './styles';
import {
  getKnowledgeArticle,
  searchKnowledgeBase,
  type KnowledgeArticle,
} from '../../content/knowledgeBase';

interface KnowledgeBaseScreenProps {
  /** Route params from React Navigation — the tutorial links here with
   *  navigate(ROUTES.KNOWLEDGE_BASE, {articleId}). Also settable as a
   *  plain prop in tests. */
  route?: {params?: {articleId?: string}};
  /** Direct prop override (tests). Route params win when both are set. */
  initialArticleId?: string;
}

export const KnowledgeBaseScreen: React.FC<KnowledgeBaseScreenProps> = ({
  route,
  initialArticleId,
}) => {
  const theme = useTheme();
  const styles = createStyles(theme);
  const requestedId = route?.params?.articleId ?? initialArticleId;
  const [query, setQuery] = React.useState('');
  const [openId, setOpenId] = React.useState<string | null>(
    requestedId && getKnowledgeArticle(requestedId) ? requestedId : null,
  );

  const results = React.useMemo(
    () => searchKnowledgeBase(query),
    [query],
  );

  const toggle = (article: KnowledgeArticle) => {
    setOpenId(current => (current === article.id ? null : article.id));
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>Help & knowledge base</Text>
        <Text style={styles.title}>How Task Thread works</Text>
        <Text style={styles.intro}>
          Plain answers about Threads, models, privacy, Pro, and fixing
          problems. Everything here lives in the app — no internet needed.
        </Text>

        <View style={styles.searchBox}>
          <TextInput
            testID="kb-search"
            style={styles.searchInput}
            placeholder="Search help articles"
            placeholderTextColor={theme.colors.placeholder}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel="Search help articles"
          />
        </View>

        {results.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nothing matches that</Text>
            <Text style={styles.emptyBody}>
              Try a different word — for example "model", "Pro", or "crash".
            </Text>
          </View>
        ) : (
          results.map(article => {
            const open = openId === article.id;
            return (
              <View key={article.id} style={styles.card}>
                <TouchableOpacity
                  testID={`kb-article-${article.id}`}
                  onPress={() => toggle(article)}
                  accessibilityRole="button"
                  accessibilityState={{expanded: open}}>
                  <Text style={styles.category}>{article.category}</Text>
                  <Text style={styles.articleTitle}>{article.title}</Text>
                  <Text style={styles.chevron}>{open ? '▲' : '▼'}</Text>
                </TouchableOpacity>
                {open && (
                  <Text style={styles.body}>{article.body}</Text>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
};
