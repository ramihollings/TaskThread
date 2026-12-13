import {useEffect} from 'react';
import {modelStore, chatSessionStore} from '../store';
import {assistantChoice} from '../services/assistantChoice';
import {isContentNetworkAllowed} from '../services/privacy/contentPolicy';
import {ModelOrigin} from '../utils/types';

// Called from observed surfaces, only when an assistant is actually needed.
let preparing: Promise<void> | undefined;
export function useAssistant(
  enabled: boolean,
  profile?: string,
  localOnly = false,
) {
  const choice =
    enabled && !modelStore.engine && !modelStore.isContextLoading
      ? assistantChoice(modelStore.availableModels ?? [], {
          preferred: modelStore.preferredChatModelId,
          profile,
          recent: modelStore.lastUsedModelId,
          interrupted: modelStore.interruptedModelId,
          cloudAllowed: !localOnly && isContentNetworkAllowed(),
        })
      : undefined;
  const id = choice?.id;
  const ready = modelStore.recoveryReady;
  useEffect(() => {
    if (
      !id ||
      ready === false ||
      preparing ||
      modelStore.engine ||
      modelStore.benchmarkActive ||
      modelStore.isContextLoading ||
      modelStore.modelLoadError ||
      chatSessionStore.isGenerating ||
      chatSessionStore.isPreparing
    )
      return;
    const model = modelStore.availableModels.find(m => m.id === id);
    if (
      !model ||
      (model.origin === ModelOrigin.REMOTE &&
        (localOnly || !isContentNetworkAllowed()))
    )
      return;
    preparing = Promise.resolve(modelStore.selectModel(model))
      .catch(() => undefined)
      .finally(() => {
        preparing = undefined;
      });
  }, [id, ready, localOnly]);
}
