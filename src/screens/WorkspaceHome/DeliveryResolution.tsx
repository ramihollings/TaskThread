import React, {useState} from 'react';
import {Text} from 'react-native';
import type {
  Delivery,
  OwnerView,
} from '../../../firebase/functions/src/agreements';
import {
  SuprButton,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';

export type ResolutionAction = 'requestCorrection' | 'except';

function requestText(check: Delivery, lines: string[]) {
  const group = (status: string) =>
    lines
      .filter((_, i) => check.findings[i] === status)
      .map(term => '• ' + term)
      .join('\n');
  const redo = group('Discrepancy');
  const clarify = group('Needs clarification');
  return [
    redo && 'Could you update the delivery to match these terms?\n' + redo,
    clarify && 'Could you clarify these details?\n' + clarify,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function ResolutionEditor({
  agreement,
  action,
  busy,
  onCancel,
  onSave,
}: {
  agreement: OwnerView;
  action: ResolutionAction;
  busy: boolean;
  onCancel: () => void;
  onSave: (message: string) => void;
}) {
  const {colors} = useSuprTheme();
  const check = agreement.deliveries[agreement.deliveries.length - 1];
  const lines = agreement.history[check.revision - 1].terms.split('\n');
  const exception = action === 'except';
  const [message, setMessage] = useState(() =>
    exception ? '' : requestText(check, lines),
  );
  const [preview, setPreview] = useState(false);
  const label = exception ? 'Reason for exception' : 'Message to reviewer';
  const ink = {color: colors.text};
  const muted = {color: colors.textMuted};
  return (
    <>
      <Text accessibilityRole="header" style={ink}>
        {exception
          ? 'Accept open items as an exception'
          : 'Request a correction'}
      </Text>
      <Text style={muted}>
        Check {agreement.deliveries.length} · Version {check.revision} ·{' '}
        {agreement.reviewer}
      </Text>
      <Text selectable style={ink}>
        {check.evidence}
      </Text>
      {exception && (
        <>
          <Text style={muted}>
            This covers every open item below. The original findings stay
            visible. Closing is a separate decision.
          </Text>
          {lines.map(
            (term, i) =>
              check.findings[i] !== 'Matched' && (
                <Text key={i} style={ink}>
                  {check.findings[i]} · {term}
                </Text>
              ),
          )}
        </>
      )}
      {preview ? (
        <>
          <Text style={muted}>
            Visible to {agreement.reviewer} in this review and its history. No
            email or text will be sent.
          </Text>
          <Text style={ink} selectable>
            {message.trim()}
          </Text>
          <SuprButton disabled={busy} onPress={() => onSave(message.trim())}>
            {exception ? 'Record exception' : 'Post to ' + agreement.reviewer}
          </SuprButton>
          <SuprButton
            variant="secondary"
            disabled={busy}
            onPress={() => setPreview(false)}>
            Edit wording
          </SuprButton>
        </>
      ) : (
        <>
          <SuprInput
            label={label}
            accessibilityLabel={label}
            editable={!busy}
            value={message}
            onChangeText={setMessage}
            maxLength={exception ? 800 : 2400}
            multiline
            numberOfLines={6}
            placeholder={
              exception
                ? 'Why is this delivery acceptable?'
                : 'What needs another look?'
            }
          />
          <SuprButton
            disabled={busy || !message.trim()}
            onPress={() => setPreview(true)}>
            {exception ? 'Preview exception' : 'Preview message'}
          </SuprButton>
        </>
      )}
      <SuprButton variant="ghost" disabled={busy} onPress={onCancel}>
        Cancel
      </SuprButton>
    </>
  );
}

export function ReviewNotes({
  delivery,
  reviewer,
}: {
  delivery: Delivery;
  reviewer: string;
}) {
  const {colors} = useSuprTheme();
  const ink = {color: colors.text};
  return (
    <>
      {delivery.correction && (
        <Text style={ink} selectable>
          Correction requested{'\n'}
          {delivery.correction.message}
        </Text>
      )}
      {delivery.correction?.reply && (
        <Text style={ink} selectable>
          {reviewer} replied{'\n'}
          {delivery.correction.reply.message}
        </Text>
      )}
      {delivery.exception && (
        <Text style={ink} selectable>
          Exception recorded{'\n'}
          {delivery.exception.message}
        </Text>
      )}
    </>
  );
}
