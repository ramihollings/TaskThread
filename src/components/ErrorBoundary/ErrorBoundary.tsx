/**
 * Root error boundary — the last line of defence against a fatal crash.
 *
 * Until this existed, any render-time throw (a bad avatar frame, a broken
 * SVG, a navigation slip) killed the whole app in a release build, because
 * there was no error boundary and no global JS exception handler anywhere
 * in the tree. This boundary wraps the entire app at the root (App.tsx)
 * and turns a render throw into a plain-language fallback screen with a
 * retry button instead of a crash.
 *
 * Deliberately self-contained: it uses no theme hook, no l10n and no
 * store, so it still renders when the thing that broke is the theme,
 * the locale data or a store. Colours are the existing dark tokens
 * (obsidian background, champagne accent) written as literals for the
 * same reason.
 *
 * What it does NOT catch: errors thrown on the UI thread by a Reanimated
 * worklet, and native crashes. Those need their own fixes (the worklet
 * helpers in threadKnot.ts are the current example) — this boundary is
 * the safety net underneath them, not a substitute.
 */
import * as React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';

import {
  getLastStartupStageSync,
  recordStartupStage,
} from '../../services/startupDiagnostic';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {error: null};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {error};
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Keep the failure visible in logs, and record where startup got to —
    // the user can read that stage back in Settings if it happens again.
    const priorStage = getLastStartupStageSync() || 'error-boundary';
    console.error('Task Thread caught a render error:', error, info);
    try {
      const {firebaseNativeBridge} =
        require('../../services/firebase/firebaseNativeBridge') as typeof import('../../services/firebase/firebaseNativeBridge');
      firebaseNativeBridge?.recordNonFatalError?.(
        priorStage,
        error?.message || 'Render error',
        `${error?.stack ?? ''}\n${info?.componentStack ?? ''}`,
      );
    } catch {
      // Optional Crashlytics bridge must never throw inside ErrorBoundary.
    }
    void recordStartupStage('error-boundary').catch(() => {
      // The diagnostic must never throw; there is nothing left to report to.
    });
  }

  private handleRetry = (): void => {
    this.setState({error: null});
  };

  render(): React.ReactNode {
    const {error} = this.state;
    if (!error) {
      return this.props.children;
    }
    const lastStage = getLastStartupStageSync();
    const detail =
      typeof error.message === 'string' && error.message.trim().length > 0
        ? error.message.trim().slice(0, 140)
        : null;
    return (
      <View testID="error-boundary-fallback" style={styles.root}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          The app hit a problem it couldn&apos;t handle. Your chats and settings
          are safe — try again.
        </Text>
        {lastStage ? (
          <Text testID="error-boundary-stage" style={styles.stage}>
            It stopped at: {lastStage}
          </Text>
        ) : null}
        {detail ? (
          <Text testID="error-boundary-reason" style={styles.reason}>
            {detail}
          </Text>
        ) : null}
        <TouchableOpacity
          testID="error-boundary-retry"
          accessibilityRole="button"
          onPress={this.handleRetry}
          style={styles.retryButton}>
          <Text style={styles.retryLabel}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    color: '#A3A3A3',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: 12,
  },
  stage: {
    color: '#737373',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 16,
  },
  reason: {
    color: '#729AF6',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 6,
  },
  retryButton: {
    backgroundColor: '#1456F0',
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#4378F3',
    paddingHorizontal: 28,
    paddingVertical: 12,
    marginTop: 28,
  },
  retryLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
