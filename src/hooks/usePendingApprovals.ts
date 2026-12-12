import {useEffect, useReducer} from 'react';
import {AppState} from 'react-native';
import {threadHubStore} from '../store/ThreadHubStore';

// Expiry is time-based, so MobX alone cannot refresh an idle review screen.
export function usePendingApprovals() {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const now = Date.now();
  const actions = threadHubStore.activePendingActions.filter(
    item => item.expiresAt > now,
  );
  const expiry = actions.reduce(
    (first, item) => Math.min(first, item.expiresAt),
    Infinity,
  );
  useEffect(() => {
    if (!Number.isFinite(expiry)) return;
    const timer = setTimeout(refresh, Math.max(0, expiry - Date.now()));
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      sub?.remove();
    };
  }, [expiry]);
  return actions;
}
