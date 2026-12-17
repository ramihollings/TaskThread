import React, {useState} from 'react';
import {Share, Text} from 'react-native';
import {
  SuprButton,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {lines, reply} from '../../../firebase/hosting/public/recap';
import type {DeviceCheck} from './privateDrafts';

export function ReviewReply({check}: {check: DeviceCheck}) {
  const {colors} = useSuprTheme();
  const [draft, edit] = useState<string>();
  const [failed, fail] = useState(false);
  const pending = check.findings.filter(f => f !== 'Matched').length;
  return (
    <>
      <Text accessibilityRole="header" style={{color: colors.text}}>
        {pending
          ? pending + ' of ' + check.findings.length + ' to follow up on'
          : 'You marked every item as matched'}
      </Text>
      {draft === undefined ? (
        <SuprButton
          variant="secondary"
          onPress={() => edit(reply(lines(check.terms), check.findings))}>
          {pending ? 'Draft follow-up' : 'Draft thank-you'}
        </SuprButton>
      ) : (
        <>
          <SuprInput
            label="Your reply"
            accessibilityLabel="Your reply"
            multiline
            value={draft}
            onChangeText={edit}
          />
          <Text style={{color: colors.textMuted}}>
            Only the text above goes to the share sheet. Choose where to send
            it.
          </Text>
          {failed && (
            <Text accessibilityRole="alert" style={{color: colors.danger}}>
              Could not open sharing. Your reply is still here.
            </Text>
          )}
          <SuprButton
            disabled={!draft.trim()}
            onPress={() => {
              fail(false);
              void Share.share({message: draft.trim()}).catch(() => fail(true));
            }}>
            Open share sheet
          </SuprButton>
          <SuprButton variant="ghost" onPress={() => edit(undefined)}>
            Discard reply
          </SuprButton>
        </>
      )}
    </>
  );
}
