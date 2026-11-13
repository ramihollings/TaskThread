import type SpeechModule from '@pocketpalai/react-native-speech';
import type {TTSEngine as TTSEngineType} from '@pocketpalai/react-native-speech';

type SpeechPackage = {
  default: typeof SpeechModule;
  TTSEngine: typeof TTSEngineType;
};

// @pocketpalai/react-native-speech evaluates TurboSpeech.getConstants()
// eagerly on import, which constructs RNSpeechModule and initializes
// Android's TextToSpeech + AudioFocusManager during bundle startup.
// Lazy-loading defers native initialization until TTS is actually used.
let cachedSpeechPackage: SpeechPackage | null = null;

function getSpeechPackage(): SpeechPackage {
  if (!cachedSpeechPackage) {
    cachedSpeechPackage =
      require('@pocketpalai/react-native-speech') as SpeechPackage;
  }
  return cachedSpeechPackage;
}

export function getSpeech(): typeof SpeechModule {
  return getSpeechPackage().default;
}

export function getTTSEngine(): typeof TTSEngineType {
  return getSpeechPackage().TTSEngine;
}
