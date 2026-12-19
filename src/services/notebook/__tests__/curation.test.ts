import {knotFingerprint, suggestedTopic} from '../curation';

it('suggests a local topic without replacing an explicit thread or classifying a URL', () => {
  expect(suggestedTopic('Typography in a design system')).toBe('#design');
  expect(suggestedTopic('#research Typography')).toBeUndefined();
  expect(suggestedTopic('https://example.org/design')).toBeUndefined();
});
it('spots retagged clips while preserving distinct excerpts and meaningful queries', () => {
  const key = knotFingerprint(
    '  Dark   sky\nhttps://test.example/mars?utm_source=news  #space',
  );
  expect(key).toBe(
    knotFingerprint('Dark sky https://test.example/mars #night'),
  );
  expect(key).not.toBe(
    knotFingerprint('Dark sky https://test.example/mars?id=4'),
  );
  expect(key).not.toBe(knotFingerprint('Red sky https://test.example/mars'));
});
