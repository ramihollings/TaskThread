import {assistantChoice} from '../assistantChoice';
import {ModelOrigin, type Model} from '../../utils/types';
const local = {
  id: 'phone',
  isDownloaded: true,
  origin: ModelOrigin.LOCAL,
} as Model;
const second = {...local, id: 'newer'};
const cloud = {id: 'cloud', origin: ModelOrigin.REMOTE} as Model;
const choices = [cloud, local, second];
it('starts locally without an explicit provider choice', () => {
  expect(assistantChoice(choices, {cloudAllowed: true})).toBe(local);
  expect(assistantChoice([cloud], {cloudAllowed: true})).toBeUndefined();
});
it('honors a saved provider only when cloud use is allowed', () => {
  expect(
    assistantChoice(choices, {preferred: 'cloud', cloudAllowed: true}),
  ).toBe(cloud);
  expect(
    assistantChoice(choices, {preferred: 'cloud', cloudAllowed: false}),
  ).toBe(local);
});
it('prefers the saved assistant, profile, then recent safe download', () => {
  expect(
    assistantChoice(choices, {
      preferred: 'newer',
      profile: 'phone',
      cloudAllowed: false,
    }),
  ).toBe(second);
  expect(
    assistantChoice(choices, {
      profile: 'newer',
      recent: 'phone',
      cloudAllowed: false,
    }),
  ).toBe(second);
  expect(
    assistantChoice(choices, {
      interrupted: 'phone',
      recent: 'phone',
      cloudAllowed: false,
    }),
  ).toBe(second);
  expect(
    assistantChoice([local], {interrupted: 'phone', cloudAllowed: false}),
  ).toBeUndefined();
});
