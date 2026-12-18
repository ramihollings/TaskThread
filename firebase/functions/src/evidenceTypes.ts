import type {Finding} from './agreements';

export type EvidenceProvider = 'google' | 'openai';
export type EvidenceRequest =
  | {mode: 'available'}
  | {mode: 'draft'; provider: 'openai'; consent: true; video: string}
  | {
      mode: 'check';
      provider: EvidenceProvider;
      consent: true;
      id: string;
      version: number;
      image: string;
      video?: string;
    };

export type FeedbackIntent = 'Requested' | 'Suggested' | 'Unclear';
export type Suggestion = {
  intent?: FeedbackIntent;
  term: string;
  status: Finding | 'Draft';
  source: string;
  startMs: number | null;
  endMs: number | null;
  location: string;
  observation: string;
  next: string;
};
export type EvidenceResult = {
  suggestions: Suggestion[];
  provider?: EvidenceProvider;
};
