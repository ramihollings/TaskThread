import {StyleSheet} from 'react-native';

export const styles = StyleSheet.create({
  background: {
    borderWidth: 1,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  container: {
    position: 'relative',
  },
  closeBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    marginHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
  },
  identity: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12},
  title: {flex: 1, flexShrink: 1},
});
