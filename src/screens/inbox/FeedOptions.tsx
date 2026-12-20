import React, {useState} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {observer} from 'mobx-react-lite';
import {
  SuprButton,
  SuprSwitch,
  useSuprTheme,
} from '../../components/SuprSurface';
import {MoreOptions} from '../../components/ThreadScaffold';
import {FeedLists} from '../ThreadHome/FeedLists';
import {interests as feed} from '../../services/interests/store';
import {presets, type Source} from '../../services/interests/feed';

export const FeedOptions = observer(
  ({
    allowed,
    added,
    tell,
  }: {
    allowed: boolean;
    added: (text: string) => void;
    tell: (text: string) => void;
  }) => {
    const {colors} = useSuprTheme();
    const muted = {color: colors.textMuted};
    const {sources} = feed.data;
    const [moreTopics, setMoreTopics] = useState(false);
    const availableTopics = presets.filter(
      p => !sources.some(s => s.url === p.url),
    );
    const suggested = availableTopics.filter(p =>
      ['Science', 'Space', 'Environment', 'Food'].includes(p.name),
    );
    async function add(source: Source) {
      if (await feed.refresh(source)) added('Following ' + source.name);
      else tell(feed.notice || 'Couldn’t follow this feed.');
    }
    return (
      <>
        {allowed && (
          <View style={styles.row}>
            {(moreTopics ? availableTopics : suggested).map(p => (
              <SuprButton
                size="sm"
                variant="secondary"
                key={p.url}
                disabled={feed.busy}
                onPress={() => add(p)}>
                {'+ ' + p.name}
              </SuprButton>
            ))}
            {availableTopics.length > suggested.length && (
              <SuprButton
                size="sm"
                variant="ghost"
                onPress={() => setMoreTopics(!moreTopics)}>
                {moreTopics ? 'Fewer topics' : 'More topics'}
              </SuprButton>
            )}
          </View>
        )}
        {feed.notice ? (
          <Text accessibilityRole="alert" style={{color: colors.danger}}>
            {feed.notice}
          </Text>
        ) : null}
        <FeedLists
          sources={sources}
          busy={feed.busy}
          allowed={allowed}
          follow={source => {
            void add(source);
          }}
        />
        {!!sources.length && (
          <Text style={muted}>
            Matches use downloaded stories. Daily on Home checks a chosen feed
            when you open Home, at most once every 24 hours. Background checks
            run about twice a day on unmetered networks for up to four selected
            feeds. Stay on this device clears that permission.
          </Text>
        )}
        {sources.map(s => (
          <View
            key={s.url}
            style={[styles.story, {borderBottomColor: colors.border}]}>
            <MoreOptions title={s.name}>
              <View style={styles.controls}>
                <SuprSwitch
                  checked={!feed.data.mutedFeeds?.includes(s.url)}
                  label="Matches"
                  accessibilityLabel={'Suggest matches from ' + s.name}
                  disabled={feed.busy}
                  onCheckedChange={value => {
                    void feed
                      .suggestFrom(s.url, value)
                      .catch(() => tell('Could not update matches.'));
                  }}
                />
                {feed.canSchedule && (
                  <SuprSwitch
                    label="Background"
                    checked={feed.scheduled.includes(s.url)}
                    disabled={feed.scheduling || feed.busy || !allowed}
                    accessibilityLabel={'Check ' + s.name + ' in background'}
                    onCheckedChange={value => {
                      void feed.schedule(s.url, value);
                    }}
                  />
                )}
                {!feed.scheduled.includes(s.url) &&
                  !feed.data.mutedFeeds?.includes(s.url) && (
                    <SuprSwitch
                      checked={
                        !!feed.data.homeChecks?.some(c => c.url === s.url)
                      }
                      label="Daily on Home"
                      accessibilityLabel={'Check ' + s.name + ' daily on Home'}
                      disabled={
                        feed.busy ||
                        (!allowed &&
                          !feed.data.homeChecks?.some(c => c.url === s.url))
                      }
                      onCheckedChange={value => {
                        void feed
                          .checkOnHome(s.url, value)
                          .catch(() => tell('Could not update daily checks.'));
                      }}
                    />
                  )}
              </View>
              <SuprButton
                size="sm"
                variant="ghost"
                accessibilityLabel={'Unfollow ' + s.name}
                disabled={feed.busy || feed.scheduling}
                onPress={() => {
                  feed.remove(s.url);
                }}>
                Unfollow
              </SuprButton>
            </MoreOptions>
          </View>
        ))}
      </>
    );
  },
);
const styles = StyleSheet.create({
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center'},
  controls: {gap: 6, paddingVertical: 6},
  story: {
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 12,
  },
});
