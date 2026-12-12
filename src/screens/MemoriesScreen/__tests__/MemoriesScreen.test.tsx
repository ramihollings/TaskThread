import React from 'react';

import {
  act,
  fireEvent,
  render as baseRender,
  waitFor,
} from '../../../../jest/test-utils';

import {MemoriesScreen} from '../MemoriesScreen';
import {memoryStore} from '../../../store/MemoryStore';

// Exercise the real store's CRUD and atomic batch contract. The broad native
// database mock is intentionally incomplete; native transaction/cache rollback
// behavior has focused coverage in services/memory/__tests__/MemoryRepository.
jest.mock('../../../store/MemoryStore', () => {
  const actual = jest.requireActual('../../../store/MemoryStore');
  return {
    ...actual,
    memoryStore: new actual.MemoryStore(new actual.InMemoryMemoryBackend()),
  };
});

jest.mock('mobx-persist-store', () => ({
  makePersistable: jest.fn().mockReturnValue(Promise.resolve()),
}));

const render = (ui: React.ReactElement) =>
  baseRender(ui, {withSafeArea: true, withNavigation: true});

describe('MemoriesScreen', () => {
  beforeEach(async () => {
    await memoryStore.loadMemories();
    for (const memory of [...memoryStore.memories]) {
      await memoryStore.deleteMemory(memory.id);
    }
  });

  it('shows the empty state when there are no memories', async () => {
    const {getByText} = render(<MemoriesScreen />);
    await waitFor(() => {
      expect(getByText('No memories yet')).toBeTruthy();
    });
    expect(
      getByText(/Review, edit or delete what your assistant remembers/i),
    ).toBeTruthy();
  });

  it('adds a memory from the add form and shows it in the list', async () => {
    const {getByTestId, getByText} = render(<MemoriesScreen />);
    await waitFor(() => {
      expect(getByText('No memories yet')).toBeTruthy();
    });

    fireEvent.press(getByTestId('memory-add-button'));
    fireEvent.changeText(getByTestId('memory-title-input'), 'Prefers trains');
    fireEvent.changeText(
      getByTestId('memory-content-input'),
      'Takes the train over flying when possible.',
    );
    fireEvent.press(getByTestId('memory-kind-preference'));
    fireEvent.press(getByTestId('memory-save-button'));

    await waitFor(() => {
      expect(getByText('Prefers trains')).toBeTruthy();
    });
    expect(
      getByText('Takes the train over flying when possible.'),
    ).toBeTruthy();
    expect(memoryStore.memories).toHaveLength(1);
  });

  it('filters stored memories by kind and text without changing the records', async () => {
    await memoryStore.addMemory({
      kind: 'fact',
      title: 'Office',
      content: 'Works in London.',
    });
    await memoryStore.addMemory({
      kind: 'preference',
      title: 'Travel',
      content: 'Prefers trains.',
    });
    const screen = render(<MemoriesScreen />);
    await waitFor(() => expect(screen.getByText('Office')).toBeTruthy());
    fireEvent.press(screen.getByTestId('memory-filter-preference'));
    expect(screen.queryByText('Office')).toBeNull();
    expect(screen.getByText('Travel')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('memory-search'), 'missing');
    expect(screen.getByText('No matching memories')).toBeTruthy();
    expect(memoryStore.memories).toHaveLength(2);
  });

  it('completes a wiki link from matching notes without revealing other projects', async () => {
    const first = await memoryStore.addMemory({
      title: 'Bike route',
      content: 'Park loop',
      kind: 'fact',
    });
    const privateNote = await memoryStore.addMemory({
      title: 'Bike expenses',
      content: 'Private',
      kind: 'fact',
      scope: 'project:other',
    });
    const view = render(<MemoriesScreen />);
    fireEvent.press(await view.findByTestId('memory-add-button'));
    fireEvent.changeText(view.getByTestId('memory-content-input'), 'Try [[bi');
    expect(view.queryByTestId('memory-link-' + privateNote.id)).toBeNull();
    fireEvent.press(view.getByTestId('memory-link-' + first.id));
    expect(view.getByTestId('memory-content-input').props.value).toBe(
      'Try [[Bike route]] ',
    );
    expect(view.queryByTestId('memory-link-' + first.id)).toBeNull();
  });

  it('browses both directions in the same scope, keeps search and drops deleted links', async () => {
    const destination = await memoryStore.addMemory({
      kind: 'fact',
      title: 'Alpine trail',
      content: 'Bring crampons.',
    });
    const privateNote = await memoryStore.addMemory({
      kind: 'fact',
      title: 'Private',
      content: 'Private note',
      scope: 'project:elsewhere',
    });
    const root = await memoryStore.addMemory({
      kind: 'page',
      title: 'Weekend',
      content: 'Hike [[Alpine trail]].',
      links: [privateNote.id],
    });
    const screen = render(<MemoriesScreen />);
    const open = await screen.findByTestId('memory-connections-' + root.id);
    fireEvent.changeText(screen.getByTestId('memory-search'), 'Weekend');
    fireEvent.press(open);
    expect(screen.queryByTestId('memory-open-' + privateNote.id)).toBeNull();
    fireEvent.press(screen.getByTestId('memory-open-' + destination.id));
    expect(screen.getByText('Bring crampons.')).toBeTruthy();
    expect(screen.getByText('Links to this memory')).toBeTruthy();
    fireEvent.press(screen.getByText('Previous memory'));
    expect(screen.getByTestId('memory-open-' + destination.id)).toBeTruthy();
    await act(async () => {
      await memoryStore.deleteMemory(destination.id);
    });
    expect(screen.queryByTestId('memory-open-' + destination.id)).toBeNull();
    fireEvent.press(screen.getByTestId('sheet-close-button'));
    expect(screen.getByTestId('memory-search').props.value).toBe('Weekend');
  });

  it('removes a deleted memory from the list', async () => {
    const created = await memoryStore.addMemory({
      kind: 'fact',
      title: 'Prefers trains',
      content: 'Takes the train over flying when possible.',
    });
    const {getByText, queryByText} = render(<MemoriesScreen />);
    await waitFor(() => {
      expect(getByText('Prefers trains')).toBeTruthy();
    });
    await act(async () => {
      await memoryStore.deleteMemory(created.id);
    });
    await waitFor(() => {
      expect(queryByText('Prefers trains')).toBeNull();
    });
    expect(memoryStore.memories).toHaveLength(0);
  });
});
