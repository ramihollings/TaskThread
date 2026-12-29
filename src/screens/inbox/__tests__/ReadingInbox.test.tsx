import React from 'react';
import {AppState} from 'react-native';
import {runInAction} from 'mobx';
import {act, render, fireEvent, waitFor} from '@testing-library/react-native';
import {interests} from '../../../services/interests/store';
import {inbox} from '../../../services/inbox/store';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';
import {mail} from '../../../services/mail';
import {readArticle} from '../../../services/reader';
import {documentStore} from '../../../store/DocumentStore';
import {AppNavigationShell} from '../../../navigation/AppNavigationShell';
import {InboxDetail} from '../InboxDetail';
import {ReadingInbox} from '../ReadingInbox';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: jest.fn()}),
}));
jest.mock('../../../services/mail', () => {
  const {observable} = jest.requireActual('mobx');
  return {
    mail: observable(
      {
        items: [],
        account: '',
        checkedAt: 0,
        load: jest.fn(),
        refresh: jest.fn(),
        reply: jest.fn(),
        get connected() {
          return !!this.account;
        },
      },
      {load: false, refresh: false, reply: false},
    ),
  };
});
jest.mock('../../../services/reader', () => ({readArticle: jest.fn()}));
jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: {
    loaded: true,
    error: null,
    resources: [{kind: 'document', id: 'secret', projectId: 'private'}],
  },
}));
jest.mock('../../../store/DocumentStore', () => ({
  documentStore: {
    loaded: true,
    documents: [],
    repository: {search: jest.fn(), read: jest.fn()},
  },
}));
const initial = AppState.currentState;
const url = 'https://read.example/forest';
const story = {
  title: 'Ferns',
  source: {name: 'Plants', url: url + '/rss'},
  summary: 'In the understory.',
  date: 1,
  url,
  image: '',
};
const navigate = jest.fn();
const mount = () =>
  render(
    <AppNavigationShell onNavigate={navigate} routeName="Activity">
      <ReadingInbox />
    </AppNavigationShell>,
  );
beforeEach(async () => {
  AppState.currentState = 'active';
  applyContentPolicy({hydrated: true, localOnly: false});
  await Promise.all([inbox.load(), interests.load()]);
  await interests.update({
    sources: [],
    stories: [],
    notes: [],
    saved: [],
    autoImages: false,
  });
  runInAction(() => {
    inbox.data = {copies: [], marks: {}, compact: false};
    mail.account = '';
    mail.items = [];
    mail.checkedAt = 0;
    documentStore.documents = [];
  });
  jest.mocked(mail.load).mockResolvedValue();
  jest.mocked(mail.reply).mockResolvedValue(true);
  jest.mocked(mail.refresh).mockResolvedValue(true);
  jest.spyOn(interests, 'refresh').mockResolvedValue(true);
  jest.mocked(readArticle).mockReset();
  jest.mocked(documentStore.repository.search).mockResolvedValue([]);
});
afterEach(() => {
  AppState.currentState = initial;
  jest.restoreAllMocks();
});

it('adds a link without fetching it, reads on demand and retains an offline copy', async () => {
  const view = mount();
  fireEvent.press(view.getByTestId('add-to-thread'));
  fireEvent.press(view.getByText('Link or text'));
  fireEvent.changeText(view.getByLabelText('Paste a link or text'), url);
  fireEvent.press(view.getByText('Preview'));
  expect(inbox.data.copies).toHaveLength(0);
  await act(async () => fireEvent.press(view.getByText('Add to inbox')));
  expect(navigate).toHaveBeenLastCalledWith('Activity', {
    section: 'inbox',
    notice: 'Added to your reading inbox',
  });
  fireEvent.press(await view.findByLabelText('Read read.example'));
  expect(readArticle).not.toHaveBeenCalled();
  jest.mocked(readArticle).mockResolvedValue({
    title: 'Forest walk',
    feed: 'https://read.example/feed',
    text: 'Follow the canopy.',
    readingMinutes: 1,
  });
  fireEvent.press(view.getByText('Read article'));
  const keep = await view.findByText('Keep offline');
  expect(interests.refresh).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Follow publication'));
  expect(await view.findByText('Following read.example')).toBeTruthy();
  expect(interests.refresh).toHaveBeenCalledWith({
    url: 'https://read.example/feed',
    name: 'read.example',
  });
  fireEvent.press(keep);
  expect(await view.findByText('Article text saved offline')).toBeTruthy();
  view.unmount();
  applyContentPolicy({hydrated: true, localOnly: true});
  const next = mount();
  fireEvent.press(next.getByText('Offline'));
  fireEvent.press(next.getByLabelText('Read Forest walk'));
  expect(next.getAllByText('Follow the canopy.').length).toBeGreaterThan(0);
  expect(next.queryByText('Open original')).toBeNull();
  expect(readArticle).toHaveBeenCalledTimes(1);
  expect(interests.data.notes).toEqual([]);
});

it('filters email newsletters and saves just a reviewed passage, with no mailbox changes', async () => {
  const sender = 'weekly@example.org';
  runInAction(() => {
    mail.account = 'my@example.org';
    mail.checkedAt = 3;
    mail.items = [
      {
        id: 'one',
        title: 'Wildlife weekly',
        sender,
        newsletter: true,
        text: 'A private line.\n\nBlue herons nest here.',
        date: 2,
      },
    ];
  });
  await interests.update({stories: [story], sources: [story.source]});
  const view = mount();
  const unread = view.getByRole('button', {name: '2 unread'});
  fireEvent.press(unread);
  expect(unread.props.accessibilityState.selected).toBe(true);
  expect(view.queryByText('Unread')).toBeNull();
  fireEvent.press(view.getByText('Newsletters'));
  expect(view.queryByText(story.title)).toBeNull();
  fireEvent.press(view.getByLabelText('Read Wildlife weekly'));
  await act(async () => fireEvent.press(view.getByText('Reply in mail app')));
  expect(mail.reply).toHaveBeenCalledWith({sender, title: 'Wildlife weekly'});
  fireEvent.press(view.getByText('Blue herons nest here.'));
  fireEvent.press(view.getByText('Clip to knot'));
  expect(interests.data.notes).toHaveLength(0);
  expect(view.queryByText(/A private line/)).toBeNull();
  fireEvent.changeText(view.getByLabelText('Thread'), '#wildlife');
  fireEvent.press(view.getByText('Save to #wildlife'));
  expect(await view.findByText('Saved to Notebook')).toBeTruthy();
  expect(interests.data.notes[0].text).toBe(
    'Wildlife weekly\n' + sender + '\nBlue herons nest here.\n#wildlife',
  );
  expect(inbox.data.copies).toHaveLength(0);
  expect(mail.refresh).not.toHaveBeenCalled();
  expect(interests.refresh).not.toHaveBeenCalled();
  act(() => {
    runInAction(() => {
      mail.items = [];
      mail.account = '';
    });
  });
  expect(view.queryByText('Wildlife weekly')).toBeNull();
  expect(inbox.mailMarks).toEqual({});
});

it('preserves pinned summaries through a refresh, archive and undo', async () => {
  await interests.update({stories: [story], sources: [story.source]});
  const view = mount();
  fireEvent.press(view.getByLabelText('Read later, Ferns'));
  await waitFor(() => expect(inbox.data.copies).toHaveLength(1));
  await act(async () => {
    await interests.update({stories: []});
  });
  fireEvent.press(view.getByText('Later'));
  fireEvent.press(view.getByLabelText('Archive Ferns'));
  expect(await view.findByText('Archived on this device')).toBeTruthy();
  expect(view.queryByText('Ferns')).toBeNull();
  fireEvent.press(view.getByText('Undo'));
  expect(await view.findByText('Ferns')).toBeTruthy();
});

it('searches only personal document passages and opens the matching page', async () => {
  const pdf = {
    kind: 'pdf' as const,
    createdAt: 1,
    size: 200,
    pageCount: 2,
    charCount: 50,
    chunkCount: 2,
    status: 'ready' as const,
  };
  documentStore.documents = [
    {...pdf, id: 'personal', title: 'Field guide'},
    {...pdf, id: 'secret', title: 'Project PDF'},
  ];
  jest.mocked(documentStore.repository.search).mockResolvedValue([
    {
      documentId: 'personal',
      title: 'Field guide',
      page: 2,
      text: 'Coastal wetlands',
      chunkId: 'p2',
    },
  ]);
  jest.mocked(documentStore.repository.read).mockResolvedValue({
    pages: [
      {page: 1, text: 'Intro'},
      {page: 2, text: 'Coastal wetlands'},
    ],
    chunks: [],
  });
  const view = mount();
  expect(view.queryByText('Project PDF')).toBeNull();
  fireEvent.changeText(view.getByTestId('inbox-search'), 'wetlands');
  fireEvent.press(await view.findByLabelText('Read Field guide'));
  expect(await view.findAllByText('2 / 2')).toHaveLength(2);
  expect(documentStore.repository.search).toHaveBeenCalledWith('wetlands', {
    limit: 4,
    documentIds: ['personal'],
  });
  fireEvent.press(view.getAllByText('Previous')[0]);
  expect(await view.findByText('Intro')).toBeTruthy();
  await waitFor(() => expect(inbox.marks['doc:personal']?.page).toBe(1));
});

it('browses a brief locally and filters filed stories after reopening', async () => {
  const stories = ['Ferns', 'Trees', 'Moss', 'Fungi'].map((title, date) => ({
    ...story,
    title,
    date,
    url: url + '/' + date,
  }));
  await interests.update({stories, sources: [story.source]});
  const view = mount();
  fireEvent.press(view.getByText('Your reading brief'));
  expect(view.queryByLabelText('Read Ferns')).toBeNull();
  fireEvent.press(view.getByText('Back to all reading'));
  fireEvent.press(view.getByLabelText('Read Ferns'));
  fireEvent.press(view.getByText('Reading options'));
  fireEvent.press(view.getByText('Add to folder'));
  fireEvent.changeText(view.getByLabelText('Folder name'), 'Botany');
  fireEvent.press(view.getByText('Save folder'));
  expect(await view.findByText('Filed in Botany')).toBeTruthy();
  view.unmount();
  const next = mount();
  fireEvent.press(next.getByText('Folders'));
  fireEvent.press(next.getByText('Botany'));
  expect(next.getByLabelText('Read Ferns')).toBeTruthy();
  expect(next.queryByLabelText('Read Trees')).toBeNull();
  expect(interests.refresh).not.toHaveBeenCalled();
});

it('gives an empty inbox one Add path for mail, files, feeds and connections', () => {
  const view = mount();
  expect(view.queryByText('Add')).toBeNull();
  fireEvent.press(view.getByTestId('add-to-thread'));
  for (const name of ['Feeds', 'File', 'Mail', 'Voice', 'Link or text'])
    expect(view.getByText(name)).toBeTruthy();
  expect(view.queryByText('Import a full document')).toBeNull();
  fireEvent.press(view.getByText('Connections'));
  expect(navigate).toHaveBeenLastCalledWith('Activity', {
    section: 'connections',
  });
  expect(view.queryByText('Add to inbox')).toBeNull();
  fireEvent.press(view.getByTestId('add-to-thread'));
  fireEvent.press(view.getByTestId('add-mail'));
  expect(navigate).toHaveBeenLastCalledWith('Activity', {section: 'email'});
  expect(mail.refresh).not.toHaveBeenCalled();
  expect(view.queryByTestId('add-mail')).toBeNull();
});

it('keeps one feed list and one saved story across publishers and reading options', async () => {
  const other = {
    ...story,
    source: {name: 'Wildlife', url: 'https://example.com/rss'},
    title: 'Owls',
    url: 'https://example.com/owls',
    date: 2,
  };
  await interests.update({
    stories: [story, other],
    sources: [story.source, other.source],
    updated: Date.now(),
  });
  const view = mount();
  fireEvent.press(view.getByText('RSS'));
  fireEvent.press(view.getByText('Plants'));
  expect(view.queryByText('Owls')).toBeNull();
  fireEvent.press(view.getByLabelText('Read Ferns'));
  expect(view.queryByText('Keep story in Notebook')).toBeNull();
  fireEvent.press(view.getByText('Reading options'));
  fireEvent.press(view.getByText('Keep story in Notebook'));
  await waitFor(() => expect(interests.data.saved).toHaveLength(1));
  view.unmount();
  const again = mount();
  fireEvent.press(again.getByText('RSS'));
  fireEvent.press(again.getByText('Saved'));
  expect(again.getByText('Ferns')).toBeTruthy();
  expect(again.queryByText('Owls')).toBeNull();
  expect(interests.refresh).not.toHaveBeenCalled();
});

it('can add one knot straight from the dock preview without creating an inbox copy', async () => {
  const view = mount();
  fireEvent.press(view.getByTestId('add-to-thread'));
  fireEvent.press(view.getByTestId('add-link'));
  fireEvent.changeText(
    view.getByLabelText('Paste a link or text'),
    'Maple leaf #trees',
  );
  fireEvent.press(view.getByText('Preview'));
  fireEvent.press(view.getByText('Review knot'));
  expect(interests.data.notes).toHaveLength(0);
  fireEvent.press(view.getByText('Save to #trees'));
  await waitFor(() => expect(interests.data.notes).toHaveLength(1));
  expect(inbox.data.copies).toHaveLength(0);
  expect(navigate).toHaveBeenLastCalledWith('Workspace', {
    section: 'notebook',
    reviewId: interests.data.notes[0].id,
  });
});

it('focuses a search result by original position, keeps clipping private, and returns to the same passage', async () => {
  const item = {
    id: 'local:coast',
    title: 'Shorebirds',
    kind: 'File' as const,
    date: 3,
    local: true,
    source: 'On this device',
    text: 'Dune grass.\nA heron.\nIncoming tide.\nA heron.\nSandpipers.',
  };
  const page = render(
    <InboxDetail item={item} syncs={false} close={jest.fn()} />,
  );
  fireEvent.press(page.getByLabelText('Find in text'));
  const search = page.getByLabelText('Search passages');
  fireEvent.changeText(search, 'penguins');
  expect(page.getByLabelText('Focus reading')).toBeDisabled();
  fireEvent.changeText(search, 'heron');
  fireEvent.press(page.getAllByLabelText('A heron.')[1]);
  fireEvent.press(page.getByText('Focus here'));
  expect(page.getByText('Passage 4 of 5')).toBeTruthy();
  expect(page.queryByText('Reading options')).toBeNull();
  expect(page.queryByText('Remove local copy')).toBeNull();
  expect(page.queryByText('Incoming tide.')).toBeNull();
  fireEvent.press(page.getByLabelText('Next passage'));
  expect(page.getByLabelText('Next passage')).toBeDisabled();
  expect(page.getByText('Sandpipers.')).toBeTruthy();
  fireEvent.press(page.getByLabelText('Previous passage'));
  fireEvent.press(page.getByText('A heron.'));
  fireEvent.press(page.getByText('Clip to knot'));
  expect(page.queryByText(/Sandpipers/)).toBeNull();
  expect(interests.data.notes).toEqual([]);
  fireEvent.press(page.getByText('Back to reading'));
  expect(page.getByText('Passage 4 of 5')).toBeTruthy();
  fireEvent.press(page.getByLabelText('Exit focus'));
  expect(page.getByText('Reading options')).toBeTruthy();
  fireEvent.press(page.getByLabelText('Focus reading'));
  expect(page.getByLabelText('Previous passage')).toBeDisabled();
  expect(page.getByText('Dune grass.')).toBeTruthy();
  expect(readArticle).not.toHaveBeenCalled();
  page.rerender(
    <InboxDetail
      item={{...item, text: 'Short copy.'}}
      syncs={false}
      close={jest.fn()}
    />,
  );
  expect(page.queryByLabelText('Focus reading')).toBeNull();
  expect(page.getByText('Reading options')).toBeTruthy();
});
