import React, {useState} from 'react';
import {PermissionsAndroid, Platform, Text} from 'react-native';
import type {
  OwnerView,
  ReminderChange,
} from '../../../firebase/functions/src/agreements';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import NativeFirebaseBridge from '../../specs/NativeFirebaseBridge';
import {isContentNetworkAllowed} from '../../services/privacy/contentPolicy';

const hour = 3600000;
const label = (at: number) => new Date(at).toLocaleString();
const allowedTime = (at: number, until: number) => {
  const localHour = new Date(at).getHours();
  return at > Date.now() && at < until && localHour >= 8 && localHour < 21;
};

function later(at: number) {
  const local = new Date(at + hour);
  if (local.getHours() >= 21) local.setDate(local.getDate() + 1);
  if (local.getHours() >= 21 || local.getHours() < 8)
    local.setHours(8, 0, 0, 0);
  return local.getTime();
}

export async function requestReminderPermission() {
  if (!NativeFirebaseBridge?.scheduleAgreementReminder)
    throw new Error('Use a current Android build to set a reminder.');
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    if (result !== PermissionsAndroid.RESULTS.GRANTED)
      throw new Error('Notifications are off. No reminder was scheduled.');
  }
}

export async function syncReminder(
  uid: string,
  before: OwnerView,
  after?: OwnerView,
) {
  const prev = before.reminder;
  const next = after?.reminder;
  if (prev && (prev.id !== next?.id || next.paused || next.claimed))
    await NativeFirebaseBridge?.cancelAgreementReminder?.(prev.id).catch(
      () => false,
    );
  if (
    !next ||
    prev?.id === next.id ||
    next.paused ||
    next.claimed ||
    !isContentNetworkAllowed()
  )
    return;
  const scheduled = await NativeFirebaseBridge?.scheduleAgreementReminder?.(
    uid,
    before.id,
    next.id,
    next.at,
  ).catch(() => false);
  // Privacy can change while the native work request is being persisted.
  if (scheduled && !isContentNetworkAllowed()) {
    await NativeFirebaseBridge?.cancelAgreementReminder?.(next.id).catch(
      () => false,
    );
    return;
  }
  if (!scheduled)
    throw new Error(
      'Saved in Agreements. Phone alerts are off. Check notification settings, then choose a time again.',
    );
}

export function AgreementReminder({
  item,
  busy,
  change,
}: {
  item: OwnerView;
  busy: boolean;
  change: (command: ReminderChange) => void;
}) {
  const {colors} = useSuprTheme();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [problem, setProblem] = useState('');
  const rule = item.reminder;
  const active = item.reviewerConnected && item.accessUntil > Date.now();
  if (!rule && (!active || !NativeFirebaseBridge?.pickAgreementTime))
    return null;
  const reminderVersion = item.reminderVersion ?? 0;
  const next =
    choice ??
    (rule && !rule.claimed && rule.at > Date.now()
      ? rule.at
      : later(Date.now()));
  const schedule = (at: number) =>
    change({
      action: 'scheduleReminder',
      reminderVersion,
      at,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  const pick = async () => {
    try {
      const at = await NativeFirebaseBridge?.pickAgreementTime(next);
      if (at) {
        setChoice(at);
        setProblem('');
      }
    } catch {
      setProblem('Couldn’t open the calendar. Try again.');
    }
  };
  const summary = !rule
    ? 'Remind me'
    : !active
      ? 'Reminder expired'
      : rule.paused
        ? 'Reminder paused'
        : rule.claimed || rule.at <= Date.now()
          ? 'Follow-up due'
          : 'Reminder · ' + label(rule.at);
  const snooze = later(Math.max(Date.now(), rule?.at ?? 0));
  const muted = {color: colors.textMuted};
  return (
    <>
      <SuprButton
        size="sm"
        variant="ghost"
        disabled={busy}
        onPress={() => setOpen(!open)}>
        {open ? 'Hide reminder' : summary}
      </SuprButton>
      {open && (
        <>
          {rule?.lastRunAt && (
            <Text style={muted}>
              Last alert authorized · {label(rule.lastRunAt)}
            </Text>
          )}
          {rule && <Text style={{color: colors.text}}>{summary}</Text>}
          {active ? (
            <>
              <Text style={muted}>
                One private alert on this phone. At the chosen time, Firebase
                checks your account, reminder and reviewer access. No recording
                or message to the reviewer. Changing terms, closing or ending
                access stops it.
              </Text>
              <Text style={muted}>
                Choose 8 AM to 9 PM local time, before access ends on{' '}
                {label(item.accessUntil)}. Android may delay alerts while
                offline or asleep.
              </Text>
              <SuprButton
                size="sm"
                variant="secondary"
                disabled={busy}
                onPress={pick}>
                {'Choose time · ' + label(next)}
              </SuprButton>
              {!allowedTime(next, item.accessUntil) ? (
                <Text style={muted}>
                  Choose a future time within those hours.
                </Text>
              ) : (
                <SuprButton
                  size="sm"
                  disabled={busy}
                  onPress={() => schedule(next)}>
                  {rule?.paused
                    ? 'Resume on this phone'
                    : rule
                      ? 'Set new reminder'
                      : 'Set one reminder'}
                </SuprButton>
              )}
              {rule && !rule.paused && (
                <>
                  {!rule.claimed && (
                    <SuprButton
                      size="sm"
                      disabled={busy}
                      variant="secondary"
                      onPress={() =>
                        change({action: 'pauseReminder', reminderVersion})
                      }>
                      Pause reminder
                    </SuprButton>
                  )}
                  {snooze < item.accessUntil && (
                    <SuprButton
                      size="sm"
                      disabled={busy}
                      variant="secondary"
                      onPress={() => schedule(snooze)}>
                      {'Snooze until ' + label(snooze)}
                    </SuprButton>
                  )}
                </>
              )}
              {!!problem && <Text style={muted}>{problem}</Text>}
            </>
          ) : (
            <Text style={muted}>
              Reviewer access ended. No further alerts will run.
            </Text>
          )}
          {rule && (
            <SuprButton
              size="sm"
              disabled={busy}
              variant="ghost"
              onPress={() =>
                change({action: 'deleteReminder', reminderVersion})
              }>
              Delete reminder
            </SuprButton>
          )}
        </>
      )}
    </>
  );
}
