import React from 'react';
import {fireEvent, render} from '../../../../jest/test-utils';
import {PatternsScreen} from '../PatternsScreen';
import {patternStore, type Pattern} from '../../../store';

jest.mock('../../../store/PatternStore', () => ({
  patternStore: require('../../../../__mocks__/stores/patternStore')
    .mockPatternStore,
}));

const patterns: Pattern[] = [
  {
    id: 'draft',
    name: 'Draft a clear reply',
    description: 'Turn notes into a reply.',
    category: 'Writing',
    isFree: true,
    systemPrompt: '',
    userTemplate: '{{input}}',
    suggestedTalents: [],
  },
  {
    id: 'research',
    name: 'Research a topic',
    description: 'Find useful sources.',
    category: 'Research',
    isFree: false,
    systemPrompt: '',
    userTemplate: '{{input}}',
    suggestedTalents: ['web_search'],
  },
];

const renderScreen = () =>
  render(<PatternsScreen />, {
    withBottomSheetProvider: true,
    withNavigation: true,
  });

describe('PatternsScreen task browsing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(patternStore, {
      categories: ['Writing', 'Research'],
      favoriteIds: ['draft'],
    });
    (patternStore.search as jest.Mock).mockImplementation(query =>
      patterns.filter(pattern =>
        `${pattern.name} ${pattern.description}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    );
    (patternStore.isFavorite as jest.Mock).mockImplementation(id =>
      patternStore.favoriteIds.includes(id),
    );
  });

  it('combines a text search with a category and can recover from no results', () => {
    const {getByTestId, queryByText, getByText} = renderScreen();
    fireEvent.changeText(getByTestId('patterns-search'), 'reply');
    expect(getByText('Draft a clear reply')).toBeTruthy();
    expect(queryByText('Research a topic')).toBeNull();
    fireEvent.press(getByTestId('pattern-filter-Research'));
    expect(queryByText('Draft a clear reply')).toBeNull();
    fireEvent.changeText(getByTestId('patterns-search'), '');
    expect(getByText('Research a topic')).toBeTruthy();
  });

  it('opens a task with the existing model, attachment and run controls', () => {
    const {getByTestId, getByText} = renderScreen();
    fireEvent.press(getByTestId('pattern-card-draft'));
    expect(getByTestId('pattern-input')).toBeTruthy();
    expect(getByTestId('pattern-attach-button')).toBeTruthy();
    expect(getByTestId('pattern-run-button')).toBeTruthy();
    expect(getByText('Use with Task Thread')).toBeTruthy();
  });

  it('shows saved tasks in Favorites without changing Pro access', () => {
    const {getByTestId, getByText, queryByText} = renderScreen();
    fireEvent.press(getByTestId('pattern-filter-favorites'));
    expect(getByText('Draft a clear reply')).toBeTruthy();
    expect(queryByText('Research a topic')).toBeNull();
    fireEvent.press(getByTestId('pattern-filter-all'));
    fireEvent.press(getByTestId('pattern-card-research'));
    expect(getByTestId('pattern-go-pro-button')).toBeTruthy();
  });
});
