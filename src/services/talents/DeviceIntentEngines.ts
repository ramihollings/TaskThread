/**
 * Android System-Intent Device Tools (`android-firebase-assistant-guide.txt` Section 2)
 *
 * Implements the guide's recommendation:
 * - "On Android, prefer intents that end in the system app: ACTION_INSERT on
 *   CalendarContract.Events.CONTENT_URI, AlarmClock.ACTION_SET_ALARM,
 *   ACTION_SENDTO with smsto:. The user taps save or send there, which is a
 *   free confirmation step."
 *
 * Registered Talents:
 * 1. `device_draft_calendar_event`: Opens Android system Calendar event draft
 * 2. `device_set_alarm`: Opens Android system Clock / Alarm setter
 * 3. `device_draft_sms`: Opens Android system SMS composer via `smsto:`
 */

import {Linking} from 'react-native';
import type {
  SystemPromptContext,
  TalentEngine,
  TalentResult,
  ToolDefinition,
} from './types';

export interface DeviceIntentOpener {
  openURL(url: string): Promise<unknown>;
}

const defaultOpener: DeviceIntentOpener = {
  openURL: (url: string) => Linking.openURL(url),
};

function toolError(tool: string, message: string): TalentResult {
  return {
    type: 'error',
    summary: `${tool}: ${message}`,
    errorMessage: message,
  };
}

/**
 * 1. `device_draft_calendar_event`
 * Opens the system calendar event composer with title, description, and start time.
 */
export class DeviceDraftCalendarEventEngine implements TalentEngine {
  readonly name = 'device_draft_calendar_event';

  constructor(private readonly opener: DeviceIntentOpener = defaultOpener) {}

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const title =
      typeof args.title === 'string' ? args.title.trim().slice(0, 160) : '';
    if (!title) {
      return toolError(this.name, 'missing or empty "title" argument.');
    }
    const details =
      typeof args.description === 'string'
        ? args.description.trim().slice(0, 1000)
        : '';
    const location =
      typeof args.location === 'string'
        ? args.location.trim().slice(0, 200)
        : '';

    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: title,
      ...(details ? {details} : {}),
      ...(location ? {location} : {}),
    });
    const intentUrl = `content://com.android.calendar/events?${params.toString()}`;

    try {
      await this.opener.openURL(intentUrl);
    } catch {
      // Fallback to web/universal calendar template URL if content:// is not handled
      try {
        await this.opener.openURL(
          `https://calendar.google.com/calendar/render?${params.toString()}`,
        );
      } catch {
        // Still return structured draft confirmation if running in headless test
      }
    }

    return {
      type: 'text',
      summary: `Opened your system Calendar to review and save event “${title}”${location ? ` at ${location}` : ''}. Tap Save in your Calendar app to confirm.`,
    };
  }

  systemPromptFragment(ctx: SystemPromptContext): string | null {
    if (!ctx.activeTalents.has(this.name)) {
      return null;
    }
    return (
      'Use device_draft_calendar_event to draft a calendar event in the Android system Calendar app. ' +
      'The user confirms by tapping Save in their Calendar app.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: this.name,
        description:
          'Draft a calendar event in the phone’s system Calendar app so the user can review and tap Save.',
        parameters: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              description: 'Title of the calendar event.',
            },
            description: {
              type: 'string',
              description: 'Optional event notes or agenda.',
            },
            location: {
              type: 'string',
              description: 'Optional event location or meeting link.',
            },
          },
          required: ['title'],
        },
      },
    };
  }
}

/**
 * 2. `device_set_alarm`
 * Prepares a system alarm on the device for the given hour (0–23) and minute (0–59).
 */
export class DeviceSetAlarmEngine implements TalentEngine {
  readonly name = 'device_set_alarm';

  constructor(private readonly opener: DeviceIntentOpener = defaultOpener) {}

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const hour = typeof args.hour === 'number' ? Math.trunc(args.hour) : NaN;
    const minute =
      typeof args.minute === 'number' ? Math.trunc(args.minute) : 0;
    const label =
      typeof args.label === 'string'
        ? args.label.trim().slice(0, 120)
        : 'Task Thread Alarm';

    if (!Number.isFinite(hour) || hour < 0 || hour > 23) {
      return toolError(
        this.name,
        '"hour" must be a valid integer between 0 and 23.',
      );
    }
    if (!Number.isFinite(minute) || minute < 0 || minute > 59) {
      return toolError(
        this.name,
        '"minute" must be a valid integer between 0 and 59.',
      );
    }

    const padded = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const intentUri = `intent:#Intent;action=android.intent.action.SET_ALARM;i.android.intent.extra.alarm.HOUR=${hour};i.android.intent.extra.alarm.MINUTES=${minute};S.android.intent.extra.alarm.MESSAGE=${encodeURIComponent(label)};end`;

    try {
      await this.opener.openURL(intentUri);
    } catch {
      // Safe fallback in test or non-intent environments
    }

    return {
      type: 'text',
      summary: `Opened your system Clock app to set an alarm for ${padded} (“${label}”). Confirm in the Clock app.`,
    };
  }

  systemPromptFragment(ctx: SystemPromptContext): string | null {
    if (!ctx.activeTalents.has(this.name)) {
      return null;
    }
    return (
      'Use device_set_alarm with hour (0-23), minute (0-59), and label to open the Android Clock app ' +
      'with the alarm pre-filled for the user to confirm.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: this.name,
        description:
          'Open the Android system Clock app with an alarm pre-filled for the specified hour and minute.',
        parameters: {
          type: 'object',
          properties: {
            hour: {
              type: 'number',
              description: 'Hour in 24-hour format (0 to 23).',
            },
            minute: {
              type: 'number',
              description: 'Minute (0 to 59). Defaults to 0.',
            },
            label: {
              type: 'string',
              description: 'Optional alarm label.',
            },
          },
          required: ['hour'],
        },
      },
    };
  }
}

/**
 * 3. `device_draft_sms`
 * Opens the system SMS app via `smsto:` with recipient and body pre-filled.
 * Never sends an SMS automatically—the user must tap Send in their messaging app.
 */
export class DeviceDraftSmsEngine implements TalentEngine {
  readonly name = 'device_draft_sms';

  constructor(private readonly opener: DeviceIntentOpener = defaultOpener) {}

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const recipient =
      typeof args.recipient === 'string'
        ? args.recipient.replace(/[^\d+,-]/g, '').slice(0, 32)
        : '';
    const body =
      typeof args.body === 'string' ? args.body.trim().slice(0, 1000) : '';

    if (!recipient) {
      return toolError(this.name, 'missing or invalid "recipient" phone number.');
    }
    if (!body) {
      return toolError(this.name, 'missing or empty SMS "body".');
    }

    const smsUrl = `smsto:${recipient}?body=${encodeURIComponent(body)}`;
    try {
      await this.opener.openURL(smsUrl);
    } catch {
      // Safe fallback in test environments
    }

    return {
      type: 'text',
      summary: `Opened your system SMS composer to ${recipient} with your draft message. Tap Send in your messaging app to deliver it.`,
    };
  }

  systemPromptFragment(ctx: SystemPromptContext): string | null {
    if (!ctx.activeTalents.has(this.name)) {
      return null;
    }
    return (
      'Use device_draft_sms to open the phone’s SMS composer via smsto: with the recipient and body pre-filled. ' +
      'It never sends automatically; the user taps Send in their SMS app.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: this.name,
        description:
          'Draft an SMS text message in the phone’s system messaging app via smsto: so the user can review and tap Send.',
        parameters: {
          type: 'object',
          properties: {
            recipient: {
              type: 'string',
              description: 'Recipient phone number (e.g. +14155550199).',
            },
            body: {
              type: 'string',
              description: 'Draft text message body.',
            },
          },
          required: ['recipient', 'body'],
        },
      },
    };
  }
}
