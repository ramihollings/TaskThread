import React from 'react';
import {fireEvent, render as baseRender} from '../../../../jest/test-utils';

import {TutorialHost} from '../TutorialHost';
import {tutorialStore} from '../tutorialStore';
import {ROUTES} from '../../../utils/navigationConstants';

const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actualNav = jest.requireActual('@react-navigation/native');
  return {
    ...actualNav,
    useNavigation: () => ({
      navigate: mockNavigate,
      goBack: jest.fn(),
      setOptions: jest.fn(),
      addListener: jest.fn((_evt: string, _cb: any) => ({remove: jest.fn()})),
    }),
  };
});

const render = (ui: React.ReactElement) => baseRender(ui, {});

describe('TutorialHost', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // The host is suppressed in E2E runs, and jest/setup.ts defaults
    // __E2E__ to true — override it here, per the setup file's own note.
    (global as any).__E2E__ = false;
    tutorialStore.resetTutorial();
  });

  afterEach(() => {
    (global as any).__E2E__ = true;
  });

  it('renders nothing once dismissed', () => {
    tutorialStore.dismissTutorial();
    const {queryByTestId} = render(<TutorialHost />);
    expect(queryByTestId('tutorial-card')).toBeNull();
  });

  it('shows the first step with a visible Skip', () => {
    const {getByTestId, getByText} = render(<TutorialHost />);
    expect(getByTestId('tutorial-card')).toBeTruthy();
    expect(getByText('Say hello')).toBeTruthy();
    expect(getByText('Step 1 of 6')).toBeTruthy();
    expect(getByTestId('tutorial-skip')).toBeTruthy();
  });

  it('Skip dismisses the tutorial and it never re-appears', () => {
    const {getByTestId, queryByTestId} = render(<TutorialHost />);
    fireEvent.press(getByTestId('tutorial-skip'));
    expect(tutorialStore.hasDismissedTutorial).toBe(true);
    expect(queryByTestId('tutorial-card')).toBeNull();
  });

  it('Next advances through the steps', () => {
    const {getByTestId, getByText} = render(<TutorialHost />);
    fireEvent.press(getByTestId('tutorial-next'));
    expect(getByText('One Thread, many ways to think')).toBeTruthy();
    expect(getByText('Step 2 of 6')).toBeTruthy();
  });

  it('the last step opens the Knowledge Base at getting-started and dismisses', () => {
    const {getByTestId, getByText} = render(<TutorialHost />);
    for (let i = 0; i < 5; i++) {
      fireEvent.press(getByTestId('tutorial-next'));
    }
    expect(getByText('Stuck? Help is in the app')).toBeTruthy();
    expect(getByText('Step 6 of 6')).toBeTruthy();
    fireEvent.press(getByTestId('tutorial-open-help'));
    expect(mockNavigate).toHaveBeenCalledWith(ROUTES.KNOWLEDGE_BASE, {
      articleId: 'getting-started',
    });
    expect(tutorialStore.hasDismissedTutorial).toBe(true);
  });
});
