import {getOnboardingModelOptions} from '../recommendations';
import {Model, ModelOrigin, ModelType} from '../../../utils/types';
const model = (
  id: string,
  size: number,
  purposes: string[] = ['chat'],
): Model =>
  ({
    id,
    size,
    isRulePreset: true,
    origin: ModelOrigin.HF,
    catalog: {rulesVersion: 'v1', purposes},
  }) as Model;
it('uses only device-filtered catalog targets, excludes remote/projector/drafts and ranks topic then size', () => {
  const models = [
    model('chat', 1),
    model('coding-large', 3, ['coding']),
    model('coding-small', 2, ['coding']),
    {...model('proj', 1), modelType: ModelType.PROJECTION},
    {...model('draft', 1), modelType: ModelType.DRAFT},
    {...model('remote', 1), origin: ModelOrigin.REMOTE},
    {...model('custom', 1), isRulePreset: false},
  ];
  const choices = getOnboardingModelOptions(models, 'coding');
  expect(choices.map(choice => choice.model.id)).toEqual([
    'coding-small',
    'coding-large',
    'chat',
  ]);
  expect(
    choices.filter(choice => choice.recommended).map(choice => choice.model.id),
  ).toEqual(['coding-small']);
});
it('does not substitute hardcoded legacy models while the catalog is unavailable', () => {
  expect(getOnboardingModelOptions([], null)).toEqual([]);
});
