/**
 * PhoneAgentScreen question-card tests (__PHONE_AGENT__ = true).
 *
 * The phoneAgent module is mocked with a scripted FakeSession: its run()
 * yields a question_requested event and then blocks until the screen
 * calls answerQuestion(), mirroring the real session's pause semantics.
 * The real actionLabel is used (requireActual on the labels module) so
 * the log-line rendering is exercised for real.
 */
import React from 'react';
import {Alert} from 'react-native';
import {
  render,
  fireEvent,
  waitFor,
} from '../../../../jest/test-utils';
import {PhoneAgentScreen} from '../PhoneAgentScreen';

jest.mock('../../../phoneAgent', () => {
  const {actionLabel} = jest.requireActual(
    '../../../phoneAgent/labels',
  );

  // Plain function + manual async iterator (no async/generator syntax:
  // Babel helpers for those are out-of-scope inside a jest.mock factory).
  function FakeSession(this: any, options: {goal: string}) {
    this.goal = options.goal;
    this.answers = [];
    this.cancelled = false;
    this._resolveWait = null;
    (FakeSession as any).instances.push(this);
  }
  (FakeSession as any).instances = [];
  (FakeSession as any).nextQuestion = {
    kind: 'approval',
    question: 'Delete this photo?',
  };

  FakeSession.prototype.cancel = function (this: any) {
    this.cancelled = true;
    if (this._resolveWait) {
      this._resolveWait();
    }
  };

  FakeSession.prototype.answerQuestion = function (
    this: any,
    answer: unknown,
  ): boolean {
    this.answers.push(answer);
    if (this._resolveWait) {
      this._resolveWait();
    }
    return true;
  };

  FakeSession.prototype.run = function (this: any) {
    const session = this;
    const q = (FakeSession as any).nextQuestion;
    const preEvents: unknown[] = [
      {type: 'run_started', goal: session.goal},
      {
        type: 'action',
        step: 0,
        action:
          q.kind === 'approval'
            ? {action: 'ask_approval', question: q.question}
            : {
                action: 'ask_choice',
                question: q.question,
                options: q.options,
              },
      },
      {
        type: 'question_requested',
        step: 0,
        kind: q.kind,
        question: q.question,
        options: q.options,
      },
    ];
    let stage = 0;
    const iterator: any = {
      next(): Promise<{value: unknown; done: boolean}> {
        if (stage < preEvents.length) {
          const value = preEvents[stage];
          stage += 1;
          return Promise.resolve({value, done: false});
        }
        if (stage === preEvents.length) {
          stage += 1;
          // Block until answerQuestion() or cancel() resolves the wait,
          // then emit question_answered. If cancel() already landed before
          // this next() call, resolve immediately (cancel raced the wait).
          if (session.cancelled) {
            return Promise.resolve({
              value: {
                type: 'question_answered',
                step: 0,
                answer: 'Run cancelled while waiting for an answer',
                cancelled: true,
              },
              done: false,
            });
          }
          return new Promise(resolve => {
            session._resolveWait = () => {
              if (session.cancelled) {
                resolve({
                  value: {
                    type: 'question_answered',
                    step: 0,
                    answer: 'Run cancelled while waiting for an answer',
                    cancelled: true,
                  },
                  done: false,
                });
                return;
              }
              const answer = session.answers[session.answers.length - 1];
              const summary =
                q.kind === 'approval'
                  ? answer.approved
                    ? `User approved: ${q.question}`
                    : `User declined: ${q.question}`
                  : `User chose "${(q.options ?? [])[answer.choiceIndex ?? 0]}": ${q.question}`;
              resolve({
                value: {type: 'question_answered', step: 0, answer: summary},
                done: false,
              });
            };
          });
        }
        if (session.cancelled) {
          if (stage === preEvents.length + 1) {
            stage += 1;
            return Promise.resolve({
              value: {
                type: 'run_finished',
                outcome: 'cancelled',
                summary: 'Run cancelled by the user.',
                stepsTaken: 1,
              },
              done: false,
            });
          }
          return Promise.resolve({
            value: {outcome: 'cancelled', summary: 'cancelled', stepsTaken: 1},
            done: true,
          });
        }
        if (stage === preEvents.length + 1) {
          stage += 1;
          return Promise.resolve({
            value: {type: 'action_result', step: 0, ok: true},
            done: false,
          });
        }
        if (stage === preEvents.length + 2) {
          stage += 1;
          return Promise.resolve({
            value: {
              type: 'run_finished',
              outcome: 'done',
              summary: 'done',
              stepsTaken: 1,
            },
            done: false,
          });
        }
        return Promise.resolve({
          value: {outcome: 'done', summary: 'done', stepsTaken: 1},
          done: true,
        });
      },
    };
    iterator[Symbol.asyncIterator] = function () {
      return iterator;
    };
    return iterator;
  };

  return {
    PhoneAgentSession: FakeSession,
    __FakeSession: FakeSession,
    resolvePhoneAgentEngine: jest.fn(() => ({})),
    actionLabel,
  };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const {__FakeSession: FakeSession} = require('../../../phoneAgent');

async function startRun(
  utils: ReturnType<typeof render>,
  goal = 'Delete a photo',
) {
  fireEvent.changeText(utils.getByTestId('phone-agent-goal-input'), goal);
  fireEvent.press(utils.getByTestId('phone-agent-start'));
  return utils.findByTestId('phone-agent-question-card');
}

beforeEach(() => {
  (global as any).__PHONE_AGENT__ = true;
  FakeSession.instances = [];
  FakeSession.nextQuestion = {
    kind: 'approval',
    question: 'Delete this photo?',
  };
  // Auto-confirm the run-start Alert by pressing its Start button.
  jest.spyOn(Alert, 'alert').mockImplementation(((
    _title: string,
    _message?: string,
    buttons?: {text?: string; onPress?: () => void}[],
  ) => {
    buttons?.find(b => b.text === 'Start')?.onPress?.();
  }) as never);
});

afterEach(() => {
  (global as any).__PHONE_AGENT__ = false;
  jest.restoreAllMocks();
});

describe('PhoneAgentScreen question card', () => {
  jest.setTimeout(30000);
  test('renders an approval card and Approve calls answerQuestion({approved: true})', async () => {
    const utils = render(<PhoneAgentScreen />);

    await startRun(utils);

    expect(utils.getByText('Delete this photo?')).toBeTruthy();
    expect(utils.getByTestId('phone-agent-question-approve')).toBeTruthy();
    expect(utils.getByTestId('phone-agent-question-decline')).toBeTruthy();
    // The action log line uses the plain-language label (it appears in
    // both the action line and the question-requested line).
    expect(
      utils.getAllByText(/Ask: Delete this photo\?/).length,
    ).toBeGreaterThanOrEqual(1);

    fireEvent.press(utils.getByTestId('phone-agent-question-approve'));

    expect(FakeSession.instances).toHaveLength(1);
    expect(FakeSession.instances[0].answers).toEqual([{approved: true}]);
    await waitFor(
      () => {
        expect(utils.queryByTestId('phone-agent-question-card')).toBeNull();
      },
      {timeout: 10000},
    );
    expect(
      await utils.findByText(/User approved: Delete this photo\?/),
    ).toBeTruthy();
  });

  test('Decline calls answerQuestion({approved: false})', async () => {
    const utils = render(<PhoneAgentScreen />);

    await startRun(utils);
    fireEvent.press(utils.getByTestId('phone-agent-question-decline'));

    expect(FakeSession.instances[0].answers).toEqual([{approved: false}]);
    await waitFor(
      () => {
        expect(utils.queryByTestId('phone-agent-question-card')).toBeNull();
      },
      {timeout: 10000},
    );
  });

  test('choice card renders one button per option; tapping sends the choiceIndex', async () => {
    FakeSession.nextQuestion = {
      kind: 'choice',
      question: 'Which account?',
      options: ['Personal', 'Work'],
    };
    const utils = render(<PhoneAgentScreen />);

    await startRun(utils, 'Pick an account');

    expect(utils.getByText('Which account?')).toBeTruthy();
    fireEvent.press(utils.getByTestId('phone-agent-question-choice-1'));

    expect(FakeSession.instances[0].answers).toEqual([{choiceIndex: 1}]);
    await waitFor(
      () => {
        expect(utils.queryByTestId('phone-agent-question-card')).toBeNull();
      },
      {timeout: 10000},
    );
    expect(await utils.findByText(/User chose "Work"/)).toBeTruthy();
  });

  test('Stop works while paused on a question', async () => {
    const utils = render(<PhoneAgentScreen />);

    await startRun(utils);
    fireEvent.press(utils.getByTestId('phone-agent-stop'));

    expect(FakeSession.instances[0].cancelled).toBe(true);
    await waitFor(
      () => {
        expect(utils.queryByTestId('phone-agent-question-card')).toBeNull();
      },
      {timeout: 10000},
    );
  });
});
