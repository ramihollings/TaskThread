import React from 'react';
import {StyleSheet} from 'react-native';
import {runInAction} from 'mobx';

import {render, fireEvent} from '../../../../jest/test-utils';

import {chatSessionStore} from '../../../store';

import {AssistantTurnFooter} from '../AssistantTurnFooter';

jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));

const baseTurn = (overrides: Partial<any> = {}): any => ({
  author: {id: 'assistant'},
  createdAt: 0,
  id: 'turn-1',
  type: 'assistant_turn',
  steps: [{content: 'Hello'}],
  metadata: {},
  ...overrides,
});

describe('AssistantTurnFooter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing when neither timings nor copyable are set', () => {
    const message = baseTurn({metadata: {}});
    const {queryByTestId} = render(<AssistantTurnFooter message={message} />);
    expect(queryByTestId('assistant-turn-footer')).toBeNull();
  });

  it('renders timing line when timings present (no copy button if not copyable)', () => {
    const message = baseTurn({
      metadata: {
        timings: {predicted_per_token_ms: 10, predicted_per_second: 100},
      },
    });
    const {getByText, queryByTestId} = render(
      <AssistantTurnFooter message={message} />,
    );
    expect(queryByTestId('assistant-turn-footer')).toBeTruthy();
    expect(queryByTestId('footer-timing')).toBeNull();
    fireEvent.press(getByText('Stats'));
    expect(getByText('10ms/token, 100.00 tokens/sec')).toBeTruthy();
    expect(queryByTestId('footer-copy')).toBeNull();
  });

  it('renders copy button when copyable, even if timings absent (abort path)', () => {
    const message = baseTurn({
      metadata: {copyable: true, interrupted: true},
    });
    const {queryByTestId} = render(<AssistantTurnFooter message={message} />);
    expect(queryByTestId('assistant-turn-footer')).toBeTruthy();
    expect(queryByTestId('footer-copy')).toBeTruthy();
    expect(queryByTestId('footer-timing')).toBeNull();
  });

  it('renders both timing and copy when both fields present', () => {
    const message = baseTurn({
      metadata: {
        copyable: true,
        timings: {predicted_per_token_ms: 32, predicted_per_second: 30},
      },
    });
    const {getByText, queryByTestId} = render(
      <AssistantTurnFooter message={message} />,
    );
    fireEvent.press(getByText('Stats'));
    expect(getByText('32ms/token, 30.00 tokens/sec')).toBeTruthy();
    expect(queryByTestId('footer-copy')).toBeTruthy();
  });

  it('copy button copies derived text via Clipboard.setString', () => {
    const message = baseTurn({
      steps: [{content: 'Sure, here it is.'}, {content: 'Hope this helps.'}],
      metadata: {
        copyable: true,
        timings: {predicted_per_second: 50},
      },
    });
    const {getByTestId} = render(<AssistantTurnFooter message={message} />);
    fireEvent.press(getByTestId('footer-copy'));
    expect(
      require('@react-native-clipboard/clipboard').setString,
    ).toHaveBeenCalledWith('Sure, here it is.\n\nHope this helps.');
  });

  it('enforces 24x24 dp touch target, hitSlop, and 8 dp row gap for copy button', () => {
    const message = baseTurn({
      metadata: {copyable: true},
    });
    const {getByTestId} = render(<AssistantTurnFooter message={message} />);

    const footer = getByTestId('assistant-turn-footer');
    const footerStyle = StyleSheet.flatten(footer.props.style);
    expect(footerStyle.gap).toBe(8);

    const copyButton = getByTestId('footer-copy');
    const copyStyle = StyleSheet.flatten(copyButton.props.style);
    expect(copyStyle.minWidth).toBeGreaterThanOrEqual(24);
    expect(copyStyle.minHeight).toBeGreaterThanOrEqual(24);
    expect(copyStyle.padding).toBe(4);
    expect(copyButton.props.hitSlop).toEqual({
      top: 8,
      bottom: 8,
      left: 0,
      right: 4,
    });
  });

  it('copy button is a no-op for unsupported message types', () => {
    const message = {
      author: {id: 'assistant'},
      createdAt: 0,
      id: 'img-1',
      type: 'image' as const,
      uri: 'file://foo.png',
      width: 10,
      height: 10,
      size: 100,
      name: 'foo.png',
      metadata: {copyable: true},
    } as any;
    const {getByTestId} = render(<AssistantTurnFooter message={message} />);
    fireEvent.press(getByTestId('footer-copy'));
    expect(
      require('@react-native-clipboard/clipboard').setString,
    ).not.toHaveBeenCalled();
  });

  it('renders TTFT-only timing string when only ttft is present', () => {
    const message = baseTurn({
      metadata: {
        timings: {time_to_first_token_ms: 150},
      },
    });
    const {getByText} = render(<AssistantTurnFooter message={message} />);
    fireEvent.press(getByText('Stats'));
    expect(getByText('150ms TTFT')).toBeTruthy();
  });

  it('does not render the timing Text when timings are empty (no parts to show)', () => {
    const message = baseTurn({
      metadata: {
        copyable: true,
        timings: {},
      },
    });
    const {queryByTestId} = render(<AssistantTurnFooter message={message} />);
    expect(queryByTestId('footer-timing')).toBeNull();
    expect(queryByTestId('footer-copy')).toBeTruthy();
  });

  it('renders draft acceptance when speculative draft_tokens > 0', () => {
    const message = baseTurn({
      metadata: {
        timings: {
          predicted_per_second: 80,
          draft_tokens: 12,
          draft_tokens_accepted: 9,
        },
      },
    });
    const {getByTestId, getByText} = render(
      <AssistantTurnFooter message={message} />,
    );
    fireEvent.press(getByText('Stats'));
    expect(getByTestId('message-draft-tokens')).toBeTruthy();
    expect(getByText('draft: 9/12 (75%)')).toBeTruthy();
  });

  it('does not render draft acceptance when draft_tokens is 0', () => {
    const message = baseTurn({
      metadata: {
        timings: {
          predicted_per_second: 80,
          draft_tokens: 0,
          draft_tokens_accepted: 0,
        },
      },
    });
    const {queryByTestId} = render(<AssistantTurnFooter message={message} />);
    expect(queryByTestId('message-draft-tokens')).toBeNull();
  });

  it('does not render draft acceptance when draft_tokens is absent (non-speculative turn)', () => {
    const message = baseTurn({
      metadata: {timings: {predicted_per_second: 80}},
    });
    const {queryByTestId} = render(<AssistantTurnFooter message={message} />);
    expect(queryByTestId('message-draft-tokens')).toBeNull();
  });

  it('renders "Interrupted" status when metadata.interrupted is set', () => {
    const message = baseTurn({
      metadata: {copyable: true, interrupted: true},
    });
    const {getByTestId, getByText} = render(
      <AssistantTurnFooter message={message} />,
    );
    expect(getByTestId('footer-interrupted-status')).toBeTruthy();
    expect(getByText('Interrupted')).toBeTruthy();
  });

  it('upgrades the status to "Cut off — likely context full" when truncationLikely is set', () => {
    const message = baseTurn({
      metadata: {copyable: true, interrupted: true, truncationLikely: true},
    });
    const {getByTestId, getByText} = render(
      <AssistantTurnFooter message={message} />,
    );
    expect(getByTestId('footer-interrupted-status')).toBeTruthy();
    expect(getByText('Cut off — likely context full')).toBeTruthy();
  });

  it('renders the footer for interrupted-only turns (no copyable, no timings)', () => {
    // Defensive: the footer should still surface the failure even if
    // the rollback path forgot to set `copyable`.
    const message = baseTurn({metadata: {interrupted: true}});
    const {queryByTestId} = render(<AssistantTurnFooter message={message} />);
    expect(queryByTestId('assistant-turn-footer')).toBeTruthy();
    expect(queryByTestId('footer-interrupted-status')).toBeTruthy();
    expect(queryByTestId('footer-copy')).toBeNull();
    expect(queryByTestId('footer-timing')).toBeNull();
  });

  describe('context-full banner / footer non-duplication', () => {
    afterEach(() => {
      runInAction(() => {
        chatSessionStore.lastCompletionResult = undefined;
      });
    });

    it('suppresses the "cut off" footer text when the context-full banner owns this turn', () => {
      // The turn's snapshot is the store's live one AND it is contextFull,
      // so the sticky banner is the single surface — footer drops "cut off"
      // and shows plain "Interrupted" instead.
      const snapshot = {used: 4096, contextFull: true, isRemote: false};
      runInAction(() => {
        chatSessionStore.lastCompletionResult = snapshot;
      });
      const message = baseTurn({
        metadata: {
          copyable: true,
          interrupted: true,
          truncationLikely: true,
          completionResult: snapshot,
        },
      });
      const {getByTestId, getByText, queryByText} = render(
        <AssistantTurnFooter message={message} />,
      );
      expect(getByTestId('footer-interrupted-status')).toBeTruthy();
      expect(getByText('Interrupted')).toBeTruthy();
      expect(queryByText('Cut off — likely context full')).toBeNull();
    });

    it('still shows "cut off" when the turn snapshot is not the live banner snapshot', () => {
      // An older truncated turn whose snapshot is not the store's live one
      // keeps its own "cut off" footer.
      runInAction(() => {
        chatSessionStore.lastCompletionResult = {
          used: 1000,
          contextFull: false,
          isRemote: false,
        };
      });
      const message = baseTurn({
        metadata: {
          copyable: true,
          interrupted: true,
          truncationLikely: true,
          completionResult: {used: 4096, contextFull: true, isRemote: false},
        },
      });
      const {getByText} = render(<AssistantTurnFooter message={message} />);
      expect(getByText('Cut off — likely context full')).toBeTruthy();
    });

    it('shows "cut off" when the live snapshot is not contextFull even if it matches', () => {
      const snapshot = {used: 1000, contextFull: false, isRemote: false};
      runInAction(() => {
        chatSessionStore.lastCompletionResult = snapshot;
      });
      const message = baseTurn({
        metadata: {
          copyable: true,
          interrupted: true,
          truncationLikely: true,
          completionResult: snapshot,
        },
      });
      const {getByText} = render(<AssistantTurnFooter message={message} />);
      expect(getByText('Cut off — likely context full')).toBeTruthy();
    });

    it('shows plain "Interrupted" for an interrupted-but-not-truncated turn regardless of banner state', () => {
      runInAction(() => {
        chatSessionStore.lastCompletionResult = {
          used: 4096,
          contextFull: true,
          isRemote: false,
        };
      });
      const message = baseTurn({
        metadata: {copyable: true, interrupted: true},
      });
      const {getByText, queryByText} = render(
        <AssistantTurnFooter message={message} />,
      );
      expect(getByText('Interrupted')).toBeTruthy();
      expect(queryByText('Cut off — likely context full')).toBeNull();
    });
  });

  describe('Auto router tier indicator', () => {
    it('shows the on-device tier for a local Auto turn', () => {
      const message = baseTurn({
        metadata: {copyable: true, routerTier: 'local'},
      });
      const {getByTestId, getByText, queryByTestId} = render(
        <AssistantTurnFooter message={message} />,
      );
      expect(getByTestId('footer-router-tier')).toBeTruthy();
      expect(getByText('Answered on-device')).toBeTruthy();
      expect(queryByTestId('footer-router-cloud-unavailable')).toBeNull();
    });

    it('shows the cloud tier with the model label for a cloud Auto turn', () => {
      const message = baseTurn({
        metadata: {
          copyable: true,
          routerTier: 'cloud',
          routerCloudLabel: 'OpenAI · gpt-4o',
        },
      });
      const {getByText} = render(<AssistantTurnFooter message={message} />);
      expect(getByText('Answered by cloud · OpenAI · gpt-4o')).toBeTruthy();
    });

    it('shows the plain cloud label when no model label was recorded', () => {
      const message = baseTurn({
        metadata: {copyable: true, routerTier: 'cloud'},
      });
      const {getByText} = render(<AssistantTurnFooter message={message} />);
      expect(getByText('Answered by cloud')).toBeTruthy();
    });

    it('says plainly when the turn wanted cloud but none was connected', () => {
      const message = baseTurn({
        metadata: {
          copyable: true,
          routerTier: 'local',
          routerCloudUnavailable: true,
        },
      });
      const {getByTestId, getByText} = render(
        <AssistantTurnFooter message={message} />,
      );
      expect(getByText('Answered on-device')).toBeTruthy();
      expect(getByTestId('footer-router-cloud-unavailable')).toBeTruthy();
      expect(getByText('No cloud connected — answered on-device')).toBeTruthy();
    });

    it('shows no tier indicator for manual-mode turns', () => {
      const message = baseTurn({
        metadata: {copyable: true},
      });
      const {queryByTestId} = render(<AssistantTurnFooter message={message} />);
      expect(queryByTestId('footer-router-tier')).toBeNull();
      expect(queryByTestId('footer-router-cloud-unavailable')).toBeNull();
    });
  });
});
