import {
  actionSuggestions,
  offsetSegments,
  validateReview,
  exportMeetingText,
} from '../review';
it('carries real segment times across three minute chunks without inventing speakers', () => {
  expect(
    offsetSegments(
      [{text: 'Next thought', startMs: 1200, endMs: 2400}],
      1,
      181900,
    ),
  ).toEqual([
    {text: 'Next thought', startMs: 181200, endMs: 181900, audioIndex: 1},
  ]);
});
it('rejects invalid persisted timing and bookmarks', () => {
  expect(() =>
    validateReview(
      {
        segments: [{text: 'x', startMs: 3, endMs: 2, audioIndex: 0}],
        bookmarks: [],
        edited: false,
      },
      100,
    ),
  ).toThrow();
  expect(() =>
    validateReview(
      {
        segments: [],
        bookmarks: [{id: 'b', positionMs: 101, label: 'x'}],
        edited: false,
      },
      100,
    ),
  ).toThrow();
});
it('only offers explicit action section bullets, never inventing dates', () => {
  expect(
    actionSuggestions(
      '# Summary\n- Context\n## Action items\n- Send the draft to Morgan\n- No action items agreed\n## Decisions\n- Discuss later',
    ),
  ).toEqual(['Send the draft to Morgan']);
  expect(actionSuggestions('We talked about next week.')).toEqual([]);
});
it('labels timing from an edited transcript honestly in exports', () => {
  const text = exportMeetingText('Meeting', 'corrected', '', {
    segments: [{audioIndex: 0, text: 'original', startMs: 1000, endMs: 2000}],
    bookmarks: [],
    edited: true,
  });
  expect(text).toContain('text edited since transcription');
  expect(text).toContain('[0:01] original');
  expect(text).toContain('corrected');
});
