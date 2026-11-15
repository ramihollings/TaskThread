import {StyleSheet} from 'react-native';

export const styles = StyleSheet.create({
  sheetScrollViewContainer: {
    padding: 20,
    gap: 20,
  },
  modelOverview: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 16,
  },
  overviewCopy: {flex: 1, minWidth: 180, gap: 8},
  secondaryButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  multimodalDivider: {
    marginVertical: 16,
  },
  multimodalSectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  reasoningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 12,
  },
  reasoningLabel: {flex: 1, minWidth: 150},
  reasoningHelp: {
    marginBottom: 12,
    opacity: 0.7,
  },
  effortChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
});
