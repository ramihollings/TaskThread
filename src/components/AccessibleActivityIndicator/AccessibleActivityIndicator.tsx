import React, {useEffect} from 'react';
import {ActivityIndicator, ActivityIndicatorProps} from 'react-native';

import {useStatusAnnouncement} from '../../hooks/useStatusAnnouncement';

export interface AccessibleActivityIndicatorProps extends Omit<
  ActivityIndicatorProps,
  'accessibilityLabel'
> {
  /** Localized description of what is currently loading. */
  accessibilityLabel: string;
  /**
   * When true, politely announces accessibilityLabel once on mount.
   * Use for standalone loading screens or blocking overlays.
   */
  announceOnMount?: boolean;
}

export const AccessibleActivityIndicator: React.FC<
  AccessibleActivityIndicatorProps
> = ({
  accessibilityLabel,
  announceOnMount = false,
  animating = true,
  accessibilityRole = 'progressbar',
  ...rest
}) => {
  const {announce} = useStatusAnnouncement();

  useEffect(() => {
    if (announceOnMount && animating) {
      announce(accessibilityLabel, {priority: 'polite'});
    }
    // Announce once on mount when announceOnMount is enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ActivityIndicator
      accessible
      animating={animating}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{busy: animating}}
      {...rest}
    />
  );
};
