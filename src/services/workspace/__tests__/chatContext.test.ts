import {ChatContextDraft} from '../chatContext';

it('does not carry an unsent document across a navigation revision', () => {
  const draft = new ChatContextDraft();
  draft.setDocuments(1, ['private-document']);
  expect(draft.selectedDocuments(1, [])).toEqual(['private-document']);
  expect(draft.selectedDocuments(2, [])).toEqual([]);
});

it('uses newest persisted selection and lets an empty draft clear it', () => {
  const draft = new ChatContextDraft();
  const messages = [
    {metadata: {workspaceDocumentIds: ['new']}},
    {metadata: {workspaceDocumentIds: ['old']}},
  ];
  expect(draft.selectedDocuments(3, messages)).toEqual(['new']);
  draft.setDocuments(3, []);
  expect(draft.selectedDocuments(3, messages)).toEqual([]);
});
