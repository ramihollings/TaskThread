import DeviceInfo from 'react-native-device-info';

/**
 * User-Agent for outbound Hugging Face requests (API + model downloads).
 * The `(com.taskthread.app)` token is a fixed attribution key on both platforms.
 */
export const hfUserAgent = (): string =>
  `TaskThread/${DeviceInfo.getVersion()} (com.taskthread.app)`;
