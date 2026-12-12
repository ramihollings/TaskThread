import React from 'react';
import {AccessibilityInfo, Platform} from 'react-native';
import {runInAction} from 'mobx';

import {render} from '../../../../jest/test-utils';
import {chatSessionStore} from '../../../store/ChatSessionStore';
import {l10n} from '../../../locales';
import {DatabaseMigration} from '../DatabaseMigration';

describe('DatabaseMigration', () => {
  let announceSpy: jest.SpyInstance;
  const originalOS = Platform.OS;

  beforeEach(() => {
    announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(jest.fn());
    runInAction(() => {
      chatSessionStore.isMigrating = false;
    });
  });

  afterEach(() => {
    (Platform as any).OS = originalOS;
    announceSpy.mockRestore();
    runInAction(() => {
      chatSessionStore.isMigrating = false;
    });
  });

  it('renders null when not migrating', () => {
    const {queryByTestId} = render(<DatabaseMigration />);
    expect(queryByTestId('database-migration-overlay')).toBeNull();
    expect(announceSpy).not.toHaveBeenCalled();
  });

  it('exposes alert role and assertive live region on Android without double announcing', () => {
    (Platform as any).OS = 'android';
    runInAction(() => {
      chatSessionStore.isMigrating = true;
    });

    const {getByTestId} = render(<DatabaseMigration />);
    const overlay = getByTestId('database-migration-overlay');
    expect(overlay.props.accessibilityRole).toBe('alert');
    expect(overlay.props.accessibilityLiveRegion).toBe('assertive');
    expect(announceSpy).not.toHaveBeenCalled();
  });

  it('announces migration status on iOS when migrating starts', () => {
    (Platform as any).OS = 'ios';
    runInAction(() => {
      chatSessionStore.isMigrating = true;
    });

    render(<DatabaseMigration />);
    expect(announceSpy).toHaveBeenCalledWith(
      l10n.en.accessibility.upgradingDatabase,
    );
  });
});
