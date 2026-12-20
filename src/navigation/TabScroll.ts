import {createContext, createRef} from 'react';
import type {ScrollView} from 'react-native';
import {PRIMARY_DESTINATIONS} from './destinations';

// A tab reselect returns to its controls without remounting a draft or a reader.
export const createTabRefs = () =>
  new Map<string, ReturnType<typeof createRef<ScrollView>>>(
    PRIMARY_DESTINATIONS.map(({route}) => [route, createRef<ScrollView>()]),
  );
export const TabScroll = createContext<ReturnType<typeof createTabRefs> | null>(
  null,
);
