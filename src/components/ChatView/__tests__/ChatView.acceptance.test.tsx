import * as React from 'react';
import {act, render as baseRender} from '../../../../jest/test-utils';
import {ChatView} from '../ChatView';
import {chatSessionStore, modelStore} from '../../../store';
import {user} from '../../../../jest/fixtures';

let mockInput: any;
jest.mock('../../ChatInput', () => ({
  ChatInput: (props: any) => {
    mockInput = props;
    return null;
  },
}));
jest.mock('../../ChatEmptyPlaceholder', () => ({
  ChatEmptyPlaceholder: () => null,
}));

const chat = chatSessionStore as any;
const render = (ui: React.ReactElement) =>
  baseRender(ui, {
    withSafeArea: true,
    withNavigation: true,
    withBottomSheetProvider: true,
  });

beforeEach(() => {
  chat.activeSessionId = 'chat-a';
  chat.isEditMode = false;
  chat.isPreparing = false;
  chat.isGenerating = false;
  chat.commitEdit = jest.fn(async () => {});
  chat.getDraft.mockReturnValue('');
  (modelStore as any).inferencing = false;
  modelStore.activeModelId = 'local-model';
});

describe('ChatView send acceptance', () => {
  it('retains text and selected images when provider sharing is declined', async () => {
    render(
      <ChatView messages={[]} user={user} onSendPress={async () => false} />,
    );
    act(() => {
      mockInput.textInputProps.onChangeText('A private question');
      mockInput.onDefaultImagesChange(['file:///private.jpg']);
    });
    await act(async () => {
      await mockInput.onSendPress({
        type: 'text',
        text: 'A private question',
        imageUris: ['file:///private.jpg'],
      });
    });
    expect(mockInput.textInputProps.value).toBe('A private question');
    expect(mockInput.defaultImages).toEqual(['file:///private.jpg']);
    expect(chat.clearDraft).not.toHaveBeenCalled();
  });

  it('clears accepted content immediately and preserves a newer draft while the answer runs', async () => {
    let accept!: () => void;
    let finish!: (accepted: boolean) => void;
    const send = jest.fn((_message, accepted) => {
      accept = accepted;
      return new Promise<boolean>(resolve => {
        finish = resolve;
      });
    });
    render(<ChatView messages={[]} user={user} onSendPress={send} />);
    act(() => {
      mockInput.textInputProps.onChangeText('First');
      mockInput.onDefaultImagesChange(['file:///first.jpg']);
    });
    let pending!: Promise<void>;
    act(() => {
      pending = mockInput.onSendPress({
        type: 'text',
        text: 'First',
        imageUris: ['file:///first.jpg'],
      });
    });
    act(() => {
      accept();
    });
    expect(mockInput.textInputProps.value).toBe('');
    expect(mockInput.defaultImages).toEqual([]);
    act(() => {
      mockInput.textInputProps.onChangeText('Next question');
      mockInput.onDefaultImagesChange(['file:///next.jpg']);
    });
    await act(async () => {
      finish(true);
      await pending;
    });
    expect(mockInput.textInputProps.value).toBe('Next question');
    expect(mockInput.defaultImages).toEqual(['file:///next.jpg']);
  });

  it('does not commit an edit before a send has passed consent', async () => {
    chat.isEditMode = true;
    render(
      <ChatView messages={[]} user={user} onSendPress={async () => false} />,
    );
    act(() => {
      mockInput.textInputProps.onChangeText('Edited private question');
    });
    await act(async () => {
      await mockInput.onSendPress({
        type: 'text',
        text: 'Edited private question',
      });
    });
    expect(chat.commitEdit).not.toHaveBeenCalled();
    expect(mockInput.textInputProps.value).toBe('Edited private question');
  });

  it('prepends an explicitly selected skill to the restored draft without overwriting it', async () => {
    chat.getDraft.mockReturnValue('My unsent outline');
    const consumed = jest.fn();
    const screen = render(
      <ChatView
        messages={[]}
        user={user}
        onSendPress={async () => false}
        initialInputText="/review "
        initialInputMode="prepend"
        onInitialTextConsumed={consumed}
      />,
    );
    expect(mockInput.textInputProps.value).toBe('/review My unsent outline');
    expect(consumed).toHaveBeenCalledTimes(1);
    screen.rerender(
      <ChatView
        messages={[]}
        user={user}
        onSendPress={async () => false}
        initialInputText="/review "
        initialInputMode="prepend"
        onInitialTextConsumed={consumed}
      />,
    );
    expect(mockInput.textInputProps.value).toBe('/review My unsent outline');
    expect(consumed).toHaveBeenCalledTimes(1);
  });
});
