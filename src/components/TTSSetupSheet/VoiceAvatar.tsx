import React from 'react';
import {ThreadAvatar} from '../ThreadAvatar';
import type {EngineId, Voice} from '../../services/tts';

/** A voice belongs to the personal Thread; engine logos credit the engine. */
export const VoiceAvatar: React.FC<{
  voice: Pick<Voice, 'id' | 'engine'>;
  size?: number;
  active?: boolean;
}> = ({voice, size = 40, active = false}) => (
  <ThreadAvatar
    size={size}
    paused={!active}
    aiState={active ? 'SPEAKING' : 'IDLE'}
    testID={`voice-thread-${voice.engine}-${voice.id}`}
  />
);

const ENGINE_ACCENTS: Record<EngineId, string> = {
  kitten: '#F29547',
  kokoro: '#6F5CD6',
  supertonic: '#1E4DF6',
  system: '#7B8896',
};
export const getEngineAccent = (engine: EngineId): string =>
  ENGINE_ACCENTS[engine];
export const getEngineTint = (engine: EngineId, opacity: number): string => {
  const hex = getEngineAccent(engine).slice(1);
  return `rgba(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)}, ${opacity})`;
};
