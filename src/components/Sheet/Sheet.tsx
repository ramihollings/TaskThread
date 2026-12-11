import {
  BottomSheetModal,
  BottomSheetModalProps,
  BottomSheetTextInput,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import React, {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {BottomSheetModalMethods} from '@gorhom/bottom-sheet/lib/typescript/types';
import {Dimensions, Text, TouchableOpacity, View} from 'react-native';
import {CloseIcon} from '../../assets/icons';
import {
  ModalSheetContainer,
  useModalContainment,
} from '../../contexts/ModalContainmentContext';
import {L10nContext} from '../../utils';
import {useSuprTheme} from '../SuprSurface';
import {styles} from './styles';
import BottomSheetKeyboardAwareScrollView from './BottomSheetAwareScrollview';
import {CustomBackdrop} from './CustomBackdrop';
import {Actions} from './Actions';
import {ThreadAvatar} from '../ThreadAvatar';
import {SheetHandle} from './SheetHandle';

export interface SheetProps extends Partial<BottomSheetModalProps> {
  children?: React.ReactNode;
  title?: string;
  isVisible?: boolean;
  onClose?: () => void;
  displayFullHeight?: boolean;
  showCloseButton?: boolean;
}

interface SheetComponent extends React.ForwardRefExoticComponent<
  SheetProps & React.RefAttributes<BottomSheetModalMethods>
> {
  ScrollView: typeof BottomSheetKeyboardAwareScrollView;
  View: typeof BottomSheetView;
  Actions: typeof Actions;
  TextInput: typeof BottomSheetTextInput;
}

export const Sheet = forwardRef(
  (
    {
      children,
      title,
      isVisible,
      displayFullHeight,
      onClose,
      showCloseButton = true,
      ...props
    }: SheetProps,
    ref: React.Ref<BottomSheetModalMethods>,
  ) => {
    const insets = useSafeAreaInsets();
    const innerRef = useRef<BottomSheetModalMethods>(null);

    const activeRef = useMemo(() => {
      if (ref && 'current' in ref && ref.current) {
        return ref;
      }
      return innerRef;
    }, [ref, innerRef]);

    const supr = useSuprTheme();
    const l10n = useContext(L10nContext);

    useEffect(() => {
      if (isVisible) {
        activeRef?.current?.present();
      } else {
        activeRef?.current?.close();
      }
    }, [isVisible, activeRef]);

    const onDismiss = useCallback(() => {
      activeRef?.current?.close();
      onClose?.();
    }, [activeRef, onClose]);

    useModalContainment(Boolean(isVisible), onDismiss);

    const snapPoints = useMemo(() => {
      if (displayFullHeight) {
        return [Dimensions.get('screen').height - insets.top - 16];
      }
      return props.snapPoints;
    }, [displayFullHeight, insets, props.snapPoints]);

    return (
      <BottomSheetModal
        ref={activeRef}
        maxDynamicContentSize={
          Dimensions.get('screen').height - insets.top - 16
        }
        enableDynamicSizing={!snapPoints}
        stackBehavior="push"
        backdropComponent={CustomBackdrop}
        containerComponent={ModalSheetContainer}
        handleComponent={SheetHandle}
        keyboardBlurBehavior="restore"
        activeOffsetY={[-1, 1]}
        failOffsetX={[-5, 5]}
        backgroundStyle={[
          styles.background,
          {
            backgroundColor: supr.colors.surface,
            borderColor: supr.colors.border,
          },
        ]}
        snapPoints={snapPoints}
        onDismiss={onDismiss}
        // Disable accessible to allow Appium/e2e tests to access child elements on iOS
        // See: https://github.com/gorhom/react-native-bottom-sheet/issues/1141
        accessible={false}
        accessibilityViewIsModal={Boolean(isVisible)}
        {...props}>
        <View style={styles.header}>
          {title ? (
            <View style={styles.identity}>
              <ThreadAvatar size={28} paused />
              <Text
                accessibilityRole="header"
                style={[
                  styles.title,
                  {
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.lg.fontSize,
                    lineHeight: supr.typography.sizes.lg.lineHeight,
                    fontWeight: supr.typography.weights.semibold,
                  },
                ]}>
                {title}
              </Text>
            </View>
          ) : null}
          {showCloseButton && (
            <TouchableOpacity
              style={[
                styles.closeBtn,
                {
                  backgroundColor: supr.colors.surfaceRaised,
                  borderWidth: supr.borderWidth.thin,
                  borderColor: supr.colors.border,
                },
              ]}
              onPress={onDismiss}
              hitSlop={10}
              testID="sheet-close-button"
              accessibilityLabel={l10n.common.close}
              accessibilityRole="button">
              <CloseIcon stroke={supr.colors.brand} />
            </TouchableOpacity>
          )}
        </View>
        {children}
      </BottomSheetModal>
    );
  },
) as SheetComponent;

Sheet.displayName = 'Sheet';
Sheet.ScrollView = BottomSheetKeyboardAwareScrollView;
Sheet.View = BottomSheetView;
Sheet.Actions = Actions;
Sheet.TextInput = BottomSheetTextInput;
