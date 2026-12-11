import React from 'react';

import {render} from '../../../../../../jest/test-utils';
import {ItalicAccentTitle} from '../ItalicAccentTitle';

describe('ItalicAccentTitle', () => {
  it('exposes multi-line accented titles as one combined accessible header', () => {
    const {getAllByRole} = render(
      <ItalicAccentTitle
        title={'Meet your\npersonal Thread'}
        accent="personal"
      />,
    );

    const headers = getAllByRole('header');
    expect(headers).toHaveLength(1);
    expect(headers[0].props.accessible).toBe(true);
    expect(headers[0].props.accessibilityLabel).toBe(
      'Meet your personal Thread',
    );
  });

  it('exposes single-line titles without accent as one accessible header', () => {
    const {getByRole} = render(<ItalicAccentTitle title="Pip" />);

    const header = getByRole('header', {name: 'Pip'});
    expect(header.props.accessible).toBe(true);
    expect(header.props.accessibilityLabel).toBe('Pip');
  });
});
