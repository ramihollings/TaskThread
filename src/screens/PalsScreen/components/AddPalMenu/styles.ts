import {StyleSheet} from 'react-native';
import {Theme} from '../../../../utils/types';
export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    addButton: {alignSelf: 'flex-start', borderRadius: 16},
  });
