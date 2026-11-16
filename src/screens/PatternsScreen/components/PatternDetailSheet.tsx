import React, {useContext, useEffect, useRef, useState} from 'react';
import {View} from 'react-native';
import {Text, Button, Chip, HelperText} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {useNavigation} from '@react-navigation/native';
import {
  pick,
  types,
  errorCodes,
  isErrorWithCode,
} from '@react-native-documents/picker';

import {useTheme} from '../../../hooks';
import {ThreadSection} from '../../../components/ThreadScaffold';
import {Sheet} from '../../../components';
import {ProPaywallSheet} from '../../../components';
import {L10nContext} from '../../../utils';
import {t} from '../../../locales';
import {ROUTES} from '../../../utils/navigationConstants';
import {patternStore, type Pattern} from '../../../store';
import {modelStore} from '../../../store';
import {
  extractDocumentText,
  DocumentExtractionError,
  MAX_ATTACHMENT_CHARS,
  type DocumentAttachment,
} from '../../../services/documentIngestion';
import {createStyles} from '../styles';

interface PatternDetailSheetProps {
  isVisible: boolean;
  pattern: Pattern | null;
  onClose: () => void;
}

const TALENT_LABELS: Record<string, string> = {
  web_search: 'Web search',
  read_url: 'Read URL',
};

export const PatternDetailSheet: React.FC<PatternDetailSheetProps> = observer(
  ({isVisible, pattern, onClose}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const l10n = useContext(L10nContext);
    const navigation = useNavigation<any>();
    const [inputText, setInputText] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [attachment, setAttachment] = useState<DocumentAttachment | null>(
      null,
    );
    const [attachError, setAttachError] = useState<string | null>(null);
    const [attachBusy, setAttachBusy] = useState(false);
    const [showPaywall, setShowPaywall] = useState(false);
    const abortRef = useRef<AbortController | null>(null);
    const attachmentAbortRef = useRef<AbortController | null>(null);
    useEffect(() => {
      attachmentAbortRef.current?.abort();
      attachmentAbortRef.current = null;
      setAttachBusy(false);
      setAttachment(null);
      setAttachError(null);
      return () => {
        attachmentAbortRef.current?.abort();
      };
    }, [isVisible, pattern?.id]);

    if (!pattern) {
      return null;
    }

    const tp = l10n.patternsScreen;
    const canRun = patternStore.canRun(pattern);
    const isRunning = patternStore.isRunning;
    const activeModelName = modelStore.activeModel?.name;

    const handleClose = () => {
      if (patternStore.isRunning) {
        return;
      }
      setInputText('');
      attachmentAbortRef.current?.abort();
      setError(null);
      setShowPaywall(false);
      setAttachment(null);
      setAttachError(null);
      onClose();
    };

    const handleStop = () => {
      abortRef.current?.abort();
    };

    const attachErrorFor = (err: unknown): string => {
      if (err instanceof DocumentExtractionError) {
        switch (err.code) {
          case 'pdf-coming-soon':
            return tp.detailSheet.pdfComingSoon;
          case 'unsupported-type':
            return tp.detailSheet.unsupportedType;
          case 'file-too-large':
            return t(tp.detailSheet.fileTooLarge, {maxMb: 10});
          case 'extraction-failed':
            return t(tp.detailSheet.extractionFailed, {message: err.message});
        }
      }
      return t(tp.detailSheet.extractionFailed, {
        message: err instanceof Error ? err.message : String(err),
      });
    };

    const handleAttach = async () => {
      if (attachBusy || patternStore.isRunning) {
        return;
      }
      setAttachError(null);
      setAttachBusy(true);
      const operation = new AbortController();
      attachmentAbortRef.current = operation;
      try {
        // All supported attachments use bounded local extraction before a run.
        const results = await pick({
          type: [types.plainText, types.docx, types.pdf],
          allowMultiSelection: false,
        });
        const file = Array.isArray(results) ? results[0] : results;
        if (!file || operation.signal.aborted) {
          return;
        }
        const doc = await extractDocumentText(
          file.uri,
          file.name ?? 'document',
          file.type ?? undefined,
          file.size ?? undefined,
          operation.signal,
        );
        if (
          !operation.signal.aborted &&
          attachmentAbortRef.current === operation
        ) {
          setAttachment(doc);
        }
      } catch (err) {
        if (
          operation.signal.aborted ||
          attachmentAbortRef.current !== operation
        ) {
          return;
        }
        if (
          isErrorWithCode(err) &&
          err.code === errorCodes.OPERATION_CANCELED
        ) {
          return;
        }
        setAttachError(attachErrorFor(err));
      } finally {
        if (attachmentAbortRef.current === operation) {
          setAttachBusy(false);
          attachmentAbortRef.current = null;
        }
      }
    };

    const handleRemoveAttachment = () => {
      setAttachment(null);
      setAttachError(null);
    };

    const handleRun = async () => {
      if (!canRun || isRunning || (!inputText.trim() && !attachment)) {
        return;
      }
      setError(null);
      abortRef.current = new AbortController();
      const outcome = await patternStore.runPattern(pattern.id, inputText, {
        signal: abortRef.current.signal,
        ...(attachment ? {attachment} : {}),
      });
      abortRef.current = null;
      switch (outcome.status) {
        case 'ok':
          handleClose();
          navigation.navigate(ROUTES.CHAT);
          break;
        case 'no-model':
          setError(tp.detailSheet.noModelLoaded);
          break;
        case 'requires-pro':
          setError(tp.detailSheet.requiresProHint);
          break;
        case 'error':
          setError(t(tp.detailSheet.runFailed, {message: outcome.message}));
          break;
      }
    };

    return (
      <>
        <Sheet
          isVisible={isVisible}
          onClose={handleClose}
          title={pattern.name}
          displayFullHeight>
          <Sheet.ScrollView contentContainerStyle={styles.sheetContent}>
            <ThreadSection title="The task">
              <Text variant="bodyMedium" style={styles.sheetDescription}>
                {pattern.description}
              </Text>

              <View style={styles.metaRow}>
                <Chip compact style={styles.categoryChip}>
                  {pattern.category}
                </Chip>
                <Chip
                  compact
                  style={pattern.isFree ? styles.freeChip : styles.proChip}>
                  {pattern.isFree ? tp.freeBadge : tp.proBadge}
                </Chip>
                {pattern.suggestedTalents.map(talent => (
                  <Chip key={talent} compact style={styles.talentChip}>
                    {TALENT_LABELS[talent] ?? talent}
                  </Chip>
                ))}
              </View>
            </ThreadSection>
            <ThreadSection title="Run with your model">
              <View style={styles.engineRow}>
                <View style={styles.engineInfo}>
                  <Text variant="labelSmall" style={styles.engineLabel}>
                    {tp.detailSheet.engineLabel}
                  </Text>
                  <Text variant="bodyMedium" numberOfLines={1}>
                    {activeModelName ?? tp.detailSheet.noModelSelected}
                  </Text>
                </View>
                <Button
                  mode="text"
                  compact
                  onPress={() => {
                    handleClose();
                    navigation.navigate(ROUTES.MODELS);
                  }}>
                  {tp.detailSheet.changeModel}
                </Button>
              </View>
              <HelperText type="info" visible>
                {tp.detailSheet.resultHint}
              </HelperText>
            </ThreadSection>
            <ThreadSection title="Your source material">
              <View style={styles.inputLabelRow}>
                <Text variant="labelLarge" style={styles.inputLabel}>
                  {tp.detailSheet.inputLabel}
                </Text>
                <Button
                  mode="text"
                  compact
                  icon="paperclip"
                  onPress={handleAttach}
                  disabled={attachBusy || isRunning}
                  loading={attachBusy}
                  testID="pattern-attach-button">
                  {tp.detailSheet.attachButton}
                </Button>
              </View>
              {attachment ? (
                <View style={styles.attachmentRow}>
                  <Chip
                    icon="file-document-outline"
                    onClose={handleRemoveAttachment}
                    testID="pattern-attachment-chip">
                    {attachment.filename}
                  </Chip>
                </View>
              ) : null}
              {attachment?.truncated ? (
                <HelperText type="info" visible>
                  {t(tp.detailSheet.attachedTruncatedNote, {
                    count: MAX_ATTACHMENT_CHARS,
                  })}
                </HelperText>
              ) : null}
              {attachError ? (
                <HelperText type="error" visible>
                  {attachError}
                </HelperText>
              ) : null}
              <Sheet.TextInput
                multiline
                numberOfLines={6}
                value={inputText}
                onChangeText={setInputText}
                placeholder={tp.detailSheet.inputPlaceholder}
                placeholderTextColor={theme.colors.onSurfaceVariant}
                style={styles.sheetInput}
                textAlignVertical="top"
                testID="pattern-input"
              />
              <HelperText type="info" visible>
                {tp.detailSheet.attachHint}
              </HelperText>
            </ThreadSection>
            {error ? (
              <HelperText type="error" visible>
                {error}
              </HelperText>
            ) : null}
            {!canRun ? (
              <HelperText type="info" visible>
                {tp.detailSheet.requiresProHint}
              </HelperText>
            ) : null}
          </Sheet.ScrollView>

          <Sheet.Actions>
            {isRunning ? (
              <Button
                mode="outlined"
                onPress={handleStop}
                style={styles.actionButton}>
                {tp.detailSheet.stopButton}
              </Button>
            ) : !canRun ? (
              <Button
                mode="contained"
                onPress={() => setShowPaywall(true)}
                style={styles.actionButton}
                testID="pattern-go-pro-button">
                {tp.detailSheet.goProButton}
              </Button>
            ) : (
              <Button
                mode="contained"
                onPress={handleRun}
                disabled={!inputText.trim() && !attachment}
                style={styles.actionButton}
                testID="pattern-run-button">
                {tp.detailSheet.runButton}
              </Button>
            )}
          </Sheet.Actions>
        </Sheet>
        <ProPaywallSheet
          isVisible={showPaywall}
          onClose={() => setShowPaywall(false)}
        />
      </>
    );
  },
);
