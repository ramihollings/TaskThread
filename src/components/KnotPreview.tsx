import React, {useEffect, useState} from 'react';
import {Alert, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {observer} from 'mobx-react-lite';
import {
  knotPreviewUri,
  type Layout,
  loadKnotPreviews,
  matchedRegions,
  previewLayout,
  removeKnotPreview,
} from '../services/share/previews';
import {SuprButton, useSuprTheme} from './SuprSurface';

type Props = {noteId: string; query?: string; editable?: boolean};

export const KnotPreview = observer(({noteId, ...props}: Props) => {
  useEffect(() => {
    void loadKnotPreviews().catch(() => {});
  }, []);
  const uri = knotPreviewUri(noteId);
  return uri ? (
    <Preview key={noteId} {...props} noteId={noteId} uri={uri} />
  ) : null;
});

function Preview({noteId, uri, query = '', editable}: Props & {uri: string}) {
  const {colors} = useSuprTheme();
  const [layout, setLayout] = useState<Layout>();
  const [expanded, expand] = useState(false);
  useEffect(() => {
    let current = true;
    previewLayout(noteId)
      .then(result => {
        if (current) setLayout(result);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [noteId]);
  const regions = layout ? matchedRegions(layout, query) : [];
  const aspect = layout ? layout.width / layout.height : 1;
  const remove = () =>
    Alert.alert('Remove image preview?', 'Your text will stay in Notebook.', [
      {text: 'Cancel'},
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void removeKnotPreview(noteId).catch(() =>
            Alert.alert('Could not remove this image. Try again.'),
          );
        },
      },
    ]);
  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          expanded ? 'Shrink image preview' : 'Enlarge image preview'
        }
        accessibilityState={{expanded}}
        onPress={() => expand(!expanded)}
        style={[styles.canvas, {backgroundColor: colors.surfaceRaised}]}>
        <View
          style={[
            styles.photo,
            {aspectRatio: aspect, maxWidth: (expanded ? 900 : 180) * aspect},
          ]}>
          <Image
            source={{uri}}
            style={StyleSheet.absoluteFill}
            resizeMethod="resize"
            resizeMode="contain"
          />
          {layout &&
            regions.map(([, x, y, w, h], i) => (
              <View
                key={i}
                pointerEvents="none"
                style={[
                  styles.match,
                  {
                    left: `${(100 * x) / layout.width}%`,
                    top: `${(100 * y) / layout.height}%`,
                    width: `${(100 * w) / layout.width}%`,
                    height: `${(100 * h) / layout.height}%`,
                  },
                ]}
              />
            ))}
        </View>
      </Pressable>
      <View style={styles.line}>
        <Text style={[styles.caption, {color: colors.textMuted}]}>
          {regions.length
            ? 'Text match · on this phone'
            : 'Image · on this phone'}
        </Text>
        {editable && (
          <SuprButton size="sm" variant="ghost" onPress={remove}>
            Remove image
          </SuprButton>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {gap: 4},
  canvas: {alignItems: 'center', borderRadius: 14, overflow: 'hidden'},
  photo: {width: '100%'},
  match: {
    position: 'absolute',
    backgroundColor: 'rgba(255,193,24,0.32)',
    borderColor: '#D59719',
    borderWidth: 1,
    borderRadius: 2,
  },
  caption: {fontSize: 12, flexShrink: 1},
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
});
