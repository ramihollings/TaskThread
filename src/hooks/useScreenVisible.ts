import {useNavigation} from '@react-navigation/native';
import {useEffect, useState} from 'react';
import {AppState} from 'react-native';

// Drawer screens can remain mounted after navigation. Avoid running local
// inference or counting a suggestion as shown while the screen is hidden.
export function useScreenVisible() {
  const navigation = useNavigation();
  const [focused, setFocused] = useState(
    () => navigation.isFocused?.() ?? true,
  );
  const [foreground, setForeground] = useState(
    () => !AppState.currentState || AppState.currentState === 'active',
  );
  useEffect(() => {
    const leave = navigation.addListener?.('blur', () => setFocused(false));
    const enter = navigation.addListener?.('focus', () => setFocused(true));
    const sub = AppState.addEventListener('change', state =>
      setForeground(state === 'active'),
    );
    return () => {
      leave?.();
      enter?.();
      sub?.remove();
    };
  }, [navigation]);
  return focused && foreground;
}
