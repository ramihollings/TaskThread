import React, {useState} from 'react';
import {View, Alert} from 'react-native';
import {Button, Text, TextInput} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {useNavigation} from '@react-navigation/native';
import {modelStore} from '../../../store';
import {ThreadSection, MoreOptions} from '../../../components/ThreadScaffold';
import {
  setCatalogFeed,
  taskThreadCatalog,
} from '../../../services/deviceRules/catalog';
import {getOnboardingModelOptions} from '../../../services/deviceRules/recommendations';
import {useTheme} from '../../../hooks';
import {ROUTES} from '../../../utils/navigationConstants';
import {createStyles} from '../styles';

export const CatalogPanel = observer(() => {
  const theme = useTheme();
  const styles = createStyles(theme);
  const navigation = useNavigation<any>();
  const [editing, setEditing] = useState(false);
  const [url, setUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const status = modelStore.catalogStatus;
  const choices = getOnboardingModelOptions(
    modelStore.recommendedModels ?? modelStore.models,
    'smartchat',
  );
  const save = async (source: string) => {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      await setCatalogFeed(source);
      await modelStore.refreshModelCatalog(true);
      setEditing(false);
    } catch (error) {
      Alert.alert(
        'Catalog settings',
        error instanceof Error
          ? error.message
          : 'Could not save catalog settings.',
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <ThreadSection description="Based on your phone’s memory and chip. Start small to leave room for longer chats.">
      {!choices.length && (
        <Text style={styles.supporting}>
          There are no suggestions for this device yet.
        </Text>
      )}
      {choices.map(({model, reason}, index) => (
        <View key={model.id} style={styles.catalogChoice}>
          <Text variant="titleSmall">
            {index === 0 ? 'Start here · ' : ''}
            {model.name}
          </Text>
          <Text style={styles.supporting}>
            {reason} ·{' '}
            {model.isDownloaded
              ? 'Downloaded'
              : (model.size / 1024 ** 3).toFixed(1) + ' GB download'}
          </Text>
          <Button
            mode="text"
            disabled={modelStore.isDownloading(model.id)}
            onPress={() => {
              const work = model.isDownloaded
                ? modelStore.chooseForChat(model)
                : modelStore.checkSpaceAndDownload(model.id);
              work.catch(error => {
                Alert.alert(
                  model.isDownloaded ? 'Load model' : 'Download unavailable',
                  model.isDownloaded && error instanceof Error
                    ? error.message
                    : 'Try again or check storage and your connection.',
                );
              });
            }}>
            {model.isDownloaded
              ? 'Load model'
              : modelStore.isDownloading(model.id)
                ? 'Downloading…'
                : 'Download model'}
          </Button>
        </View>
      ))}
      <MoreOptions title="Catalog settings" icon="tune-variant">
        <Text style={styles.supporting} testID="catalog-status">
          {status?.message || 'Preparing the included model catalog…'}
        </Text>
        {status && (
          <Text style={styles.supporting}>
            Catalog {status.version} ·{' '}
            {status.source === 'bundled'
              ? 'Included'
              : status.source === 'cache'
                ? 'Saved on device'
                : 'Refreshed'}
            {status.checkedAt
              ? ` · Checked ${new Date(status.checkedAt).toLocaleDateString()}`
              : ''}
          </Text>
        )}
        <View style={styles.sourceActions}>
          <Button
            icon="refresh"
            loading={modelStore.catalogRefreshing}
            disabled={modelStore.catalogRefreshing || saving}
            onPress={() => {
              if (status?.feedUrl) {
                void modelStore.refreshModelCatalog(true);
                return;
              }
              Alert.alert(
                'Enable catalog updates?',
                'Check Task Thread’s catalog on GitHub now and when the app starts, using a daily cache. Only model metadata is fetched. Your chats stay private and downloads stay unchanged.',
                [
                  {text: 'Cancel', style: 'cancel'},
                  {text: 'Enable', onPress: () => save(taskThreadCatalog())},
                ],
              );
            }}>
            {status?.feedUrl ? 'Check catalog' : 'Enable catalog updates'}
          </Button>
          {status?.feedUrl ? (
            <Button
              disabled={saving || modelStore.catalogRefreshing}
              onPress={() => save('')}>
              Disable updates
            </Button>
          ) : null}
          <Button
            icon="speedometer"
            onPress={() => navigation.navigate(ROUTES.BENCHMARK)}>
            Measure performance
          </Button>
          <Button
            onPress={() => {
              setUrl(status?.feedUrl || '');
              setEditing(!editing);
            }}
            disabled={saving}>
            Update source
          </Button>
        </View>
        {editing && (
          <View style={styles.catalogChoice}>
            <Text style={styles.supporting}>
              Optional advanced setting. Use a trusted catalog for this platform
              and app runtime. Checking sends no chats or files. Leave blank to
              use the included list. Model updates never replace your downloaded
              files automatically.
            </Text>
            <TextInput
              label="HTTPS catalog URL"
              accessibilityLabel="HTTPS catalog URL"
              testID="catalog-feed-url"
              value={url}
              onChangeText={setUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              mode="outlined"
              disabled={saving}
            />
            <Button
              mode="contained-tonal"
              onPress={() => save(url)}
              loading={saving}
              disabled={saving}>
              Save source
            </Button>
          </View>
        )}
      </MoreOptions>
    </ThreadSection>
  );
});
