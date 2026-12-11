import React from 'react';
import {Text} from 'react-native';

import {fireEvent, render} from '../../../../jest/test-utils';
import {SettingsGroup} from '../SettingsGroup';

describe('SettingsGroup', () => {
  it('exposes a programmatic heading alongside an expandable toggle button', () => {
    const {getByRole, getByTestId, getByText, queryByText} = render(
      <SettingsGroup
        title="Model startup"
        keywords="context threads"
        query=""
        testID="model-startup-card">
        <Text>Group body</Text>
      </SettingsGroup>,
    );

    // Heading is exposed separately (not hidden inside an accessible={true} Pressable)
    const heading = getByRole('header', {name: 'Model startup'});
    expect(heading).toBeTruthy();
    expect(getByText('Model startup').props.accessibilityRole).toBe('header');

    // Toggle control keeps settings-group-* testID, button role, and expanded state
    const toggle = getByTestId('settings-group-model-startup');
    expect(toggle.props.accessibilityRole).toBe('button');
    expect(toggle.props.accessibilityLabel).toBe('Model startup');
    expect(toggle.props.accessibilityState).toEqual({expanded: false});
    expect(queryByText('Group body')).toBeNull();

    fireEvent.press(toggle);

    expect(toggle.props.accessibilityState).toEqual({expanded: true});
    expect(getByText('Group body')).toBeTruthy();
  });

  it('does not nest the header inside an accessible Pressable', () => {
    const {getByText} = render(
      <SettingsGroup title="Memory" keywords="cache" query="">
        <Text>Body</Text>
      </SettingsGroup>,
    );

    let node = getByText('Memory').parent;
    while (node) {
      if (node.props?.accessibilityRole === 'button') {
        throw new Error('Header must not be nested inside a button');
      }
      if (node.props?.onPress && node.props?.accessible !== false) {
        throw new Error(
          'Header must not be nested inside an accessible={true} Pressable',
        );
      }
      node = node.parent;
    }
  });
});
