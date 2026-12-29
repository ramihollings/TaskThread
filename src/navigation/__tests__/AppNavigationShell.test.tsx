import React from 'react';
import {Text, Keyboard, Dimensions, StyleSheet} from 'react-native';
import {act, fireEvent, render} from '@testing-library/react-native';
import {runInAction} from 'mobx';
import {TabScroll} from '../TabScroll';
import {AppNavigationShell} from '../AppNavigationShell';
import {privacyStore} from '../../store/PrivacyStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {chatSessionStore} from '../../store';

const originalWindow = Dimensions.get('window');

describe('persistent workspace navigation', () => {
  beforeEach(() => {
    jest
      .spyOn(Keyboard, 'addListener')
      .mockReturnValue({remove: jest.fn()} as unknown as ReturnType<
        typeof Keyboard.addListener
      >);
    runInAction(() => {
      threadHubStore.pendingActions = [];
      threadHubStore.busy = false;
      (chatSessionStore as any).isGenerating = false;
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    runInAction(() => {
      threadHubStore.pendingActions = [];
      threadHubStore.busy = false;
      (chatSessionStore as any).isGenerating = false;
    });
    act(() => Dimensions.set({window: originalWindow}));
  });

  it('selects the parent destination for a detail route and preserves content', () => {
    const navigate = jest.fn();
    const view = render(
      <AppNavigationShell routeName="RoutineEdit" onNavigate={navigate}>
        <Text>Routine editor</Text>
      </AppNavigationShell>,
    );
    expect(view.getByText('Routine editor')).toBeTruthy();
    expect(
      view.getByTestId('destination-Explore').props.accessibilityState.selected,
    ).toBe(true);
    expect(
      view.getByTestId('destination-Thread').props.accessibilityState.selected,
    ).toBe(false);
    fireEvent.press(view.getByTestId('destination-Explore'));
    expect(navigate).toHaveBeenCalledWith('Explore');
    fireEvent.press(view.getByTestId('destination-Activity'));
    expect(navigate).toHaveBeenCalledWith('Activity');
  });

  it('moves the stronger label weight with the selected destination', () => {
    const shell = (routeName: string) => (
      <AppNavigationShell routeName={routeName} onNavigate={jest.fn()}>
        <Text>Content</Text>
      </AppNavigationShell>
    );
    const view = render(shell('Thread'));
    expect(view.getByText('Home')).toHaveStyle({fontWeight: '600'});
    expect(view.getByText('Inbox')).toHaveStyle({fontWeight: '500'});
    view.rerender(shell('Activity'));
    expect(view.getByText('Home')).toHaveStyle({fontWeight: '500'});
    expect(view.getByText('Inbox')).toHaveStyle({fontWeight: '600'});
  });

  it('returns to the controls on reselect without unmounting the current tab', () => {
    const navigate = jest.fn();
    const scrollTo = jest.fn();
    const Tab = () => {
      const refs = React.useContext(TabScroll);
      React.useImperativeHandle(refs?.get('Thread'), () => ({scrollTo}) as any);
      return <Text>Unsent draft</Text>;
    };
    const view = render(
      <AppNavigationShell routeName="Thread" onNavigate={navigate}>
        <Tab />
      </AppNavigationShell>,
    );
    fireEvent.press(view.getByTestId('destination-Thread'));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({y: 0}));
    expect(navigate).not.toHaveBeenCalled();
    expect(view.getByText('Unsent draft')).toBeTruthy();
  });

  it('dismisses the keyboard when changing destinations', () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const navigate = jest.fn();
    const view = render(
      <AppNavigationShell routeName="Chat" onNavigate={navigate}>
        <Text>Chat</Text>
      </AppNavigationShell>,
    );
    fireEvent.press(view.getByTestId('destination-Workspace'));
    expect(dismiss).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('Workspace');
  });
  it('uses a rail on a wide screen and returns to tabs on a narrow screen', () => {
    act(() =>
      Dimensions.set({
        window: {
          width: 1000,
          height: 800,
          scale: 1,
          fontScale: 1,
        },
      }),
    );
    const view = render(
      <AppNavigationShell routeName="Thread" onNavigate={jest.fn()}>
        <Text>Home</Text>
      </AppNavigationShell>,
    );
    expect(view.getByTestId('workspace-navigation-rail')).toBeTruthy();
    expect(view.getAllByTestId('add-to-thread')).toHaveLength(1);
    expect(view.queryByTestId('workspace-navigation-bar')).toBeNull();
    act(() =>
      Dimensions.set({
        window: {
          width: 320,
          height: 640,
          scale: 1,
          fontScale: 2,
        },
      }),
    );
    view.rerender(
      <AppNavigationShell routeName="Thread" onNavigate={jest.fn()}>
        <Text>Home</Text>
      </AppNavigationShell>,
    );
    expect(view.getByTestId('workspace-navigation-bar')).toBeTruthy();
    expect(view.getAllByRole('tab')).toHaveLength(4);
  });

  it('gives the keyboard the phone navigation space while retaining the active screen', () => {
    const listeners: Record<string, () => void> = {};
    jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((event, listener) => {
        listeners[event] = listener as () => void;
        return {remove: jest.fn()} as unknown as ReturnType<
          typeof Keyboard.addListener
        >;
      });
    const view = render(
      <AppNavigationShell routeName="Chat" onNavigate={jest.fn()}>
        <Text>Editable conversation</Text>
      </AppNavigationShell>,
    );
    expect(view.getByTestId('workspace-navigation-bar')).toBeTruthy();
    act(() => (listeners.keyboardWillShow ?? listeners.keyboardDidShow)());
    expect(view.queryByTestId('workspace-navigation-bar')).toBeNull();
    expect(view.getByText('Editable conversation')).toBeTruthy();
    act(() => (listeners.keyboardWillHide ?? listeners.keyboardDidHide)());
    expect(view.getByTestId('workspace-navigation-bar')).toBeTruthy();
  });

  it('shows On device in the rail when local-only and reactively switches to Local + Cloud', () => {
    act(() => {
      Dimensions.set({
        window: {width: 1000, height: 800, scale: 1, fontScale: 1},
      });
      runInAction(() => {
        privacyStore.hydrated = true;
        privacyStore.localOnly = true;
      });
    });

    const view = render(
      <AppNavigationShell routeName="Thread" onNavigate={jest.fn()}>
        <Text>Home</Text>
      </AppNavigationShell>,
    );

    expect(view.getByTestId('navigation-rail-mode').props.children).toBe(
      'On device',
    );
    expect(view.queryByText(/Supr UI/i)).toBeNull();

    act(() => {
      runInAction(() => {
        privacyStore.hydrated = true;
        privacyStore.localOnly = false;
      });
    });

    expect(view.getByTestId('navigation-rail-mode').props.children).toBe(
      'Local + Cloud',
    );
  });
  it('offers the same four destinations without a second capture menu', () => {
    const view = render(
      <AppNavigationShell routeName="Thread" onNavigate={jest.fn()}>
        <></>
      </AppNavigationShell>,
    );
    expect(
      view.getAllByRole('tab').map(t => t.props.accessibilityLabel),
    ).toEqual(['Home', 'Inbox', 'Library', 'More']);
    expect(view.queryByTestId('quick-actions')).toBeNull();
    expect(view.getAllByTestId('add-to-thread')).toHaveLength(1);
    expect(
      view.getByTestId('destination-Thread').props.onLongPress,
    ).toBeUndefined();
  });
  it('omits ThreadPresenceDock and hides the attention pill when idle', () => {
    const view = render(
      <AppNavigationShell routeName="Workspace" onNavigate={jest.fn()}>
        <Text>Workspace</Text>
      </AppNavigationShell>,
    );
    expect(view.queryByTestId('thread-presence-dock')).toBeNull();
    expect(view.queryByTestId('thread-attention-pill')).toBeNull();
    expect(view.queryByTestId('companion-action-sheet')).toBeNull();
    expect(view.getByTestId('workspace-navigation-bar')).toBeTruthy();
  });

  it('renders a 40dp attention pill when a tool approval is pending and sends approvals only to Inbox', () => {
    runInAction(() => {
      threadHubStore.pendingActions = [
        {
          id: 'act_1',
          threadId: 'thread_1',
          tool: 'send_email',
          args: {to: 'team@example.com'},
          argsHash: 'hash_1',
          summary: 'Send weekly status update',
          isDeviceTool: false,
          status: 'pending',
          createdAt: Date.now(),
          expiresAt: Date.now() + 60_000,
        },
      ];
    });
    const navigate = jest.fn();
    const view = render(
      <AppNavigationShell routeName="Workspace" onNavigate={navigate}>
        <Text>Workspace</Text>
      </AppNavigationShell>,
    );
    const pill = view.getByTestId('thread-attention-pill');
    expect(view.getByText('1 action needs approval')).toBeTruthy();
    expect(view.getByText('Review')).toBeTruthy();
    const resolvedStyle =
      typeof pill.props.style === 'function'
        ? StyleSheet.flatten(pill.props.style({pressed: false}))
        : StyleSheet.flatten(pill.props.style);
    expect(resolvedStyle.height).toBeLessThanOrEqual(40);

    fireEvent.press(pill);
    expect(navigate).toHaveBeenCalledWith('Activity');
    view.rerender(
      <AppNavigationShell routeName="Activity" onNavigate={navigate}>
        <Text>Inbox content</Text>
      </AppNavigationShell>,
    );
    expect(view.queryByTestId('thread-attention-pill')).toBeNull();
    expect(view.queryByTestId('companion-action-sheet')).toBeNull();
  });

  it('renders the attention pill when a background agent task is running', () => {
    runInAction(() => {
      threadHubStore.busy = true;
    });
    const view = render(
      <AppNavigationShell routeName="Projects" onNavigate={jest.fn()}>
        <Text>Projects</Text>
      </AppNavigationShell>,
    );
    expect(view.getByTestId('thread-attention-pill')).toBeTruthy();
    expect(view.getByText('Agent task running')).toBeTruthy();
  });
});
