import React from 'react';
import {fireEvent, render} from '../../../../jest/test-utils';
import {ModalContainmentBackground} from '../../../contexts/ModalContainmentContext';
import {Dialog} from '../Dialog';
import {Text} from 'react-native';

describe('Dialog', () => {
  const defaultProps = {
    visible: true,
    onDismiss: jest.fn(),
    title: 'Test Dialog',
    actions: [
      {
        label: 'Cancel',
        onPress: jest.fn(),
      },
      {
        label: 'OK',
        onPress: jest.fn(),
      },
    ],
    children: <Text>Dialog content</Text>,
  };

  it('renders dialog with title and content', () => {
    const {getByRole, getByText} = render(<Dialog {...defaultProps} />);

    expect(getByText('Test Dialog')).toBeDefined();
    expect(getByText('Test Dialog').props.accessibilityRole).toBe('header');
    expect(getByRole('header', {name: 'Test Dialog'})).toBeDefined();
    expect(getByText('Dialog content')).toBeDefined();
  });

  it('renders action buttons and handles presses', () => {
    const {getByText} = render(<Dialog {...defaultProps} />);

    const cancelButton = getByText('Cancel');
    const okButton = getByText('OK');

    fireEvent.press(cancelButton);
    expect(defaultProps.actions[0].onPress).toHaveBeenCalled();

    fireEvent.press(okButton);
    expect(defaultProps.actions[1].onPress).toHaveBeenCalled();
  });

  it('does not render when visible is false', () => {
    const {queryByText} = render(<Dialog {...defaultProps} visible={false} />);

    expect(queryByText('Test Dialog')).toBeNull();
  });

  it('marks the keyboard-dismiss wrapper as accessible={false}', () => {
    const {TouchableWithoutFeedback} = require('react-native');
    const {UNSAFE_getByType} = render(<Dialog {...defaultProps} />);

    const wrapper = UNSAFE_getByType(TouchableWithoutFeedback);
    expect(wrapper.props.accessible).toBe(false);
  });

  it('hides background content from accessibility when visible and restores on close', () => {
    const {getByTestId, rerender} = render(
      <>
        <ModalContainmentBackground>
          <Text>Background</Text>
        </ModalContainmentBackground>
        <Dialog {...defaultProps} visible={true} />
      </>,
    );

    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('no-hide-descendants');

    rerender(
      <>
        <ModalContainmentBackground>
          <Text>Background</Text>
        </ModalContainmentBackground>
        <Dialog {...defaultProps} visible={false} />
      </>,
    );

    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('auto');
  });
});
