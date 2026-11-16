import type {Model} from '../../utils/types';
import {ModelOrigin, ModelType} from '../../utils/types';
import type {TopicKey} from '../../store/onboarding/types';

export type Recommendation = {
  model: Model;
  recommended: boolean;
  label: string;
  reason: string;
};
const purposeForTopic: Record<TopicKey, string> = {
  coding: 'coding',
  creative_writing: 'writing',
  education: 'learning',
  roleplay: 'writing',
  smartchat: 'chat',
  else: 'chat',
};

// The Library and onboarding consume the same device-filtered catalog. No
// hidden static model list can recommend a larger model on a low-memory phone.
export function getOnboardingModelOptions(
  models: Model[],
  topic: TopicKey | null,
): Recommendation[] {
  const purpose = purposeForTopic[topic || 'else'];
  const candidates = models.filter(
    model =>
      model.isRulePreset &&
      model.origin !== ModelOrigin.REMOTE &&
      model.modelType !== ModelType.PROJECTION &&
      model.modelType !== ModelType.DRAFT,
  );
  const ranked = candidates.slice().sort((a, b) => {
    const purposeDifference =
      Number(Boolean(b.catalog?.purposes?.includes(purpose))) -
      Number(Boolean(a.catalog?.purposes?.includes(purpose)));
    if (purposeDifference) {
      return purposeDifference;
    }
    return a.size - b.size || a.id.localeCompare(b.id);
  });
  const choices = ranked.slice(0, 3);
  return choices.map((model, index) => ({
    model,
    recommended: index === 0,
    label:
      index === 0
        ? 'Start here'
        : index === 1
          ? 'Another perspective'
          : 'More room to explore',
    reason: `${model.catalog?.purposes?.join(' · ') || 'General assistance'} · ${model.catalog?.languages?.join(', ') || 'See model card for languages'}`,
  }));
}
