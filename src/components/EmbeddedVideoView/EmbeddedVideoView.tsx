import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  View,
  TouchableOpacity,
  Text,
  Platform,
  Alert,
  AppState,
  ScrollView,
  useWindowDimensions,
} from 'react-native';

import {observer} from 'mobx-react';
import {NavigationContext} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import 'react-native-get-random-values';
import * as RNFS from '@dr.pogodin/react-native-fs';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  CameraPosition,
} from 'react-native-vision-camera';

import {useTheme} from '../../hooks';

import {createStyles} from './styles';
import {ThreadAvatar} from '../ThreadAvatar';
import {AccessibleActivityIndicator} from '../AccessibleActivityIndicator';

import {L10nContext} from '../../utils';

interface EmbeddedVideoViewProps {
  onCapture: (imageBase64: string) => void;
  onClose: () => void;
  captureInterval: number;
  onCaptureIntervalChange: (interval: number) => void;
  responseText?: string;
}

export const EmbeddedVideoView = observer(
  ({
    onCapture,
    onClose,
    captureInterval,
    onCaptureIntervalChange,
    responseText,
  }: EmbeddedVideoViewProps) => {
    const theme = useTheme();
    const styles = createStyles({theme});
    const l10n = React.useContext(L10nContext);
    const {hasPermission, requestPermission} = useCameraPermission();
    const [cameraPosition, setCameraPosition] =
      useState<CameraPosition>('back');
    const [isCapturing, setIsCapturing] = useState(false);
    const [paused, setPaused] = useState(false);
    const [foreground, setForeground] = useState(
      AppState.currentState !== 'background',
    );
    const navigation = React.useContext(NavigationContext);
    const [focused, setFocused] = useState(
      () => navigation?.isFocused() ?? true,
    );
    const {height} = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const cameraActive = !paused && foreground && focused;
    const captureInFlight = useRef(false);
    const captureEpoch = useRef(0);
    const mounted = useRef(true);
    useEffect(() => {
      mounted.current = true;
      const appState = AppState.addEventListener('change', state =>
        setForeground(state === 'active'),
      );
      const focus = navigation?.addListener('focus', () => setFocused(true));
      const blur = navigation?.addListener('blur', () => setFocused(false));
      return () => {
        mounted.current = false;
        appState?.remove();
        focus?.();
        blur?.();
      };
    }, [navigation]);
    const camera = useRef<Camera>(null);
    const device = useCameraDevice(cameraPosition);
    const captureTimerRef = useRef<NodeJS.Timeout | null>(null);

    // Check if running in simulator - simplified check for iOS simulator
    const isSimulator = Platform.OS === 'ios' && !device;

    // Request camera permission if not granted
    useEffect(() => {
      if (!hasPermission) {
        const requestCameraPermission = async () => {
          try {
            console.log('Requesting camera permission...');
            const result = await requestPermission();
            console.log('Camera permission result:', result);
            if (!result) {
              // Permission was denied
              Alert.alert(
                l10n.video.permissionTitle,
                l10n.video.permissionMessage,
                [
                  {
                    text: l10n.common.ok,
                    onPress: onClose,
                  },
                ],
              );
            }
          } catch (error) {
            console.error('Error requesting camera permission:', error);
            Alert.alert(
              l10n.video.permissionTitle,
              l10n.video.permissionMessage,
              [
                {
                  text: l10n.common.ok,
                  onPress: onClose,
                },
              ],
            );
          }
        };

        requestCameraPermission();
      }
    }, [hasPermission, requestPermission, onClose, l10n]);

    const stopCapturing = useCallback(() => {
      captureEpoch.current += 1;
      if (captureTimerRef.current) {
        clearInterval(captureTimerRef.current);
        captureTimerRef.current = null;
      }
    }, []);

    const startCapturing = useCallback(() => {
      stopCapturing();
      const epoch = captureEpoch.current;

      captureTimerRef.current = setInterval(async () => {
        if (camera.current && !captureInFlight.current) {
          captureInFlight.current = true;
          setIsCapturing(true);
          try {
            const photo = await camera.current.takePhoto({
              flash: 'off',
              enableShutterSound: false,
            });

            // Convert photo to base64
            const filePath = Platform.OS === 'ios' ? photo.path : photo.path;
            const base64Data = await RNFS.readFile(filePath, 'base64');

            // Clean up the temporary file immediately after reading
            try {
              await RNFS.unlink(filePath);
            } catch (deleteError) {
              console.warn(
                'Failed to delete temporary image file:',
                deleteError,
              );
              // Don't throw - continue with the base64 data even if cleanup fails
            }

            // Create data URL format expected by llama.rn
            const imageBase64 = `data:image/jpeg;base64,${base64Data}`;

            if (captureEpoch.current === epoch && mounted.current) {
              onCapture(imageBase64);
            }
          } catch (error) {
            // Only log error if camera is still supposed to be active
            console.error('Error taking photo or converting to base64:', error);
          } finally {
            captureInFlight.current = false;
            if (mounted.current) {
              setIsCapturing(false);
            }
          }
        }
      }, captureInterval);
    }, [stopCapturing, captureInterval, onCapture]);

    // Start capturing frames at the specified interval
    useEffect(() => {
      if (hasPermission && device && cameraActive) {
        startCapturing();
      }

      return () => {
        stopCapturing();
      };
    }, [
      hasPermission,
      device,
      cameraActive,
      captureInterval,
      startCapturing,
      stopCapturing,
    ]);

    const toggleCameraPosition = useCallback(() => {
      setCameraPosition(current => (current === 'back' ? 'front' : 'back'));
    }, []);

    const decreaseInterval = useCallback(() => {
      const newInterval = Math.max(500, captureInterval - 500);
      onCaptureIntervalChange(newInterval);
    }, [captureInterval, onCaptureIntervalChange]);

    const increaseInterval = useCallback(() => {
      const newInterval = Math.min(5000, captureInterval + 500);
      onCaptureIntervalChange(newInterval);
    }, [captureInterval, onCaptureIntervalChange]);

    if (!hasPermission || !device) {
      return (
        <View style={styles.permissionContainer}>
          <ThreadAvatar size={72} paused />
          <Text style={styles.permissionTitle}>
            {!hasPermission
              ? 'Let your Thread see with you.'
              : 'Camera unavailable'}
          </Text>
          <Text style={styles.permissionText}>
            {!hasPermission
              ? l10n.video.requestingPermission
              : isSimulator
                ? l10n.simulator.cameraNotAvailable
                : l10n.video.noDevice}
          </Text>
          {!hasPermission ? (
            <AccessibleActivityIndicator
              size="large"
              color={theme.colors.primary}
              accessibilityLabel={l10n.accessibility.loadingVideo}
            />
          ) : null}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close camera"
            style={styles.permissionClose}
            onPress={onClose}
            testID="close-button">
            <Text style={styles.permissionCloseText}>{l10n.common.close}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.container}>
        <Camera
          ref={camera}
          style={styles.camera}
          device={device}
          isActive={cameraActive}
          photo={true}
        />
        <ScrollView
          nestedScrollEnabled
          pointerEvents="box-none"
          style={styles.hudScroll}
          contentContainerStyle={[
            styles.hud,
            {
              paddingTop: insets.top + 12,
              paddingBottom: Math.max(12, insets.bottom),
              paddingLeft: Math.max(16, insets.left),
              paddingRight: Math.max(16, insets.right),
            },
          ]}>
          <View style={styles.topBar}>
            <View style={styles.sceneLabel}>
              <ThreadAvatar size={28} paused />
              <View style={styles.sceneCopy}>
                <Text style={styles.sceneTitle}>See it together</Text>
                <Text style={styles.sceneStatus}>
                  {paused
                    ? 'Camera paused'
                    : isCapturing
                      ? 'Capturing a frame'
                      : 'Camera view'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close camera"
              style={styles.iconButton}
              onPress={onClose}
              testID="close-button">
              <Icon name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          <View style={styles.bottomStack}>
            {responseText ? (
              <View style={styles.responsePanel}>
                <Text style={styles.responseHeading}>YOUR THREAD SEES</Text>
                <ScrollView
                  style={
                    height < 500
                      ? styles.compactResponseScroll
                      : styles.responseScroll
                  }>
                  <Text style={styles.responseText}>{responseText}</Text>
                </ScrollView>
              </View>
            ) : null}
            <View style={styles.controlsPanel}>
              <View style={styles.intervalRow}>
                <View style={styles.intervalCopy}>
                  <Text style={styles.intervalLabel}>Capture interval</Text>
                  <Text style={styles.intervalValue}>
                    {captureInterval}
                    {l10n.video.captureIntervalUnit}
                  </Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Capture more often"
                  style={styles.intervalButton}
                  onPress={decreaseInterval}
                  testID="decrease-interval-button">
                  <Icon name="minus" size={20} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Capture less often"
                  style={styles.intervalButton}
                  onPress={increaseInterval}
                  testID="increase-interval-button">
                  <Icon name="plus" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
              <View style={styles.controlActions}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={paused ? 'Resume camera' : 'Pause camera'}
                  accessibilityState={{selected: paused}}
                  style={styles.actionButton}
                  onPress={() => setPaused(value => !value)}
                  testID="video-pause-button">
                  <Icon
                    name={paused ? 'play' : 'pause'}
                    size={20}
                    color="#FFFFFF"
                  />
                  <Text style={styles.actionLabel}>
                    {paused ? 'Resume' : 'Pause'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Flip camera"
                  style={styles.actionButton}
                  onPress={toggleCameraPosition}
                  testID="flip-camera-button">
                  <Icon name="camera-flip" size={20} color="#FFFFFF" />
                  <Text style={styles.actionLabel}>Flip camera</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  },
);

export default EmbeddedVideoView;
