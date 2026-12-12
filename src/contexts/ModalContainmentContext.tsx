import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BackHandler,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

interface OverlayEntry {
  id: number;
  onDismiss?: () => void;
}

interface ModalContainmentContextValue {
  hasOpenOverlay: boolean;
  registerOverlay: (id: number, onDismiss?: () => void) => void;
  unregisterOverlay: (id: number) => void;
}

const ModalContainmentContext =
  createContext<ModalContainmentContextValue | null>(null);

let globalOverlayId = 1;

export interface ModalContainmentProviderProps {
  children: React.ReactNode;
}

export const ModalContainmentProvider: React.FC<
  ModalContainmentProviderProps
> = ({children}) => {
  const stackRef = useRef<OverlayEntry[]>([]);
  const [activeCount, setActiveCount] = useState(0);

  const registerOverlay = useCallback((id: number, onDismiss?: () => void) => {
    const existingIndex = stackRef.current.findIndex(entry => entry.id === id);
    if (existingIndex >= 0) {
      stackRef.current[existingIndex] = {id, onDismiss};
    } else {
      stackRef.current.push({id, onDismiss});
    }
    setActiveCount(stackRef.current.length);
  }, []);

  const unregisterOverlay = useCallback((id: number) => {
    const nextStack = stackRef.current.filter(entry => entry.id !== id);
    if (nextStack.length !== stackRef.current.length) {
      stackRef.current = nextStack;
      setActiveCount(nextStack.length);
    }
  }, []);

  const hasOpenOverlay = activeCount > 0;

  useEffect(() => {
    if (!hasOpenOverlay) {
      return;
    }

    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        const topEntry = stackRef.current[stackRef.current.length - 1];
        if (!topEntry) {
          return false;
        }
        topEntry.onDismiss?.();
        return true;
      },
    );

    return () => {
      subscription.remove();
    };
  }, [hasOpenOverlay]);

  const contextValue = useMemo(
    () => ({
      hasOpenOverlay,
      registerOverlay,
      unregisterOverlay,
    }),
    [hasOpenOverlay, registerOverlay, unregisterOverlay],
  );

  return (
    <ModalContainmentContext.Provider value={contextValue}>
      {children}
    </ModalContainmentContext.Provider>
  );
};

/**
 * Registers an active modal/portal overlay with the shared containment context.
 * While `isVisible` is true, background content inside ModalContainmentBackground
 * is hidden from Android TalkBack (`importantForAccessibility="no-hide-descendants"`)
 * and hardware Back presses dismiss overlays in LIFO order.
 */
export const useModalContainment = (
  isVisible: boolean,
  onDismiss?: () => void,
): void => {
  const context = useContext(ModalContainmentContext);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const overlayIdRef = useRef<number | null>(null);
  if (overlayIdRef.current === null) {
    overlayIdRef.current = globalOverlayId++;
  }

  useEffect(() => {
    if (!context || !isVisible) {
      return;
    }

    const id = overlayIdRef.current!;
    context.registerOverlay(id, () => {
      onDismissRef.current?.();
    });

    return () => {
      context.unregisterOverlay(id);
    };
  }, [context, isVisible]);
};

export interface ModalContainmentBackgroundProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Wraps the main navigation tree so Android TalkBack hides background screens
 * whenever one or more JS-portal overlays are open.
 */
export const ModalContainmentBackground: React.FC<
  ModalContainmentBackgroundProps
> = ({children, style, testID = 'modal-containment-background'}) => {
  const context = useContext(ModalContainmentContext);
  const hasOpenOverlay = context?.hasOpenOverlay ?? false;

  return (
    <View
      testID={testID}
      style={style}
      importantForAccessibility={
        hasOpenOverlay ? 'no-hide-descendants' : 'auto'
      }>
      {children}
    </View>
  );
};

/**
 * Shared containerComponent for @gorhom/bottom-sheet BottomSheetModal so iOS
 * VoiceOver enforces a native modal accessibility boundary around the backdrop
 * and sheet content without collapsing child elements.
 */
export const ModalSheetContainer: React.FC<{children?: React.ReactNode}> = ({
  children,
}) => (
  <View
    style={StyleSheet.absoluteFill}
    pointerEvents="box-none"
    accessibilityViewIsModal={true}>
    {children}
  </View>
);
