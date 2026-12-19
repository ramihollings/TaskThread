import React from 'react';
import {Text, TextInput} from 'react-native';
import {useReducedMotion} from 'react-native-reanimated';
import {render, fireEvent} from '@testing-library/react-native';
import {ThreadTabs} from '../../ThreadTabs';
import {ThreadReveal} from '../../ThreadReveal';
import {MoreOptions} from '../MoreOptions';

const mockDimensions = {width: 320, height: 568, scale: 2, fontScale: 1};
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  default: () => mockDimensions,
}));

afterEach(() => {
  mockDimensions.fontScale = 1;
  jest.mocked(useReducedMotion).mockReturnValue(false);
});

it('keeps four tabs selectable at narrow widths and wraps for large text', () => {
  const labels = ['Inbox', 'Today', 'Feed', 'Ideas'];
  const onChange = jest.fn();
  const tabs = (index: number) => (
    <ThreadTabs labels={labels} index={index} onChange={onChange} />
  );
  const view = render(tabs(0));
  expect(view.getByRole('tab', {name: 'Inbox', selected: true})).toBeTruthy();
  expect(view.getByText('Inbox').props.numberOfLines).toBe(1);
  fireEvent.press(view.getByRole('tab', {name: 'Ideas'}));
  expect(onChange).toHaveBeenCalledWith(3);

  mockDimensions.fontScale = 2;
  view.rerender(tabs(3));
  expect(view.getAllByRole('tab')).toHaveLength(4);
  expect(view.getByRole('tab', {name: 'Ideas', selected: true})).toBeTruthy();
  expect(view.getByText('Inbox').props.numberOfLines).toBe(2);
});

it('skips entrance motion when reduced motion is enabled', () => {
  const content = () => (
    <ThreadReveal>
      <Text>New section</Text>
    </ThreadReveal>
  );
  const view = render(content());
  expect(view.root.props.entering).toBeDefined();
  jest.mocked(useReducedMotion).mockReturnValue(true);
  view.rerender(content());
  expect(view.root.props.entering).toBeUndefined();
});

it('hides collapsed controls from navigation while preserving their input', () => {
  function Draft() {
    const [value, setValue] = React.useState('');
    return (
      <TextInput
        accessibilityLabel="Draft"
        value={value}
        onChangeText={setValue}
      />
    );
  }
  const view = render(
    <MoreOptions title="Details">
      <Draft />
    </MoreOptions>,
  );
  expect(view.queryByLabelText('Draft')).toBeNull();
  const toggle = view.getByRole('button', {name: 'Details', expanded: false});
  fireEvent.press(toggle);
  fireEvent.changeText(view.getByLabelText('Draft'), 'Unfinished');
  fireEvent.press(toggle);
  expect(view.queryByLabelText('Draft')).toBeNull();
  fireEvent.press(toggle);
  expect(view.getByDisplayValue('Unfinished')).toBeTruthy();
});
