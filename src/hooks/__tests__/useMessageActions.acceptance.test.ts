import {act, renderHook} from '@testing-library/react-hooks';
import {useMessageActions} from '../useMessageActions';
import {chatSessionStore, modelStore} from '../../store';
import {user} from '../../../jest/fixtures';
import type {MessageType} from '../../utils/types';

const source: MessageType.Text = {
  id: 'user-original',
  type: 'text',
  text: 'Original question',
  author: user,
  createdAt: 1,
  imageUris: ['file:///original.jpg'],
};
const answer: MessageType.Text = {
  id: 'answer',
  type: 'text',
  text: 'Original answer',
  author: {id: 'assistant'},
  createdAt: 2,
};
let history: MessageType.Any[];
beforeEach(() => {
  history = [answer, source];
  (chatSessionStore as any).isGenerating = false;
  chatSessionStore.isPreparing = false;
  chatSessionStore.isEditMode = false;
  chatSessionStore.sessionNavigationRevision = 1;
  (modelStore as any).inferencing = false;
  (chatSessionStore.removeMessagesFromId as jest.Mock).mockImplementation(
    async () => {
      history = [];
    },
  );
});

describe('retry acceptance boundary', () => {
  it('stages a retry with its original images and preserves history when sending is declined', async () => {
    const send = jest.fn(async () => false);
    const setText = jest.fn();
    const setImages = jest.fn();
    const {result} = renderHook(() =>
      useMessageActions({
        user,
        messages: history,
        handleSendPress: send,
        setInputText: setText,
        setInputImages: setImages,
      }),
    );
    await act(async () => {
      await result.current.handleTryAgain(answer);
    });
    expect(history).toEqual([answer, source]);
    expect(chatSessionStore.removeMessagesFromId).not.toHaveBeenCalled();
    expect(chatSessionStore.enterEditMode).toHaveBeenCalledWith(source.id);
    expect(setText).toHaveBeenCalledWith(source.text);
    expect(setImages).toHaveBeenCalledWith(source.imageUris);
    expect(send).toHaveBeenCalledWith({
      type: 'text',
      text: source.text,
      imageUris: source.imageUris,
    });
  });

  it('does not stage or delete anything while another turn is preparing', async () => {
    chatSessionStore.isPreparing = true;
    const send = jest.fn(async () => false);
    const {result} = renderHook(() =>
      useMessageActions({user, messages: history, handleSendPress: send}),
    );
    await act(async () => {
      await result.current.handleTryAgain(source);
    });
    expect(history).toEqual([answer, source]);
    expect(chatSessionStore.enterEditMode).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
