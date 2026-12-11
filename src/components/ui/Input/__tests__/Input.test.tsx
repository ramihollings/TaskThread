import React from 'react';
import {fireEvent} from '@testing-library/react-native';

import {render} from '../../../../../jest/test-utils';
import {Input} from '../Input';
import {runSnapshotMatrix} from '../../__tests__/helpers/snapshotMatrix';

describe('Input', () => {
  it('defaults to testID=ui-input', () => {
    const {getByTestId} = render(<Input label="Name" />);
    expect(getByTestId('ui-input')).toBeTruthy();
  });

  it('calls onChangeText', () => {
    const onChangeText = jest.fn();
    const {getByTestId} = render(
      <Input label="Name" onChangeText={onChangeText} />,
    );
    fireEvent.changeText(getByTestId('ui-input'), 'hello');
    expect(onChangeText).toHaveBeenCalledWith('hello');
  });

  it('renders helper text or error text (error wins)', () => {
    const {getByText, queryByText, rerender} = render(
      <Input label="Name" helperText="hint" />,
    );
    expect(getByText('hint')).toBeTruthy();
    rerender(<Input label="Name" helperText="hint" errorText="bad" />);
    expect(getByText('bad')).toBeTruthy();
    expect(queryByText('hint')).toBeNull();
  });

  it('exposes label as accessibilityLabel by default and supports explicit override', () => {
    const {getByLabelText, rerender} = render(<Input label="Context size" />);
    expect(getByLabelText('Context size')).toBeTruthy();

    rerender(
      <Input label="Context size" accessibilityLabel="Custom context size" />,
    );
    expect(getByLabelText('Custom context size')).toBeTruthy();
  });

  it('warns in dev when rendered without label or accessibilityLabel', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const UnsafeInput = Input as React.ComponentType<Record<string, unknown>>;
    render(<UnsafeInput />);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('[ui/Input]'));
    warnSpy.mockRestore();
  });
});

runSnapshotMatrix(
  'Input',
  ({variant, state}) => (
    <Input
      variant={variant}
      label="Name"
      helperText="hint"
      disabled={state === 'disabled'}
    />
  ),
  {
    variants: ['single', 'multi'] as const,
    sizes: ['s', 'm', 'l'] as const,
    langs: ['fa'] as const,
  },
);
