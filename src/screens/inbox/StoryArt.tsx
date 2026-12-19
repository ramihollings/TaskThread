import React, {memo, useEffect, useState, useSyncExternalStore} from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import {publicPage} from '../../services/reader/article';
import {readPublic} from '../../services/interests/store';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';

type Props = {
  title: string;
  kind: string;
  url?: string;
  automatic: boolean;
  compact?: boolean;
  reuse?: boolean;
};

// Small, deterministic covers. The subject picks a palette and the title
// shifts the light and horizon. Decorative art never contacts a provider.
const palettes = [
  ['#132856', '#8D7DEC', '#F7CBF9', '#624EA8', '#231F5B'],
  ['#094865', '#60D4CF', '#FFE599', '#1B868B', '#08384E'],
  ['#492C6B', '#EE8684', '#FFEEB2', '#AE4F6B', '#421B49'],
  ['#173062', '#407CE5', '#6AF9F5', '#2749A3', '#0F204A'],
  ['#1C334D', '#DF8CA3', '#FFBD85', '#765389', '#29224A'],
];

const Illustration = memo(({title, kind}: Pick<Props, 'title' | 'kind'>) => {
  let seed = 0;
  for (const letter of (kind + title).slice(0, 180))
    seed = (seed * 31 + letter.charCodeAt(0)) % 4294967296;
  const topic = (kind + ' ' + title).toLowerCase();
  const index = /\b(space|moon|stars?|astro\w*|nasa)\b/.test(topic)
    ? 0
    : /\b(environment|climate|earth|ocean|nature|water|travel)\b/.test(topic)
      ? 1
      : /\b(food|pdf|book|music|culture)\b/.test(topic)
        ? 2
        : /\b(tech|android|computer|ai|science|code)\b/.test(topic)
          ? 3
          : /\b(mail|newsletters?|email)\b/.test(topic)
            ? 4
            : seed % palettes.length;
  const [night, sky, light, hill, ink] = palettes[index];
  const id = 'art' + React.useId().replace(/[^a-z0-9]/gi, '');
  const mail = /^(?:email|newsletter)$/i.test(kind);
  const paper = /^(?:pdf|file|text)$/i.test(kind);
  const x = mail || paper ? 180 : 130 + (seed % 100);
  const y = mail || paper ? 68 : 64 + (Math.floor(seed / 256) % 28);
  const rise = Math.floor(seed / 4096) % 45;
  const orbit = !mail && !paper && (index === 0 || index === 3);
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 360 202.5"
      preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id={id} x1="18%" y1="0%" x2="36%" y2="84%">
          <Stop offset="0" stopColor={night} />
          <Stop offset=".7" stopColor={sky} />
          <Stop offset="1" stopColor={light} />
        </LinearGradient>
        <LinearGradient id={id + 'sun'} x1="0%" y1="0%" x2="40%" y2="100%">
          <Stop offset="0" stopColor="#FFFDF2" />
          <Stop offset=".52" stopColor={light} />
          <Stop offset="1" stopColor={orbit ? hill : sky} />
        </LinearGradient>
      </Defs>
      <Rect width="360" height="204" fill={'url(#' + id + ')'} />
      <Path
        fill="none"
        stroke={light}
        opacity={0.6}
        strokeWidth="1.6"
        strokeLinecap="round"
        d={Array.from(
          {length: 18},
          (_, i) =>
            'M' +
            (((i * 101 + seed) % 348) + 5) +
            ' ' +
            (((i * i * 13 + rise) % 89) + 5) +
            'h.2',
        ).join(' ')}
      />
      <Circle cx={x} cy={y} r={70} fill={light} opacity={0.08} />
      <Circle cx={x} cy={y} r={53} fill={light} opacity={0.13} />
      {mail || paper ? (
        <G transform={`translate(180 67) rotate(${mail ? -9 : 8})`}>
          {mail ? (
            <>
              <Path d="M-45 -14L0 -45L45 -14V31H-45Z" fill={ink} />
              <Rect
                x={-33}
                y={-30}
                width={66}
                height={56}
                rx={4}
                fill="#FFF9EA"
              />
              <Path d="M-23 -19H20M-23 -10H7" stroke={hill} strokeWidth={3} />
              <Path d="M-45 -14L0 12L45 -14V31H-45Z" fill={light} />
              <Path d="M-45 31L0 4L45 31Z" fill={sky} />
            </>
          ) : (
            <>
              <Rect
                x={-32}
                y={-36}
                width={62}
                height={78}
                rx={4}
                fill={ink}
                transform="rotate(-24)"
              />
              <Path
                d="M-31 -42H14L31 -25V36H-31Z"
                fill={'url(#' + id + 'sun)'}
              />
              <Path d="M14 -42V-25H31Z" fill={hill} />
              <Path
                d="M-19 -15H7M-19 -5H18M-19 5H12"
                stroke={ink}
                strokeWidth={3}
              />
              <Path d="M6 19H19" stroke={hill} strokeWidth={7} />
            </>
          )}
        </G>
      ) : (
        <Circle cx={x} cy={y} r={39} fill={'url(#' + id + 'sun)'} />
      )}
      {orbit ? (
        <>
          <Ellipse
            cx={x}
            cy={y}
            rx={81}
            ry={17}
            rotation={-18}
            originX={x}
            originY={y}
            stroke={light}
            strokeWidth={1.5}
            fill="none"
          />
          <Circle cx={x + 77} cy={y - 25} r={4} fill={light} />
        </>
      ) : (
        <Path
          d={`M-5 83 L67 117 L112 90 L176 130 L248 ${98 - rise} L300 96 L336 81 L365 94 V204 H-5 Z`}
          fill={hill}
          opacity={0.58}
        />
      )}
      <Path
        d={`M-5 ${78 + rise} Q75 164 157 121 T365 105 V204 H-5Z`}
        fill={hill}
      />
      <Path
        d={`M-5 162 C76 ${70 + rise} 168 210 265 130 Q323 91 365 125 V204 H-5Z`}
        fill={ink}
      />
      <Path
        d={`M-5 120 C96 191 242 ${35 + rise} 365 161 V204 H-5Z`}
        fill={night}
        opacity={0.72}
      />
      <Path
        d={Array.from(
          {length: 7},
          (_, i) =>
            `M-4 ${120 + i * 8} C96 ${191 - i} 242 ${35 + rise + i * 19} 365 ${161 + i * 5}`,
        ).join(' ')}
        fill="none"
        stroke={light}
        strokeWidth=".85"
        opacity={0.48}
      />
      <Path
        d={`M-4 170 Q103 ${107 + rise} 199 159 T365 136`}
        fill="none"
        stroke={light}
        strokeWidth={1.5}
      />
      <Circle cx={199} cy={159} r={3} fill={light} />
    </Svg>
  );
});

// Keep a hard bound across all cards, including long non-virtualized lists.
// Image bytes live in RAM only and are dropped when local-only is enabled.
const frames = new Map<string, string>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function store(url: string, data?: string) {
  frames.delete(url);
  if (data) frames.set(url, data);
  let bytes = 0;
  let count = 0;
  for (const [key, value] of [...frames].reverse()) {
    bytes += value.length;
    if (++count > 8 || bytes > 8_000_000) frames.delete(key);
  }
  listeners.forEach(listener => listener());
}
subscribeContentPolicy(() => {
  if (!isContentNetworkAllowed()) {
    frames.clear();
    listeners.forEach(listener => listener());
  }
});

function Preview({
  url,
  automatic,
  compact,
  title,
  reuse,
}: Props & {url: string}) {
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<'ready' | 'loading' | 'failed'>('ready');
  const requested = automatic || attempt > 0;
  const uri = useSyncExternalStore(subscribe, () => frames.get(url));
  useEffect(() => {
    if (!requested || frames.has(url)) return;
    const controller = new AbortController();
    setStatus('loading');
    readPublic(url, true, controller.signal)
      .then(image => {
        if (controller.signal.aborted) return;
        if (
          !/^data:image\/(?:jpeg|png|webp);base64,/.test(image) ||
          image.length > 2_800_000
        )
          throw Error();
        store(url, image);
        setStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('failed');
      });
    return () => controller.abort();
  }, [url, requested, attempt]);

  if ((requested || reuse) && uri) {
    return (
      <Image
        accessibilityLabel="Story preview"
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        resizeMethod="resize"
        fadeDuration={150}
        source={{uri}}
        onError={() => {
          store(url);
          setStatus('failed');
        }}
      />
    );
  }
  const loading = requested && status === 'loading';
  const label = loading
    ? 'Loading…'
    : requested && status === 'failed'
      ? 'Retry image'
      : 'Show image';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label + ' for ' + title}
      accessibilityHint="Loads a preview from the publisher’s image host"
      disabled={loading}
      onPress={event => {
        event?.stopPropagation?.();
        retry(n => n + 1);
      }}
      style={({pressed}) => [
        styles.button,
        compact && styles.small,
        pressed && styles.pressed,
      ]}>
      <Svg
        width={19}
        height={19}
        viewBox="0 0 24 24"
        stroke="#FFFFFF"
        strokeWidth={1.7}
        fill="none"
        strokeLinejoin="round">
        {status === 'failed' ? (
          <Path d="M4 4V10H10 M4 10A8 8 0 1 1 5 16" />
        ) : (
          <>
            <Rect x={3} y={4} width={18} height={16} rx={3} />
            <Circle cx={9} cy={10} r={1.4} />
            <Path d="M3 17L8 13L12 16L16 11L21 16" />
          </>
        )}
      </Svg>
      {!compact || loading ? (
        <Text style={styles.label}>{compact ? '…' : label}</Text>
      ) : null}
    </Pressable>
  );
}

function RemotePreview(props: Props & {url: string}) {
  const allowed = useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
  );
  const visible = useScreenVisible();
  return allowed && visible ? <Preview key={props.url} {...props} /> : null;
}

export const StoryArt = memo((props: Props) => {
  const url = props.url && publicPage(props.url);
  return (
    <View style={props.compact ? styles.thumb : styles.hero}>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}>
        <Illustration title={props.title} kind={props.kind} />
      </View>
      {!!url && <RemotePreview {...props} url={url} />}
    </View>
  );
});

const styles = StyleSheet.create({
  hero: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 18,
    overflow: 'hidden',
  },
  thumb: {width: 82, height: 82, borderRadius: 14, overflow: 'hidden'},
  button: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: 'rgba(8,16,37,0.85)',
  },
  small: {right: 4, bottom: 4, minWidth: 44, paddingHorizontal: 8, gap: 2},
  pressed: {backgroundColor: '#243459'},
  label: {fontSize: 13, fontWeight: '600', color: '#FFFFFF'},
});
