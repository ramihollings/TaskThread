import React from 'react';
import {fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {DocumentsScreen} from '../DocumentsScreen';
import {openWorkspaceChat} from '../../../services/workspace/openWorkspaceChat';
import type {DocumentStore} from '../../../store/DocumentStore';

const mockNavigate = jest.fn();
let mockParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
  useRoute: () => ({params: mockParams}),
}));
jest.mock('../../../components/ThreadAvatar', () => ({
  ThreadAvatar: () => null,
}));
jest.mock('../../../components/ProjectPicker', () => ({
  ProjectPicker: () => null,
}));
jest.mock('../../../services/workspace/openWorkspaceChat', () => ({
  openWorkspaceChat: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: {
    load: jest.fn().mockResolvedValue(undefined),
    projectForResource: () => undefined,
    unlinkResource: jest.fn().mockResolvedValue(undefined),
  },
}));
const document = {
  id: 'doc-one',
  title: 'Product brief.pdf',
  kind: 'pdf',
  pageCount: 2,
  size: 1200,
  chunkCount: 2,
  status: 'ready',
};
function fixture(overrides: Record<string, unknown> = {}) {
  return {
    documents: [document],
    isImporting: false,
    load: jest.fn().mockResolvedValue(undefined),
    cancelImport: jest.fn(),
    search: jest.fn().mockResolvedValue([]),
    read: jest.fn().mockResolvedValue({
      pages: [
        {page: 1, text: 'First source page.'},
        {page: 2, text: 'Second source page.'},
      ],
      chunks: [],
    }),
    ...overrides,
  } as unknown as DocumentStore;
}
beforeEach(() => {
  mockParams = {};
  jest.clearAllMocks();
});
it('opens a citation at its exact PDF page and allows paging without losing provenance', async () => {
  mockParams = {documentId: 'doc-one', page: 2};
  const screen = render(<DocumentsScreen store={fixture()} />);
  await waitFor(() =>
    expect(screen.getByText('Second source page.')).toBeTruthy(),
  );
  expect(screen.getByText('Source text · page 2')).toBeTruthy();
  fireEvent.press(screen.getByText('Previous page'));
  expect(screen.getByText('First source page.')).toBeTruthy();
});
it('opens only a reviewed draft with explicit document scope when Ask Thread is chosen', async () => {
  mockParams = {documentId: 'doc-one'};
  const screen = render(<DocumentsScreen store={fixture()} />);
  fireEvent.press(screen.getByText('Ask Thread'));
  await waitFor(() =>
    expect(openWorkspaceChat).toHaveBeenCalledWith(
      {
        documentIds: ['doc-one'],
        projectId: null,
        prompt: 'Give me an overview of the selected document’s excerpts.',
      },
      expect.any(Function),
    ),
  );
});
it('reports missing evidence honestly after a local text search', async () => {
  const store = fixture();
  const screen = render(<DocumentsScreen store={store} />);
  fireEvent.changeText(
    screen.getByLabelText('Search words in your documents'),
    'unrelated topic',
  );
  fireEvent.press(screen.getByText('Search text'));
  await waitFor(() =>
    expect(screen.getByText('No matching excerpts')).toBeTruthy(),
  );
  expect(store.search).toHaveBeenCalledWith('unrelated topic');
});
it('shows an OCR-needed explanation for scans and disables asking without text', async () => {
  mockParams = {documentId: 'doc-one'};
  const screen = render(
    <DocumentsScreen
      store={fixture({documents: [{...document, status: 'no-text'}]})}
    />,
  );
  expect(screen.getByText(/OCR is not included yet/)).toBeTruthy();
  fireEvent.press(screen.getByText('Ask Thread'));
  expect(openWorkspaceChat).not.toHaveBeenCalled();
});
