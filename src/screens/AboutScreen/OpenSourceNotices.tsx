import React, {useEffect, useState} from 'react';
import {Alert, Linking, Platform, StyleSheet, View} from 'react-native';
import {readFileAssets} from '@dr.pogodin/react-native-fs';
import {Button, Text} from 'react-native-paper';
import {Sheet} from '../../components/Sheet';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {SuprChip} from '../../components/SuprSurface';

const credits =
  'https://github.com/ramihollings/TaskThread/blob/main/ATTRIBUTION.md';
const notices = [
  ['Task Thread', 'task-thread-MIT.txt'],
  ['Fabric', 'fabric-MIT.txt'],
  ['Fonts', 'fonts-OFL.txt'],
  ['PDFBox', 'pdfbox-android-NOTICE.txt'],
  ['PDFBox license', 'pdfbox-android-LICENSE.txt'],
] as const;

function openCredits() {
  void Linking.openURL(credits).catch(() =>
    Alert.alert('Credits on GitHub', credits),
  );
}

function Notice({file}: {file: string}) {
  const [text, setText] = useState('Loading…');
  useEffect(() => {
    let active = true;
    void readFileAssets('licenses/' + file, 'utf8').then(
      content => {
        if (active) setText(content);
      },
      () => {
        if (active)
          setText('Couldn’t open this notice. Use the credits link above.');
      },
    );
    return () => {
      active = false;
    };
  }, [file]);
  return (
    <Text selectable variant="bodyMedium">
      {text}
    </Text>
  );
}

export function OpenSourceNotices() {
  const [index, select] = useState<number>();
  return (
    <>
      <WorkspaceLink
        title="MIT license & credits"
        icon="license"
        description=""
        onPress={() => (Platform.OS === 'android' ? select(0) : openCredits())}
      />
      {index !== undefined && (
        <Sheet title="Open source" isVisible onClose={() => select(undefined)}>
          <Sheet.ScrollView contentContainerStyle={styles.content}>
            <View style={styles.choices}>
              {notices.map(([name], i) => (
                <SuprChip
                  key={name}
                  selected={index === i}
                  onPress={() => select(i)}>
                  {name}
                </SuprChip>
              ))}
            </View>
            <Button onPress={openCredits}>Project credits on GitHub</Button>
            <Notice key={index} file={notices[index][1]} />
          </Sheet.ScrollView>
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  content: {padding: 20, paddingBottom: 48, gap: 12},
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
});
