import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      padding: 20,
      paddingBottom: 32,
      gap: 16,
      width: '100%',
      maxWidth: 760,
      alignSelf: 'center',
    },
    sectionCard: {padding: 16, borderRadius: 22, gap: 12},
    modelSummary: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 14,
      padding: 18,
      borderRadius: 24,
      backgroundColor: theme.colors.secondaryContainer,
    },
    fileIcon: {
      width: 48,
      height: 48,
      borderRadius: 18,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryCopy: {flex: 1, gap: 6},
    repositoryName: {
      ...theme.typography.captionM,
      color: theme.colors.onSurfaceVariant,
    },
    fileName: {...theme.typography.titleS, color: theme.colors.onSurface},
    fileSize: {
      ...theme.typography.uiS,
      color: theme.colors.primary,
      marginTop: 4,
    },
    toggleContainer: {gap: 12},
    toggleHeader: {flexDirection: 'row', alignItems: 'center', gap: 12},
    toggleTextContainer: {flex: 1, gap: 6},
    toggleTitle: {...theme.typography.titleS, color: theme.colors.onSurface},
    modeDescription: {
      ...theme.typography.bodyS,
      color: theme.colors.onSurfaceVariant,
    },
    projectionModelsContainer: {},
    disabledProjectionSelector: {opacity: 0.45},
    downloadState: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 16,
      borderRadius: 20,
      backgroundColor: theme.colors.surfaceVariant,
    },
    statusText: {
      ...theme.typography.bodyS,
      color: theme.colors.onSurface,
      flex: 1,
    },
    warningContainer: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      padding: 16,
      borderRadius: 20,
      backgroundColor: theme.colors.errorContainer,
    },
    warningText: {
      flex: 1,
      fontSize: 14,
      color: theme.colors.onErrorContainer,
      lineHeight: 21,
    },
    actionsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      paddingHorizontal: 20,
    },
  });
