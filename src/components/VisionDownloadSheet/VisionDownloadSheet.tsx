import React, {useState, useContext, useMemo} from 'react';
import {View} from 'react-native';
import {Text, Button} from 'react-native-paper';
import {Switch} from '../ui';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {Sheet} from '../Sheet';
import {AccessibleActivityIndicator} from '../AccessibleActivityIndicator';
import {ThreadSection} from '../ThreadScaffold';
import {ProjectionModelSelector} from '../ProjectionModelSelector';
import {useTheme} from '../../hooks';
import {L10nContext, hfAsModel, getMmprojFiles, formatBytes} from '../../utils';
import {Model, HuggingFaceModel, ModelFile} from '../../utils/types';

import {modelStore} from '../../store';

import {createStyles} from './styles';

interface VisionDownloadSheetProps {
  isVisible: boolean;
  onClose: () => void;
  hfModel: HuggingFaceModel;
  modelFile: ModelFile;
  convertedModel: Model;
}

export const VisionDownloadSheet: React.FC<VisionDownloadSheetProps> = ({
  isVisible,
  onClose,
  hfModel,
  modelFile,
  convertedModel,
}) => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const styles = createStyles(theme);

  const [visionEnabled, setVisionEnabled] = useState(true);
  // Track selected projection model for UI consistency (ProjectionModelSelector expects this callback)
  const [selectedProjectionModel, setSelectedProjectionModel] = useState<
    string | null
  >(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  // Create projection models from HF repository data for search context
  const repositoryProjectionModels = useMemo(() => {
    const mmprojFiles = getMmprojFiles(hfModel.siblings || []);
    return mmprojFiles.map(file => hfAsModel(hfModel, file));
  }, [hfModel]);

  const handleVisionToggle = (enabled: boolean) => {
    setVisionEnabled(enabled);
    if (!enabled) {
      setSelectedProjectionModel(null);
    }
  };

  const handleProjectionModelSelect = (projectionModelId: string | null) => {
    setSelectedProjectionModel(projectionModelId);
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    setDownloadError('');
    try {
      await modelStore.downloadHFModel(hfModel, modelFile, {
        enableVision: visionEnabled,
        projectionModelId: selectedProjectionModel || undefined,
      });
      onClose();
    } catch (error) {
      setDownloadError(
        error instanceof Error ? error.message : l10n.common.error,
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const renderVisionToggle = () => (
    <View style={styles.toggleContainer}>
      <View style={styles.toggleHeader}>
        <Icon
          name={visionEnabled ? 'eye' : 'eye-off'}
          size={24}
          color={visionEnabled ? theme.colors.text : theme.colors.textSecondary}
        />
        <View style={styles.toggleTextContainer}>
          <Text
            style={[
              styles.toggleTitle,
              !visionEnabled && {color: theme.colors.textSecondary},
            ]}>
            {visionEnabled
              ? l10n.models.multimodal.visionControls.visionMode
              : l10n.models.multimodal.visionControls.textOnlyMode}
          </Text>
          <Text style={styles.modeDescription}>
            {visionEnabled
              ? l10n.models.multimodal.visionControls.visionModeDescription
              : l10n.models.multimodal.visionControls.textOnlyModeDescription}
          </Text>
        </View>
        <Switch
          accessibilityLabel={
            l10n.models.multimodal.visionControls.enableVision
          }
          value={visionEnabled}
          onValueChange={handleVisionToggle}
          disabled={isDownloading}
        />
      </View>
    </View>
  );

  const renderProjectionModelSelector = () => {
    if (!visionEnabled) {
      return (
        <View style={styles.projectionModelsContainer}>
          <View
            style={styles.disabledProjectionSelector}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <ProjectionModelSelector
              model={convertedModel}
              context="search"
              availableProjectionModels={repositoryProjectionModels}
              onProjectionModelSelect={handleProjectionModelSelect}
              showDownloadActions={false}
            />
          </View>
        </View>
      );
    }

    return (
      <ProjectionModelSelector
        model={convertedModel}
        context="search"
        availableProjectionModels={repositoryProjectionModels}
        onProjectionModelSelect={handleProjectionModelSelect}
        showDownloadActions={false}
      />
    );
  };

  return (
    <Sheet
      isVisible={isVisible}
      onClose={onClose}
      title={l10n.models.multimodal.download}
      snapPoints={['75%']}>
      <Sheet.ScrollView contentContainerStyle={styles.container}>
        <View style={styles.modelSummary}>
          <View style={styles.fileIcon}>
            <Icon
              name="file-download-outline"
              size={28}
              color={theme.colors.primary}
            />
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.repositoryName}>{hfModel.id}</Text>
            <Text selectable style={styles.fileName}>
              {modelFile.rfilename}
            </Text>
            <Text style={styles.fileSize}>
              {formatBytes(
                modelFile.size ?? modelFile.lfs?.size ?? convertedModel.size,
              )}
            </Text>
          </View>
        </View>
        <ThreadSection style={styles.sectionCard}>
          {renderVisionToggle()}
        </ThreadSection>
        <ThreadSection
          title={l10n.models.multimodal.projectionModels}
          description={
            visionEnabled
              ? l10n.models.multimodal.visionControls.visionToggleDescription
              : l10n.models.multimodal.visionControls.textOnlyModeDescription
          }
          style={styles.sectionCard}>
          {renderProjectionModelSelector()}
        </ThreadSection>
        {isDownloading ? (
          <View style={styles.downloadState}>
            <AccessibleActivityIndicator
              size="small"
              accessibilityLabel={l10n.accessibility.downloading}
            />
            <Text style={styles.statusText}>
              {l10n.models.multimodal.download}
            </Text>
          </View>
        ) : null}
        {downloadError ? (
          <View accessibilityRole="alert" style={styles.warningContainer}>
            <Icon
              name="alert-circle-outline"
              size={22}
              color={theme.colors.error}
            />
            <Text selectable style={styles.warningText}>
              {downloadError}
            </Text>
          </View>
        ) : null}
      </Sheet.ScrollView>

      <Sheet.Actions style={styles.actionsContainer}>
        <Button mode="text" onPress={onClose} disabled={isDownloading}>
          {l10n.common.cancel}
        </Button>
        <Button
          mode="contained"
          onPress={handleDownload}
          loading={isDownloading}
          disabled={isDownloading}>
          {isDownloading ? (
            <AccessibleActivityIndicator
              size="small"
              color={theme.colors.onPrimary}
              accessibilityLabel={l10n.accessibility.downloading}
            />
          ) : visionEnabled ? (
            l10n.models.multimodal.visionControls.downloadWithVision
          ) : (
            l10n.models.multimodal.visionControls.downloadTextOnly
          )}
        </Button>
      </Sheet.Actions>
    </Sheet>
  );
};
