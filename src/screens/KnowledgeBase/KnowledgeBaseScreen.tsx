import * as React from 'react';
import {Pressable, TextInput, TouchableOpacity, View} from 'react-native';
import {Button, Icon, Text} from 'react-native-paper';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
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
  const [category, setCategory] = React.useState<string | null>(null);
  const [openId, setOpenId] = React.useState<string | null>(
    requestedId && getKnowledgeArticle(requestedId) ? requestedId : null,
  );

  const results = React.useMemo(
    () =>
      searchKnowledgeBase(query).filter(
        article => !category || article.category === category,
      ),
    [query, category],
  );

  const toggle = (article: KnowledgeArticle) => {
    setOpenId(current => (current === article.id ? null : article.id));
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ThreadPage
        title="How Task Thread works"
        eyebrow="Help & knowledge base"
        description="Plain answers, saved inside the app. Explore your workspace, find a model, or get unstuck — no internet needed.">
        <View style={styles.helpIntro}>
          <ThreadAvatar size={72} paused />
          <View style={styles.helpIntroCopy}>
            <Text accessibilityRole="header" variant="titleMedium">
              Find your next step
            </Text>
            <Text style={styles.intro}>
              Search a question or browse a topic below.
            </Text>
          </View>
        </View>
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

        <View style={styles.categoryRow}>
          <Button
            compact
            mode={category === null ? 'contained-tonal' : 'text'}
            onPress={() => setCategory(null)}>
            All topics
          </Button>
          {[
            ...new Set(
              searchKnowledgeBase('').map(article => article.category),
            ),
          ].map(value => (
            <Button
              key={value}
              compact
              mode={category === value ? 'contained-tonal' : 'text'}
              onPress={() => setCategory(value)}>
              {value}
            </Button>
          ))}
        </View>
        <Text style={styles.category}>{results.length} articles</Text>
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
              <ThreadSection key={article.id}>
                <Text style={styles.category}>{article.category}</Text>
                <Pressable accessible={false} onPress={() => toggle(article)}>
                  <Text accessibilityRole="header" style={styles.articleTitle}>
                    {article.title}
                  </Text>
                </Pressable>
                <TouchableOpacity
                  testID={`kb-article-${article.id}`}
                  onPress={() => toggle(article)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    open
                      ? `Close article ${article.title}`
                      : `Read article ${article.title}`
                  }
                  accessibilityState={{expanded: open}}>
                  <View style={styles.articleAction}>
                    <Text style={styles.chevron}>
                      {open ? 'Close article' : 'Read article'}
                    </Text>
                    <Icon
                      source={open ? 'minus' : 'arrow-right'}
                      size={18}
                      color={theme.colors.champagne}
                    />
                  </View>
                </TouchableOpacity>
                {open && <Text style={styles.body}>{article.body}</Text>}
              </ThreadSection>
            );
          })
        )}
      </ThreadPage>
    </SafeAreaView>
  );
};
