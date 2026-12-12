import React, {useEffect, useState} from 'react';
import {Alert, StyleSheet, View} from 'react-native';
import {Button, Chip, Text} from 'react-native-paper';
import {observer} from 'mobx-react';
import {sttStore} from '../../../store/STTStore';
import {
  SPEECH_PACKS,
  SPEECH_LANGUAGES,
  speechPack,
} from '../../../services/stt/speechPacks';
import {useTheme} from '../../../hooks/useTheme';

const sizeMB = (bytes: number) => Math.round(bytes / 1_000_000);

export const SpeechPackPicker = observer(
  ({disabled = false}: {disabled?: boolean}) => {
    const theme = useTheme();
    const [expanded, setExpanded] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
      void sttStore.init().catch(e => setError(String(e)));
    }, []);
    const choose = (id: string, language?: string) => {
      setError(null);
      void sttStore
        .selectSpeechPack(id, language)
        .catch(e => setError(String(e)));
    };
    const pack =
      SPEECH_PACKS.find(item => item.id === sttStore.selectedPackId) ??
      speechPack('tiny.en');
    return (
      <View style={styles.content}>
        <Text style={{color: theme.colors.textSecondary}}>
          Speech packs run offline after download. Fast uses the least memory.
          Precision can improve accuracy but needs more memory and time.
        </Text>
        <Text
          style={[theme.typography.titleS, {color: theme.colors.onSurface}]}>
          {pack.name} · {sizeMB(pack.bytes)} MB
        </Text>
        <Button
          icon={expanded ? 'chevron-up' : 'tune'}
          onPress={() => setExpanded(value => !value)}>
          {expanded ? 'Hide speech choices' : 'Change speech pack or language'}
        </Button>
        {expanded
          ? SPEECH_PACKS.map(item => (
              <Button
                key={item.id}
                testID={`speech-pack-${item.id}`}
                mode={item.id === pack.id ? 'contained-tonal' : 'outlined'}
                disabled={disabled || sttStore.isBusy}
                onPress={() => choose(item.id)}
                accessibilityLabel={`${item.name}, ${sizeMB(item.bytes)} megabytes, ${item.id === pack.id ? 'selected' : 'select'}`}>
                {item.name} · {sizeMB(item.bytes)} MB
              </Button>
            ))
          : null}
        <Text style={{color: theme.colors.textSecondary}}>
          {pack.description}
          {pack.multilingual
            ? ` Language: ${SPEECH_LANGUAGES.find(item => item.id === sttStore.speechLanguage)?.name ?? 'Detect language'}.`
            : ''}
        </Text>
        {expanded && pack.multilingual ? (
          <View style={styles.languages}>
            {SPEECH_LANGUAGES.map(language => (
              <Chip
                key={language.id}
                selected={sttStore.speechLanguage === language.id}
                disabled={disabled || sttStore.isBusy}
                onPress={() => choose(pack.id, language.id)}>
                {language.name}
              </Chip>
            ))}
          </View>
        ) : null}
        <Text style={{color: theme.colors.textSecondary}}>
          {sttStore.modelState === 'ready'
            ? 'Selected pack verified and ready offline.'
            : sttStore.modelState === 'downloading'
              ? `Downloading · ${Math.round(sttStore.modelProgress * 100)}%`
              : 'Download the selected pack before going offline.'}
        </Text>
        {sttStore.modelState !== 'ready' ? (
          <Button
            disabled={disabled || sttStore.isBusy}
            onPress={() => {
              void sttStore
                .ensureModelDownload()
                .catch(e => setError(String(e)));
            }}>
            Download selected speech pack
          </Button>
        ) : null}
        {expanded && sttStore.modelState === 'ready' ? (
          <Button
            disabled={disabled || sttStore.isBusy}
            onPress={() =>
              Alert.alert(
                'Remove this speech pack?',
                'This frees its download space. Your recordings and transcripts are kept. Download the pack again before using it offline.',
                [
                  {text: 'Keep pack', style: 'cancel'},
                  {
                    text: 'Remove pack',
                    style: 'destructive',
                    onPress: () => {
                      void sttStore
                        .removeSelectedSpeechPack()
                        .catch(e => setError(String(e)));
                    },
                  },
                ],
              )
            }>
            Remove selected pack
          </Button>
        ) : null}
        {sttStore.state === 'downloading-model' ? (
          <Button onPress={sttStore.cancelModelDownload}>
            Cancel pack download
          </Button>
        ) : null}
        {error || sttStore.error ? (
          <Text accessibilityRole="alert" style={{color: theme.colors.error}}>
            {error ?? sttStore.error?.message}
          </Text>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  content: {gap: 12},
  languages: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
});
