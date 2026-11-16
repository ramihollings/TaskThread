import {useSyncExternalStore} from 'react';
import {isContentNetworkAllowed, subscribeContentPolicy} from './contentPolicy';

export const useContentNetworkAllowed = (): boolean =>
  useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
    () => false,
  );

/** Allow only device-backed image sources when content networking is paused. */
export const isLocalContentUri = (uri: unknown): boolean =>
  typeof uri === 'string' &&
  (/^(?:file|content|data|ph|assets-library):/i.test(uri) ||
    uri.startsWith('/'));
