import {StyleSheet} from 'react-native';
import {Theme} from '../../utils/types';

export const createRoutinesListStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    container: {
      flex: 1,
    },
    proBanner: {
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    proBannerText: {
      opacity: 0.8,
    },
    proButton: {
      marginTop: 8,
      alignSelf: 'flex-start',
    },
    loading: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
    },
    emptySub: {
      opacity: 0.7,
      textAlign: 'center',
      marginTop: 8,
    },
    listContent: {
      paddingVertical: 8,
      paddingBottom: 96,
    },
    card: {
      marginHorizontal: 16,
      marginVertical: 8,
    },
    cardHeaderActions: {
      flexDirection: 'row',
    },
    runningRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    fabCreate: {
      position: 'absolute',
      right: 16,
      bottom: 88,
    },
    fabRecord: {
      position: 'absolute',
      right: 16,
      bottom: 16,
    },
  });

export const createRoutineEditStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scrollContent: {
      padding: 16,
      gap: 12,
    },
    sectionTitle: {
      marginTop: 4,
    },
    stepCard: {
      marginBottom: 4,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    stepTitle: {
      flex: 1,
    },
    stepActions: {
      flexDirection: 'row',
    },
    kindPicker: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    field: {
      marginTop: 8,
    },
    fallbackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 8,
      gap: 8,
    },
    fallbackLabel: {
      flex: 1,
    },
    fallbackInput: {
      width: 80,
    },
    saveButton: {
      marginTop: 8,
    },
  });

export const createRecordRoutineStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scrollContent: {
      padding: 16,
      gap: 12,
    },
    body: {
      opacity: 0.8,
    },
    recordingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    warningsCard: {
      backgroundColor: theme.colors.errorContainer,
    },
    warningsContent: {
      gap: 4,
    },
    buttonRow: {
      flexDirection: 'row',
      gap: 8,
    },
    buttonFlex: {
      flex: 1,
    },
  });

export const createDisclosureStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scrollContent: {
      padding: 20,
      gap: 16,
    },
    body: {
      opacity: 0.85,
    },
    cardContent: {
      gap: 14,
    },
    point: {
      gap: 2,
    },
    pointBody: {
      opacity: 0.85,
    },
    footnote: {
      opacity: 0.7,
    },
    actions: {
      gap: 8,
      marginTop: 4,
    },
  });
