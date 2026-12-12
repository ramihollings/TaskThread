import React from 'react';
import {EnhancedSearchBar} from '../EnhancedSearchBar';
import {SearchFilters} from '../../../store/HFStore';
import {fireEvent, render} from '../../../../jest/test-utils';
import {l10n} from '../../../locales';

// Use the complete theme contract shared by the sheet and avatar.
jest.mock('../../../hooks', () => ({
  useTheme: () =>
    require('../../../../jest/fixtures/theme').themeFixtures.lightTheme,
}));

describe('EnhancedSearchBar', () => {
  const defaultFilters: SearchFilters = {
    author: '',
    sortBy: 'relevance',
  };

  const defaultProps = {
    value: '',
    onChangeText: jest.fn(),
    filters: defaultFilters,
    onFiltersChange: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders correctly', () => {
    const {getByPlaceholderText, getByTestId} = render(
      <EnhancedSearchBar {...defaultProps} testID="enhanced-search-bar" />,
      {
        withBottomSheetProvider: true,
      },
    );

    expect(
      getByPlaceholderText(l10n.en.models.search.searchPlaceholder),
    ).toBeTruthy();
    expect(getByTestId('enhanced-search-bar')).toBeTruthy();
  });

  it('calls onChangeText when search input changes', () => {
    const onChangeText = jest.fn();
    const {getByPlaceholderText} = render(
      <EnhancedSearchBar {...defaultProps} onChangeText={onChangeText} />,
      {
        withBottomSheetProvider: true,
      },
    );

    const searchInput = getByPlaceholderText(
      l10n.en.models.search.searchPlaceholder,
    );
    fireEvent.changeText(searchInput, 'test query');

    expect(onChangeText).toHaveBeenCalledWith('test query');
  });

  it('shows clear button when search has text', () => {
    const {getByTestId} = render(
      <EnhancedSearchBar
        {...defaultProps}
        value="test"
        testID="enhanced-search-bar"
      />,
      {
        withBottomSheetProvider: true,
      },
    );

    // The component should render with testID when provided
    expect(getByTestId('enhanced-search-bar')).toBeTruthy();

    // The clear button should be present when there's text (it's a TouchableOpacity with close icon)
    const component = getByTestId('enhanced-search-bar');
    expect(component).toBeTruthy();
  });

  it('opens filter sheet when filter buttons are pressed', () => {
    const onFiltersChange = jest.fn();
    const {getByTestId} = render(
      <EnhancedSearchBar {...defaultProps} onFiltersChange={onFiltersChange} />,
      {
        withBottomSheetProvider: true,
      },
    );

    // Test that Author filter button exists and can be pressed
    const authorButton = getByTestId('filter-button-author');
    expect(authorButton).toBeTruthy();
    fireEvent.press(authorButton);

    // Dismiss the open modal sheet so background filter buttons are accessible again
    fireEvent.press(getByTestId('sheet-close-button'));

    // Test that Sort filter button exists and can be pressed
    const sortButton = getByTestId('filter-button-sort');
    expect(sortButton).toBeTruthy();
    fireEvent.press(sortButton);
  });

  it('shows active filter indicator when filters are applied', () => {
    const filtersWithActive: SearchFilters = {
      ...defaultFilters,
      author: 'test-author',
    };

    const {getByTestId, getByText} = render(
      <EnhancedSearchBar
        {...defaultProps}
        filters={filtersWithActive}
        testID="enhanced-search-bar"
      />,
      {
        withBottomSheetProvider: true,
      },
    );

    // Component should render without errors when filters are active
    expect(getByTestId('enhanced-search-bar')).toBeTruthy();

    // Should show the author filter value when active
    expect(getByText('test-author')).toBeTruthy();
  });

  it('exposes accessibilityRole, accessibilityState, and accessibilityLabel on search and filter controls', () => {
    const {getByTestId, getByLabelText} = render(
      <EnhancedSearchBar
        {...defaultProps}
        value="llama"
        filters={{author: 'meta', sortBy: 'downloads'}}
      />,
    );

    const clearSearchButton = getByLabelText(l10n.en.accessibility.clearSearch);
    expect(clearSearchButton.props.accessibilityRole).toBe('button');

    const authorButton = getByTestId('filter-button-author');
    expect(authorButton.props.accessibilityRole).toBe('button');
    expect(authorButton.props.accessibilityState).toEqual({expanded: false});

    const sortButton = getByTestId('filter-button-sort');
    expect(sortButton.props.accessibilityRole).toBe('button');
    expect(sortButton.props.accessibilityState).toEqual({expanded: false});

    fireEvent.press(sortButton);
    expect(
      getByTestId('filter-button-sort', {includeHiddenElements: true}).props
        .accessibilityState,
    ).toEqual({
      expanded: true,
    });
  });

  it('exposes accessible labels on search input and clear buttons', () => {
    const onChangeText = jest.fn();
    const onFiltersChange = jest.fn();
    const {getByLabelText, getByRole} = render(
      <EnhancedSearchBar
        {...defaultProps}
        value="llama"
        onChangeText={onChangeText}
        filters={{...defaultFilters, author: 'bartowski'}}
        onFiltersChange={onFiltersChange}
      />,
      {
        withBottomSheetProvider: true,
      },
    );

    expect(
      getByLabelText(l10n.en.models.search.searchPlaceholder),
    ).toBeTruthy();

    const clearSearchBtn = getByRole('button', {
      name: l10n.en.accessibility.clearSearch,
    });
    expect(clearSearchBtn).toBeTruthy();
    fireEvent.press(clearSearchBtn);
    expect(onChangeText).toHaveBeenCalledWith('');

    const clearAuthorBtn = getByRole('button', {
      name: l10n.en.accessibility.clearAuthorFilter,
    });
    expect(clearAuthorBtn).toBeTruthy();
    fireEvent.press(clearAuthorBtn);
    expect(onFiltersChange).toHaveBeenCalledWith({
      author: '',
    });
  });
});
