import React, {useEffect} from 'react';
import {Snackbar} from 'react-native-paper';

import {useStatusAnnouncement} from '../../hooks/useStatusAnnouncement';

export type AccessibleSnackbarSeverity =
  'error' | 'warning' | 'info' | 'success';

export type AccessibleSnackbarProps = React.ComponentProps<typeof Snackbar> & {
  /**
   * Severity controls politeness level:
   * - 'error' -> assertive live region & urgent announcement
   * - 'warning' | 'info' | 'success' -> polite live region & polite announcement
   */
  severity?: AccessibleSnackbarSeverity;
  /**
   * Explicit text to announce on iOS when children is a React node rather than a plain string.
   */
  announcementMessage?: string;
  /**
   * Defer iOS announcements until interactions settle (recommended for Portals/Sheets).
   * Defaults to true.
   */
  deferAnnouncement?: boolean;
};

function extractTextFromChildren(children: React.ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children
      .map(extractTextFromChildren)
      .filter(Boolean)
      .join(' ')
      .trim();
  }
  if (React.isValidElement<{children?: React.ReactNode}>(children)) {
    return extractTextFromChildren(children.props.children);
  }
  return '';
}

const AccessibleSnackbarBase: React.FC<AccessibleSnackbarProps> = ({
  severity = 'info',
  announcementMessage,
  deferAnnouncement = true,
  visible,
  children,
  accessibilityRole = 'alert',
  accessibilityLiveRegion,
  ...rest
}) => {
  const isError = severity === 'error';
  const liveRegion =
    accessibilityLiveRegion ?? (isError ? 'assertive' : 'polite');
  const resolvedMessage =
    announcementMessage ?? extractTextFromChildren(children);

  const {announce, reset} = useStatusAnnouncement({
    deferAfterInteractions: deferAnnouncement,
  });

  useEffect(() => {
    if (visible && resolvedMessage) {
      announce(resolvedMessage, {
        priority: isError ? 'assertive' : 'polite',
        iosOnly: true,
      });
    } else if (!visible) {
      reset();
    }
  }, [visible, resolvedMessage, isError, announce, reset]);

  return (
    <Snackbar
      visible={visible}
      accessibilityRole={accessibilityRole}
      accessibilityLiveRegion={liveRegion}
      {...rest}>
      {children}
    </Snackbar>
  );
};

export const AccessibleSnackbar = Object.assign(AccessibleSnackbarBase, {
  DURATION_SHORT: Snackbar.DURATION_SHORT,
  DURATION_MEDIUM: Snackbar.DURATION_MEDIUM,
  DURATION_LONG: Snackbar.DURATION_LONG,
});
