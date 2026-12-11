import React from 'react';
import {Text} from 'react-native';

import {render} from '../../../../jest/test-utils';
import {ThreadSection} from '../ThreadScaffold';

describe('ThreadSection', () => {
  it('renders a default heading with accessibilityRole="header"', () => {
    const {getByRole, getByText} = render(
      <ThreadSection title="Build & diagnostics">
        <Text>Section body</Text>
      </ThreadSection>,
    );

    const heading = getByRole('header', {name: 'Build & diagnostics'});
    expect(heading).toBeTruthy();
    expect(getByText('Build & diagnostics').props.style).toMatchObject({
      fontSize: 18,
      lineHeight: 28,
    });
  });

  it('supports titleVariant="compact" while inheriting accessibilityRole="header"', () => {
    const {getByRole, getByText} = render(
      <ThreadSection
        title="What the service observes"
        titleVariant="compact"
        trailing={<Text>Action</Text>}>
        <Text>Compact body</Text>
      </ThreadSection>,
    );

    const heading = getByRole('header', {name: 'What the service observes'});
    expect(heading).toBeTruthy();
    expect(getByText('What the service observes').props.style).toMatchObject({
      fontSize: 14,
      lineHeight: 20,
    });
    expect(getByText('Action')).toBeTruthy();
  });
});
