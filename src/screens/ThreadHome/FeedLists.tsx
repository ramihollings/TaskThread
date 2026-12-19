import React, {useState} from 'react';
import {Alert, Share, StyleSheet, Text, View} from 'react-native';
import {
  SuprButton,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {MAX_FEEDS, type Source} from '../../services/interests/feed';
import {
  exportOpml,
  maxOpmlLength,
  parseOpml,
} from '../../services/interests/opml';

type Props = {
  sources: Source[];
  busy: boolean;
  allowed: boolean;
  follow: (source: Source) => void;
};

export function FeedLists({sources, busy, allowed, follow}: Props) {
  const [open, toggle] = useState(false);
  const [input, type] = useState('');
  const [preview, show] = useState<Source[]>([]);
  const [limit, expand] = useState(8);
  const [notice, tell] = useState('');
  const {colors} = useSuprTheme();
  const muted = {color: colors.textMuted};

  function clear() {
    type('');
    show([]);
    expand(8);
    tell('');
  }
  function review() {
    clear();
    try {
      const feeds = parseOpml(input.trim());
      show(feeds);
      if (!feeds.length) tell('No public HTTPS feeds found.');
    } catch {
      tell('Paste a complete OPML list up to 128K characters.');
    }
  }
  function share() {
    const {message, urls} = exportOpml(sources);
    if (!urls.length) return tell('No public HTTPS feeds to share.');
    Alert.alert(
      'Share this feed list?',
      'These addresses reveal your interests. Check each one for private links before sharing.\n\n' +
        urls.join('\n'),
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Share OPML',
          onPress: () => {
            void Share.share({message}).catch(() =>
              tell('Couldn’t open the share sheet.'),
            );
          },
        },
      ],
    );
  }

  if (!open)
    return (
      <SuprButton size="sm" variant="ghost" onPress={() => toggle(true)}>
        Feed lists · OPML
      </SuprButton>
    );

  return (
    <>
      <Text style={muted}>
        Review the list offline. Tap Follow to contact a publisher. Search
        queries and private-looking addresses are skipped.
      </Text>
      {preview.length ? (
        <>
          <Text accessibilityLiveRegion="polite" style={muted}>
            {preview.length} {preview.length === 1 ? 'feed' : 'feeds'} found ·{' '}
            {sources.length} of {MAX_FEEDS} slots used
          </Text>
          {preview.slice(0, limit).map(source => {
            const followed = sources.some(s => s.url === source.url);
            return (
              <View key={source.url} style={styles.row}>
                <Text selectable style={{color: colors.text}}>
                  {source.url}
                </Text>
                <SuprButton
                  size="sm"
                  variant="secondary"
                  disabled={
                    followed || busy || !allowed || sources.length >= MAX_FEEDS
                  }
                  accessibilityLabel={
                    (followed ? 'Following ' : 'Follow ') + source.url
                  }
                  onPress={() => follow(source)}>
                  {followed ? 'Following' : 'Follow'}
                </SuprButton>
              </View>
            );
          })}
          {limit < preview.length && (
            <SuprButton
              size="sm"
              variant="ghost"
              onPress={() => expand(limit + 8)}>
              Show more feeds
            </SuprButton>
          )}
          <SuprButton size="sm" variant="ghost" onPress={clear}>
            Preview another list
          </SuprButton>
        </>
      ) : (
        <>
          <SuprInput
            accessibilityLabel="OPML text"
            placeholder="Paste an OPML list"
            multiline
            maxLength={maxOpmlLength + 1}
            inputStyle={styles.input}
            value={input}
            onChangeText={type}
          />
          <SuprButton
            size="sm"
            disabled={!input.trim() || input.length > maxOpmlLength}
            onPress={review}>
            Preview feeds
          </SuprButton>
          {input.length > maxOpmlLength && (
            <Text style={muted}>
              Use a smaller list, up to 128K characters.
            </Text>
          )}
          {!!sources.length && (
            <SuprButton
              size="sm"
              variant="outline"
              disabled={busy}
              onPress={share}>
              Export followed feeds
            </SuprButton>
          )}
        </>
      )}
      {!!notice && (
        <Text accessibilityRole="alert" style={{color: colors.danger}}>
          {notice}
        </Text>
      )}
      <SuprButton
        size="sm"
        variant="ghost"
        onPress={() => {
          clear();
          toggle(false);
        }}>
        Close feed lists
      </SuprButton>
    </>
  );
}

const styles = StyleSheet.create({row: {gap: 4}, input: {maxHeight: 140}});
