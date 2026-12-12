/** Official whisper.cpp LFS identities verified at this immutable revision. */
export const WHISPER_REVISION = '5359861c739e955e79d9a303bcbc70fb988958b1';
export interface SpeechPack {
  id: string;
  name: string;
  description: string;
  filename: string;
  bytes: number;
  sha256: string;
  multilingual: boolean;
}
export const SPEECH_PACKS: readonly SpeechPack[] = [
  {
    id: 'tiny.en',
    name: 'Fast English',
    description: 'Small download for quick English dictation.',
    filename: 'ggml-tiny.en.bin',
    bytes: 77704715,
    sha256: '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f',
    multilingual: false,
  },
  {
    id: 'base.en',
    name: 'English detail',
    description: 'A larger English model for everyday notes and meetings.',
    filename: 'ggml-base.en.bin',
    bytes: 147964211,
    sha256: 'a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002',
    multilingual: false,
  },
  {
    id: 'small.en-q5_1',
    name: 'English precision',
    description:
      'Whisper Small Q5 for detailed English conversations. Try it on a short recording first.',
    filename: 'ggml-small.en-q5_1.bin',
    bytes: 190098681,
    sha256: 'bfdff4894dcb76bbf647d56263ea2a96645423f1669176f4844a1bf8e478ad30',
    multilingual: false,
  },
  {
    id: 'tiny',
    name: 'Fast multilingual',
    description:
      'Compact multilingual transcription with automatic language detection.',
    filename: 'ggml-tiny.bin',
    bytes: 77691713,
    sha256: 'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21',
    multilingual: true,
  },
  {
    id: 'base',
    name: 'Multilingual detail',
    description: 'Larger multilingual model for longer notes and meetings.',
    filename: 'ggml-base.bin',
    bytes: 147951465,
    sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe',
    multilingual: true,
  },
  {
    id: 'small-q5_1',
    name: 'Multilingual precision',
    description:
      'Whisper Small Q5 for detailed multilingual recordings. Choose the spoken language if detection struggles.',
    filename: 'ggml-small-q5_1.bin',
    bytes: 190085487,
    sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb',
    multilingual: true,
  },
];
export function speechPack(id: string): SpeechPack {
  const pack = SPEECH_PACKS.find(item => item.id === id);
  if (!pack) {
    throw new Error('Choose a supported speech pack.');
  }
  return pack;
}
export function speechPackUrl(pack: SpeechPack): string {
  return `https://huggingface.co/ggerganov/whisper.cpp/resolve/${WHISPER_REVISION}/${pack.filename}`;
}
export const SPEECH_LANGUAGES = [
  {id: 'auto', name: 'Detect language'},
  {id: 'en', name: 'English'},
  {id: 'es', name: 'Spanish'},
  {id: 'fr', name: 'French'},
  {id: 'de', name: 'German'},
  {id: 'pt', name: 'Portuguese'},
  {id: 'it', name: 'Italian'},
  {id: 'zh', name: 'Chinese'},
  {id: 'ja', name: 'Japanese'},
  {id: 'ko', name: 'Korean'},
  {id: 'ar', name: 'Arabic'},
  {id: 'hi', name: 'Hindi'},
  {id: 'ru', name: 'Russian'},
  {id: 'uk', name: 'Ukrainian'},
] as const;
