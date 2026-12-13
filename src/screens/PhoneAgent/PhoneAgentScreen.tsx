import {observer} from 'mobx-react';
import {useAssistant} from '../../hooks/useAssistant';
import React, {useCallback, useRef, useState} from 'react';
import {Alert, ScrollView, View} from 'react-native';
import {Text, Button, TextInput} from 'react-native-paper';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {createStyles} from './styles';
import {
  PhoneAgentSession,
  actionLabel,
  resolvePhoneAgentEngine,
  type PhoneAgentEvent,
  type PhoneAgentPendingQuestion,
} from '../../phoneAgent';

// CI bundle-grep marker: a literal runtime string (Hermes can DCE
// pure-comment literals). If `PhoneAgentScreen` appears in a prod Play
// APK's index.android.bundle, the __PHONE_AGENT__ gate has been violated.
export const PHONE_AGENT_SCREEN_MARKER = 'PhoneAgentScreen';

function eventToLogLine(event: PhoneAgentEvent): string | null {
  switch (event.type) {
    case 'run_started':
      return `▶ Run started — goal: ${event.goal}`;
    case 'step_started':
      return `── Step ${event.step} ──`;
    case 'observation':
      return `👁 Screen: ${event.packageName} (${event.nodeCount} nodes)`;
    case 'thinking':
      return event.text ? `💭 ${event.text.slice(0, 300)}` : null;
    case 'action': {
      // Plain-language label (never leaks password-field text — see
      // actionLabel in src/phoneAgent/labels.ts).
      const label = actionLabel(event.action, event.state ?? null);
      const thought = event.action.thought?.trim();
      return `⚙️ ${label}${thought ? ` — ${thought.slice(0, 120)}` : ''}`;
    }
    case 'question_requested': {
      const label = actionLabel(
        {
          action: event.kind === 'approval' ? 'ask_approval' : 'ask_choice',
          question: event.question,
          options: event.options,
        },
        null,
      );
      return `❓ ${label} (waiting for your answer…)`;
    }
    case 'question_answered':
      return `💬 ${event.answer}`;
    case 'action_denied':
      return `⛔ Denied: ${event.reason}`;
    case 'action_result':
      return event.ok
        ? '✅ Action ok'
        : `❌ Action failed: ${event.error ?? 'unknown'}`;
    case 'run_finished':
      return `■ Finished (${event.outcome}): ${event.summary}`;
    default:
      return null;
  }
}

/** Rendered when the build does not include the phone agent (every prod
 *  Play build). The navigator never mounts this screen in prod; this is
 *  defense-in-depth so a stray route still shows a stub. */
const PhoneAgentDisabledStub: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = createStyles(theme, insets);
  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ThreadPage title="Phone agent" eyebrow="Sideload edition">
        <ThreadSection title="Phone agent not available">
          <View style={styles.stubBox}>
            <ThreadAvatar size={96} paused />
            <Text style={styles.stubText}>
              The phone agent isn't part of the Play Store version of Task
              Thread.
            </Text>
          </View>
        </ThreadSection>
      </ThreadPage>
    </SafeAreaView>
  );
};

const PhoneAgentActiveScreen: React.FC = observer(() => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = createStyles(theme, insets);
  const [goal, setGoal] = useState('');
  const [running, setRunning] = useState(false);
  useAssistant(!!goal.trim() && !running);
  const [logLines, setLogLines] = useState<string[]>([]);
  const [pendingQuestion, setPendingQuestion] =
    useState<PhoneAgentPendingQuestion | null>(null);
  const sessionRef = useRef<PhoneAgentSession | null>(null);
  const scrollRef = useRef<ScrollView | null>(null);

  const appendLog = useCallback((line: string) => {
    setLogLines(prev => [...prev.slice(-500), line]);
  }, []);

  const answerApproval = useCallback((approved: boolean) => {
    sessionRef.current?.answerQuestion({approved});
    setPendingQuestion(null);
  }, []);

  const answerChoice = useCallback((choiceIndex: number) => {
    sessionRef.current?.answerQuestion({choiceIndex});
    setPendingQuestion(null);
  }, []);

  const startRun = useCallback(() => {
    const trimmed = goal.trim();
    if (!trimmed || running) {
      return;
    }
    // Run-start user confirmation lives in the UI, not the session:
    // the agent takes autonomous control of the device once started.
    Alert.alert(
      'Start phone agent?',
      'The agent will autonomously control this device — opening apps, tapping, and typing — until the goal is done or you stop it. Banking and payment apps are always off-limits.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Start',
          style: 'default',
          onPress: () => {
            let engine;
            try {
              engine = resolvePhoneAgentEngine();
            } catch (err) {
              appendLog(
                `❌ ${err instanceof Error ? err.message : String(err)}`,
              );
              return;
            }
            if (!engine) {
              appendLog(
                'Task Thread is not ready. Check Assistant settings before starting.',
              );
              return;
            }
            const session = new PhoneAgentSession({goal: trimmed, engine});
            sessionRef.current = session;
            setRunning(true);
            setLogLines([]);
            setPendingQuestion(null);
            (async () => {
              try {
                for await (const event of session.run()) {
                  if (event.type === 'question_requested') {
                    setPendingQuestion({
                      step: event.step,
                      kind: event.kind,
                      question: event.question,
                      options: event.options,
                    });
                  } else if (
                    event.type === 'question_answered' ||
                    event.type === 'run_finished'
                  ) {
                    setPendingQuestion(null);
                  }
                  const line = eventToLogLine(event);
                  if (line) {
                    appendLog(line);
                  }
                }
              } catch (err) {
                appendLog(
                  `❌ Run crashed: ${err instanceof Error ? err.message : String(err)}`,
                );
              } finally {
                sessionRef.current = null;
                setPendingQuestion(null);
                setRunning(false);
              }
            })();
          },
        },
      ],
    );
  }, [goal, running, appendLog]);

  const stopRun = useCallback(() => {
    sessionRef.current?.cancel();
    appendLog('⏹ Stop requested…');
  }, [appendLog]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ThreadPage
        title="Phone agent"
        eyebrow="Sideload edition"
        description="Give your Thread a goal on this device. Review its requests and stop the run at any time.">
        <ThreadSection
          title={running ? 'Your Thread is working' : 'What needs doing?'}>
          <View style={styles.agentSummary}>
            <ThreadAvatar size={72} paused />
            <Text style={styles.summaryText}>
              {running
                ? 'The device is under agent control. Stay nearby to answer requests.'
                : 'Task Thread uses your assistant connection. Banking and payment apps are off-limits.'}
            </Text>
          </View>
          <View style={styles.inputRow}>
            <TextInput
              label="Goal"
              value={goal}
              onChangeText={setGoal}
              editable={!running}
              multiline
              style={styles.goalInput}
              placeholder="e.g. Open Settings and turn on Wi-Fi"
              testID="phone-agent-goal-input"
            />
          </View>
          <View style={styles.buttonRow}>
            <Button
              mode="contained"
              onPress={startRun}
              disabled={running || !goal.trim()}
              style={styles.button}
              testID="phone-agent-start">
              Start
            </Button>
            <Button
              mode="outlined"
              onPress={stopRun}
              disabled={!running}
              style={styles.button}
              testID="phone-agent-stop">
              Stop
            </Button>
          </View>
        </ThreadSection>
        {pendingQuestion ? (
          <ThreadSection title="Your decision is needed">
            <View
              style={styles.questionCard}
              testID="phone-agent-question-card">
              <Text variant="titleSmall" style={styles.questionTitle}>
                The agent is asking:
              </Text>
              <Text style={styles.questionText}>
                {pendingQuestion.question}
              </Text>
              {pendingQuestion.kind === 'approval' ? (
                <View style={styles.questionButtonRow}>
                  <Button
                    mode="contained"
                    onPress={() => answerApproval(true)}
                    style={styles.button}
                    testID="phone-agent-question-approve">
                    Approve
                  </Button>
                  <Button
                    mode="outlined"
                    onPress={() => answerApproval(false)}
                    style={styles.button}
                    testID="phone-agent-question-decline">
                    Decline
                  </Button>
                </View>
              ) : (
                <View style={styles.questionOptions}>
                  {(pendingQuestion.options ?? []).map((option, i) => (
                    <Button
                      key={`${i}-${option}`}
                      mode="contained-tonal"
                      onPress={() => answerChoice(i)}
                      style={styles.questionOptionButton}
                      testID={`phone-agent-question-choice-${i}`}>
                      {option}
                    </Button>
                  ))}
                </View>
              )}
            </View>
          </ThreadSection>
        ) : null}
        <ThreadSection
          title="Activity"
          description={
            logLines.length
              ? `${logLines.length} recent events · this run`
              : 'The run history appears here after you start.'
          }>
          <ScrollView
            ref={scrollRef}
            style={styles.logScroll}
            contentContainerStyle={styles.logContent}
            onContentSizeChange={() =>
              scrollRef.current?.scrollToEnd({animated: true})
            }
            nestedScrollEnabled
            testID="phone-agent-log">
            {logLines.map((line, i) => (
              <Text key={i} style={styles.logLine} selectable>
                {line}
              </Text>
            ))}
          </ScrollView>
        </ThreadSection>
      </ThreadPage>
    </SafeAreaView>
  );
});

/**
 * Lane B screen. The whole module renders a stub when `__PHONE_AGENT__`
 * is false at build time; Hermes constant-folds the branch away.
 */
export const PhoneAgentScreen: React.FC = () => {
  if (!__PHONE_AGENT__) {
    return <PhoneAgentDisabledStub />;
  }
  return <PhoneAgentActiveScreen />;
};
