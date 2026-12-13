import {renderHook, waitFor} from '@testing-library/react-native';
import {modelStore} from '../../store';
import {useAssistant} from '../useAssistant';
import {ModelOrigin} from '../../utils/types';
jest.mock('../../store', () => ({
  modelStore: {
    availableModels: [],
    recoveryReady: true,
    selectModel: jest.fn(),
  },
  chatSessionStore: {isGenerating: false, isPreparing: false},
}));
jest.mock('../../services/privacy/contentPolicy', () => ({
  isContentNetworkAllowed: () => true,
}));
const phone = {id: 'phone', origin: ModelOrigin.LOCAL, isDownloaded: true};
const remote = {id: 'remote', origin: ModelOrigin.REMOTE};
beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(modelStore, {
    availableModels: [phone, remote],
    engine: undefined,
    preferredChatModelId: 'remote',
    isContextLoading: false,
  });
});
it('restores the chosen provider once across two visible consumers', async () => {
  const {rerender} = renderHook(
    (enabled: boolean) => {
      useAssistant(enabled);
      useAssistant(enabled);
    },
    {initialProps: false},
  );
  expect(modelStore.selectModel).not.toHaveBeenCalled();
  rerender(true);
  await waitFor(() =>
    expect(modelStore.selectModel).toHaveBeenCalledWith(remote),
  );
  expect(modelStore.selectModel).toHaveBeenCalledTimes(1);
});
it('keeps voice local even when cloud is preferred', async () => {
  renderHook(() => useAssistant(true, undefined, true));
  await waitFor(() =>
    expect(modelStore.selectModel).toHaveBeenCalledWith(phone),
  );
});
it('does not interrupt a running connection when styles change', () => {
  Object.assign(modelStore, {engine: {}});
  renderHook(() => useAssistant(true, 'phone'));
  expect(modelStore.selectModel).not.toHaveBeenCalled();
});
