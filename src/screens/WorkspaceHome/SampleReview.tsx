import React, {useEffect, useState} from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  SuprButton,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import NativeEvidencePlayer from '../../specs/NativeEvidencePlayer';
import {WorkspaceEditor} from '../ProjectsScreen/TaskEditor';

import fence from '../../../firebase/hosting/public/demo/fence.json';
import archive from '../../../firebase/hosting/public/demo/replays.json';

const stamp = (ms: number) => '0:' + (ms / 1000).toFixed(1).padStart(4, '0');
const takes = {
  A: {
    poster: require('../../../firebase/hosting/public/demo/poster-A.jpg'),
    start: 'The pointer rests on the amber sun.',
    change: 'The pointer moves to the teal moon.',
    title: 'The designer kept the wrong symbol.',
    design: 'Use the teal moon',
    status: 'Mismatch',
    action: 'Draft correction',
    note: 'Please switch the sun to the teal moon. Keep “North Pier” and “Decaf” as shown.',
  },
  B: {
    poster: require('../../../firebase/hosting/public/demo/poster-B.jpg'),
    start: 'The pointer rests on the teal moon.',
    change: 'The pointer moves to the amber sun.',
    title: 'All three details match.',
    design: 'Use the amber sun',
    status: 'Matched',
    action: 'Review approval',
    note: 'I approve this sample proof with the amber sun and the wording “North Pier Decaf”.',
  },
  C: {
    poster: require('../../../firebase/hosting/public/demo/poster-C.jpg'),
    start: 'The pointer sits between the labels.',
    change: 'The pointer stays between the sun and the moon.',
    title: 'The client’s choice is unclear.',
    design: 'Confirm the symbol',
    status: 'Unclear',
    action: 'Draft a question',
    note: 'Should we use the amber sun or the teal moon on the North Pier Decaf label?',
  },
} as const;
type Take = keyof typeof takes;
const order: Take[] = ['A', 'B', 'C'];
const choices = [
  ['Looks right', 'check'],
  ['Needs edits', 'pencil-outline'],
  ['Ask first', 'message-processing-outline'],
];
const proof = require('../../../firebase/hosting/public/demo/revision.png');
const s = StyleSheet.create({
  stack: {gap: 10},
  line: {flexDirection: 'row', alignItems: 'center', gap: 8},
  fill: {flex: 1},
  heading: {fontSize: 23, fontWeight: '700', letterSpacing: -0.6},
  strong: {fontSize: 16, fontWeight: '600'},
  small: {fontSize: 13},
  tabs: {flexDirection: 'row', padding: 3, borderRadius: 16},
  tab: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 13,
  },
  frame: {
    width: '100%',
    aspectRatio: 16 / 9,
    overflow: 'hidden',
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: '#2f424b',
  },
  enlarged: {aspectRatio: 1},
  image: {width: '100%', height: '100%', position: 'absolute', top: 0},
  play: {
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 24,
    backgroundColor: '#0b1422ed',
  },
  playText: {color: '#ffffff', fontWeight: '600'},
  zoom: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    padding: 8,
    borderRadius: 22,
    backgroundColor: '#0b1422ed',
  },
  card: {padding: 12, gap: 12, borderWidth: 1, borderRadius: 20},
  choice: {
    flex: 1,
    minHeight: 62,
    padding: 6,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
    borderRadius: 13,
  },
  label: {fontSize: 13, fontWeight: '600', textAlign: 'center'},
  touch: {minHeight: 44, justifyContent: 'center'},
  cue: {minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8},
  spot: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#75ffdd',
    backgroundColor: '#55ffbf18',
    borderRadius: 50,
  },
  symbol: {top: '30%', bottom: '26%', left: '38.5%', right: '38.5%'},
  name: {
    top: '22%',
    bottom: '62%',
    left: '37%',
    right: '37%',
    transform: [{rotate: '-7deg'}],
  },
  roast: {
    top: '67%',
    bottom: '23%',
    left: '43%',
    right: '43%',
    transform: [{rotate: '-5deg'}],
  },
});

type Props = {onClose: () => void; onStart: () => void};

// Session-only. No draft storage, account, file permissions or cloud client.
export function SampleReview({onClose, onStart}: Props) {
  const [invoice, setInvoice] = useState(false);
  const [take, setTake] = useState<Take>('A');
  const [notes, setNotes] = useState<Partial<Record<Take, string>>>({});
  if (invoice)
    return (
      <FenceReview
        onClose={onClose}
        onBack={() => setInvoice(false)}
        onStart={onStart}
      />
    );
  return (
    <ReviewTake
      onInvoice={() => setInvoice(true)}
      key={take}
      take={take}
      onSelect={setTake}
      note={notes[take] ?? takes[take].note}
      onEdit={value => setNotes(prev => ({...prev, [take]: value}))}
      onClose={onClose}
      onStart={onStart}
    />
  );
}

function FenceReview({onClose, onStart, onBack}: Props & {onBack: () => void}) {
  const {colors: c} = useSuprTheme();
  const [signed, setSigned] = useState(false);
  const [checked, setChecked] = useState(false);
  const [drafts, setDrafts] = useState({
    ask: fence.ask,
    acknowledge: fence.acknowledge,
  });
  const reply = signed ? 'acknowledge' : 'ask';
  const total = (units: number) => units * fence.rate + fence.haul;
  const extra = total(fence.billed) - total(fence.quantity);
  const ink = {color: c.text};
  const muted = {color: c.textMuted};
  return (
    <WorkspaceEditor
      title="Fence invoice"
      error={null}
      busy={false}
      onClose={onClose}>
      <View style={s.stack}>
        <Text style={[s.small, {color: c.brand}]}>FIELD WORK / PRACTICE</Text>
        <Text accessibilityRole="header" style={[s.heading, ink]}>
          {fence.title}
        </Text>
        <View style={[s.card, {borderColor: c.border}]}>
          <Text style={[s.strong, ink]}>
            Accepted quote · ${total(fence.quantity)}
          </Text>
          <Text style={muted}>{fence.quote}</Text>
          <Text style={[s.strong, ink]}>Invoice · ${total(fence.billed)}</Text>
          <Text style={muted}>
            {fence.billed} cedar panels × ${fence.rate} + ${fence.haul}{' '}
            haul-away
          </Text>
        </View>
        {!checked ? (
          <SuprButton onPress={() => setChecked(true)}>
            Compare totals
          </SuprButton>
        ) : (
          <>
            <View style={[s.card, {borderColor: c.brand}]}>
              <View style={s.line}>
                <ThreadAvatar size={64} paused />
                <Text
                  accessibilityLiveRegion="polite"
                  style={[s.strong, ink, s.fill]}>
                  {signed
                    ? 'Matches revised order'
                    : '$' + extra + ' needs approval'}
                </Text>
              </View>
              {signed && <Text style={ink}>{fence.change}</Text>}
              <Text style={muted}>{signed ? fence.match : fence.question}</Text>
            </View>
            <SuprButton variant="secondary" onPress={() => setSigned(!signed)}>
              {signed ? 'Remove change order' : 'Add signed change order'}
            </SuprButton>
            <SuprInput
              label="Your reply"
              accessibilityLabel="Your reply"
              value={drafts[reply]}
              onChangeText={value =>
                setDrafts(prev => ({...prev, [reply]: value}))
              }
              multiline
              numberOfLines={5}
              maxLength={800}
            />
            <SuprButton onPress={onStart}>Start my own recap</SuprButton>
          </>
        )}
        <Text style={muted}>
          Practice with sample figures. Calculated on this device. Nothing is
          sent, paid or saved.
        </Text>
        <SuprButton variant="ghost" onPress={onBack}>
          Back to the design video
        </SuprButton>
      </View>
    </WorkspaceEditor>
  );
}

function ReviewTake({
  onInvoice,
  take,
  onSelect,
  note,
  onEdit,
  onClose,
  onStart,
}: Props & {
  onInvoice: () => void;
  take: Take;
  onSelect: (value: Take) => void;
  note: string;
  onEdit: (value: string) => void;
}) {
  const {colors: c} = useSuprTheme();
  const ink = {color: c.text},
    muted = {color: c.textMuted};
  const accent = c.brand;
  const [answer, setAnswer] = useState('');
  const [transcript, setTranscript] = useState(false);
  const [seen, setSeen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [cue, setCue] = useState<number>();
  const [editing, setEditing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceFailed, setVoiceFailed] = useState(false);
  useEffect(() => () => NativeEvidencePlayer?.stopSampleVoice(), []);
  const toggleVoice = async () => {
    if (!NativeEvidencePlayer) return;
    if (speaking) return NativeEvidencePlayer.stopSampleVoice();
    setSpeaking(true);
    setVoiceFailed(false);
    try {
      await NativeEvidencePlayer.speakSample(take);
    } catch {
      setVoiceFailed(true);
    } finally {
      setSpeaking(false);
    }
  };
  const example = takes[take];
  const [expanded, expand] = useState<number | null>(0);
  const [confirmed, setConfirmed] = useState(false);
  const [checklist, showChecklist] = useState(false);
  const recording = archive.takes.find(entry => entry.take === take)!;
  const findings = recording.suggestions;
  const verdict = findings.some(item => item.status === 'Discrepancy')
    ? 'Needs edits'
    : findings.every(item => item.status === 'Matched')
      ? 'Looks right'
      : 'Ask first';
  const cues = [
    {
      time: '0:03',
      ms: 2340,
      term: example.design,
      status: example.status,
      spot: s.symbol,
      detail: example.change + ' The proof shows the amber sun.',
    },
    {
      time: '0:06',
      ms: 5400,
      term: 'Keep North Pier',
      status: 'Matched',
      spot: s.name,
      detail: 'The name still reads “North Pier” above the sun.',
    },
    {
      time: '0:07',
      ms: 6970,
      term: 'Change Coffee to Decaf',
      status: 'Matched',
      spot: s.roast,
      detail: 'The word below the waves now reads “Decaf”.',
    },
  ];
  const play = async (time = 0) => {
    try {
      if (!NativeEvidencePlayer) throw new Error();
      NativeEvidencePlayer.stopSampleVoice();
      await NativeEvidencePlayer.playSample(take, time);
      setFailed(false);
      setSeen(true);
    } catch {
      setFailed(true);
      setAnswer('');
      setCue(undefined);
      setTranscript(true);
    }
  };
  const ready = seen && loaded && !failed && !missing;
  const available = ready && !!answer;
  const close = () => (editing ? setEditing(false) : onClose());
  if (editing)
    return (
      <WorkspaceEditor
        title="Sample reply"
        busy={false}
        error={null}
        onClose={close}>
        <Text style={[s.strong, ink]}>{example.title}</Text>
        <SuprInput
          label="Your reply"
          accessibilityLabel="Your reply"
          value={note}
          onChangeText={onEdit}
          maxLength={800}
          numberOfLines={5}
          multiline
        />
        <Text style={muted}>
          Only here while this example is open. Nothing gets sent.
        </Text>
        <SuprButton onPress={close}>Back to review</SuprButton>
        <SuprButton variant="ghost" onPress={() => onEdit(example.note)}>
          Reset reply
        </SuprButton>
      </WorkspaceEditor>
    );
  return (
    <WorkspaceEditor
      title="Sample review"
      busy={false}
      error={null}
      onClose={close}>
      <View style={s.stack}>
        <View style={s.line}>
          <Text style={[s.small, s.fill, {color: accent}]}>NORTH PIER</Text>
          <SuprButton size="sm" variant="ghost" onPress={onInvoice}>
            Try the fence invoice
          </SuprButton>
        </View>
        <Text accessibilityRole="header" style={[s.heading, ink]}>
          Did the designer get it right?
        </Text>
        <Text style={muted}>
          Follow the pointer. The client and Thread use AI voices.
        </Text>
        <View style={[s.tabs, {backgroundColor: c.surfaceRaised}]}>
          {order.map(id => (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityState={{selected: id === take}}
              style={[s.tab, id === take && {backgroundColor: accent}]}
              onPress={() => onSelect(id)}>
              <Text
                style={[
                  s.label,
                  {color: id === take ? c.brandForeground : c.text},
                ]}>
                Take {id}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={s.line}>
          <Text style={[s.fill, s.strong, ink]}>Client feedback</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{expanded: transcript}}
            style={s.touch}
            onPress={() => {
              setTranscript(!transcript);
              setSeen(true);
            }}>
            <Text style={{color: accent}}>
              {transcript ? 'Hide transcript' : 'Transcript'}
            </Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Play feedback"
          style={s.frame}
          onPress={() => play()}>
          <Image style={s.image} source={example.poster} resizeMode="cover" />
          <View style={[s.play, s.line]}>
            <Icon name="play" size={19} color="#80f5da" />
            <Text style={s.playText}>
              {failed ? 'Retry feedback' : 'Play feedback'} · 0:10
            </Text>
          </View>
        </Pressable>
        {transcript && (
          <View style={s.stack}>
            <Text style={ink}>
              0:00 “I was thinking of this one.” {example.start}
            </Text>
            <Text style={ink}>
              0:02 “Actually, use this one instead.” {example.change}
            </Text>
            <Text style={ink}>
              0:06 “Keep North Pier. Change coffee to decaf.”
            </Text>
          </View>
        )}
        <View style={s.line}>
          <Text style={[s.strong, s.fill, ink]}>Delivered proof</Text>
          <Text style={muted}>Revision 01</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={zoom ? 'Show full proof' : 'Enlarge proof'}
          accessibilityHint="The proof shows an amber sun with North Pier above and Decaf below."
          onPress={() => setZoom(!zoom)}
          style={[s.frame, zoom && s.enlarged]}>
          <Image
            testID="sample-label"
            source={proof}
            style={s.image}
            resizeMode="cover"
            onLoad={() => setLoaded(true)}
            onError={() => {
              setMissing(true);
              setAnswer('');
            }}
          />
          {available && cue !== undefined && !zoom && (
            <View style={[s.spot, cues[cue].spot]} />
          )}
          <View style={s.zoom}>
            <Icon
              name={zoom ? 'fullscreen-exit' : 'fullscreen'}
              size={19}
              color="white"
            />
          </View>
        </Pressable>
        {available && cue !== undefined && (
          <Text accessibilityLiveRegion="polite" style={ink}>
            {cues[cue].detail}
          </Text>
        )}
      </View>
      {failed || missing ? (
        <Text accessibilityRole="alert" style={ink}>
          {missing
            ? 'The label couldn’t load. Reopen the example to retry.'
            : 'The clip couldn’t play. Read the transcript and retry playback to check this take.'}
        </Text>
      ) : (
        <View
          style={[s.card, {borderColor: c.border, backgroundColor: c.surface}]}>
          <View style={s.line}>
            <ThreadAvatar
              size={60}
              aiState={speaking ? 'SPEAKING' : 'IDLE'}
              paused={!speaking}
            />
            <View style={s.fill}>
              <Text accessibilityLiveRegion="polite" style={[s.strong, ink]}>
                {available ? example.title : 'What’s your call?'}
              </Text>
              <Text style={[s.small, muted]}>
                {available
                  ? 'You chose “' +
                    answer +
                    '”. ' +
                    (verdict === answer
                      ? 'That fits the evidence.'
                      : 'Check the pointer again.')
                  : !seen
                    ? 'Play the clip or read the transcript first.'
                    : !loaded
                      ? 'Loading the label…'
                      : 'Choose to reveal the saved Astra review.'}
              </Text>
            </View>
          </View>
          {available ? (
            <View style={s.stack}>
              <Text style={muted}>
                {example.change} The proof shows the sun.
              </Text>
              {NativeEvidencePlayer && (
                <SuprButton size="sm" variant="secondary" onPress={toggleVoice}>
                  {speaking ? 'Stop voice' : 'Hear Thread'}
                </SuprButton>
              )}
              {voiceFailed && (
                <Text accessibilityRole="alert" style={muted}>
                  Voice unavailable. Read the findings below.
                </Text>
              )}
              <View style={s.line}>
                <Text
                  style={[s.strong, s.fill, ink]}
                  accessibilityRole="header">
                  {checklist ? 'Sample checklist' : 'Saved Astra review'}
                </Text>
                <Pressable
                  style={s.touch}
                  accessibilityRole="button"
                  onPress={() => showChecklist(!checklist)}>
                  <Text style={{color: accent}}>
                    {checklist ? 'See saved review' : 'See checklist'}
                  </Text>
                </Pressable>
              </View>
              {!checklist && (
                <Text style={[s.small, muted]}>
                  {recording.model} · Saved with this clip. Tap a finding for
                  the evidence.
                </Text>
              )}
              {!checklist
                ? findings.map((item, i) => (
                    <View
                      key={item.term}
                      style={[s.cue, s.stack, {borderColor: c.border}]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{expanded: expanded === i}}
                        onPress={() => expand(expanded === i ? null : i)}
                        style={[s.line, s.touch]}>
                        <View style={[s.fill, s.stack]}>
                          <Text
                            style={[
                              s.small,
                              {
                                color:
                                  item.status === 'Matched'
                                    ? c.textMuted
                                    : accent,
                              },
                            ]}>
                            {item.status}
                          </Text>
                          <Text style={[s.small, muted]}>
                            {item.status === 'Needs clarification'
                              ? 'Unclear'
                              : 'Requested'}
                          </Text>
                          <Text style={[s.strong, ink]}>{item.term}</Text>
                        </View>
                        <Icon
                          name={expanded === i ? 'chevron-up' : 'chevron-down'}
                          size={22}
                          color={accent}
                        />
                      </Pressable>
                      {expanded === i && (
                        <>
                          <Text style={muted}>{item.source}</Text>
                          <Pressable
                            accessibilityRole="button"
                            style={[s.line, s.touch]}
                            onPress={() => {
                              setZoom(false);
                              setCue(i);
                              play(item.startMs);
                            }}>
                            <Icon
                              name="play-circle-outline"
                              size={22}
                              color={accent}
                            />
                            <Text style={{color: accent}}>
                              Replay {stamp(item.startMs)} – {stamp(item.endMs)}
                            </Text>
                          </Pressable>
                          <Text style={[s.small, muted]}>{item.location}</Text>
                          <Text style={ink}>{item.observation}</Text>
                          {!!item.next && <Text style={ink}>{item.next}</Text>}
                        </>
                      )}
                    </View>
                  ))
                : cues.map((item, i) => (
                    <Pressable
                      key={item.time}
                      style={[s.cue, s.line, {borderColor: c.border}]}
                      accessibilityRole="button"
                      accessibilityState={{selected: cue === i}}
                      onPress={() => {
                        setZoom(false);
                        setCue(i);
                        play(item.ms);
                      }}>
                      <Icon
                        name="play-circle-outline"
                        size={20}
                        color={accent}
                      />
                      <Text style={{color: accent}}>{item.time}</Text>
                      <Text style={[s.fill, ink]}>{item.term}</Text>
                      <Text
                        style={[
                          s.label,
                          {
                            color:
                              item.status === 'Matched' ? c.textMuted : c.brand,
                          },
                        ]}>
                        {item.status}
                      </Text>
                    </Pressable>
                  ))}
              <SuprButton
                onPress={() => {
                  NativeEvidencePlayer?.stopSampleVoice();
                  setEditing(true);
                }}>
                {example.action}
              </SuprButton>
              <View style={[s.cue, s.stack, {borderColor: c.border}]}>
                <Text style={[s.small, muted]}>
                  Extra example · Outside the recording
                </Text>
                <Text style={[s.strong, ink]}>
                  “Maybe make the logo bigger.”
                </Text>
                <Text style={ink}>
                  {confirmed
                    ? 'Requested · Include in the draft.'
                    : 'Suggested · Ask before adding this to the draft.'}
                </Text>
                <SuprButton
                  size="sm"
                  variant="ghost"
                  onPress={() => setConfirmed(!confirmed)}>
                  {confirmed
                    ? 'Undo confirmation'
                    : 'Simulate client confirmation'}
                </SuprButton>
              </View>
              {take !== 'C' && (
                <SuprButton
                  variant="secondary"
                  onPress={() => onSelect(take === 'A' ? 'B' : 'C')}>
                  {take === 'A' ? 'Compare Take B' : 'Compare Take C'}
                </SuprButton>
              )}
              <SuprButton
                size="sm"
                variant="ghost"
                onPress={() => {
                  NativeEvidencePlayer?.stopSampleVoice();
                  setAnswer('');
                  setCue(undefined);
                }}>
                Choose again
              </SuprButton>
            </View>
          ) : (
            <View style={s.line}>
              {choices.map(([label, icon]) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  disabled={!ready}
                  accessibilityState={{disabled: !ready}}
                  style={[s.choice, {backgroundColor: c.surfaceRaised}]}
                  onPress={() => setAnswer(label)}>
                  <Icon
                    name={icon}
                    size={19}
                    color={ready ? accent : c.textMuted}
                  />
                  <Text style={[s.label, ready ? ink : muted]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}
      <Text style={[s.small, muted]}>
        Practice with AI voices and saved GPT-6.3 Astra results. No uploads or
        live requests.
      </Text>
      <SuprButton variant="secondary" onPress={onStart}>
        Start my own recap
      </SuprButton>
    </WorkspaceEditor>
  );
}
