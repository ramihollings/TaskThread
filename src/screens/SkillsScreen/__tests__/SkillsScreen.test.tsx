import React from 'react';
import {act, fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {SkillsScreen} from '../SkillsScreen';
import {SkillStore} from '../../../store/SkillStore';

jest.setTimeout(15000);

function makeStore() {
  const values = new Map<string, string>();
  return new SkillStore({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
  });
}

describe('Personal skills screen', () => {
  it('customizes a starter and saves an explicit slash skill', async () => {
    const store = makeStore();
    await store.load();
    const screen = render(<SkillsScreen store={store} />, {
      withNavigation: true,
      withSafeArea: true,
    });
    fireEvent.press(screen.getByText('Customize /clear'));
    fireEvent.changeText(
      screen.getByDisplayValue('Clear writing'),
      'My editor',
    );
    fireEvent.press(screen.getByText('Save skill'));
    await waitFor(() => expect(store.skills[0]?.name).toBe('My editor'));
    expect(screen.getByText('/clear')).toBeTruthy();
    expect(store.resolveInvocation('/clear fix this').text).toBe('fix this');
  });
  it('preserves the editor when saving fails', async () => {
    const store = makeStore();
    await store.load();
    await store.save({
      name: 'Already saved',
      command: 'clear',
      description: '',
      instructions: 'Existing instructions',
    });
    const screen = render(<SkillsScreen store={store} />, {
      withNavigation: true,
      withSafeArea: true,
    });
    fireEvent.press(screen.getByText('Customize /clear'));
    await act(async () => {
      fireEvent.press(screen.getByText('Save skill'));
    });
    expect(screen.getByText(/already belongs/)).toBeTruthy();
    expect(screen.getByDisplayValue('Clear writing')).toBeTruthy();
    expect(store.skills).toHaveLength(1);
  });
});
