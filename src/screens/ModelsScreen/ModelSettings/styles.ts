import {Dimensions, StyleSheet} from 'react-native';

import {Theme} from '../../../utils/types';

const screenHeight = Dimensions.get('window').height;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      gap: 20,
    },
    chatTemplateRow: {
      gap: 12,
      alignItems: 'flex-start',
      paddingHorizontal: 2,
    },
    chatTemplateLabel: {
      flex: 1,
    },
    templatePreview: {
      ...theme.fonts.bodySmall,
      color: theme.colors.textSecondary,
      lineHeight: 20,
    },
    chatTemplateContainer: {
      flex: 2,
      height: 20,
      overflow: 'hidden',
    },
    chatTemplateMaskContainer: {
      flex: 1,
      flexDirection: 'row',
    },
    chatTemplatePreviewGradient: {
      flex: 1,
    },
    textArea: {
      fontSize: 14,
      lineHeight: 22,
      borderRadius: 8,
      maxHeight: screenHeight * 0.4,
    },
    completionSettingsContainer: {
      marginTop: 12,
      paddingHorizontal: 2,
    },
    switchLabel: {flex: 1, minWidth: 150},
    switchContainer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 12,
      marginVertical: 4,
    },
    settingsSection: {
      paddingVertical: 8,
    },
    modelNameLabel: {
      ...theme.fonts.titleMediumLight,
      paddingVertical: 8,
    },
    divider: {
      marginVertical: 4,
    },
    templateNote: {
      color: theme.colors.textSecondary,
      marginVertical: 8,
    },
    stopLabel: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    settingItem: {
      marginBottom: 24,
      paddingHorizontal: 4,
    },
    settingLabel: {
      marginBottom: 2,
    },
    settingValue: {
      textAlign: 'right',
    },
    stopWordsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 8,
    },
    stopChip: {
      marginRight: 4,
      marginVertical: 4,
    },
    stopChipText: {
      fontSize: 12,
    },
    sheetContainer: {
      padding: 20,
      gap: 20,
    },
    actionsContainer: {
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
