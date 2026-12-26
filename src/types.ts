export type StressMode = 'mark' | 'color' | 'off';

export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Cue {
  id: string;
  start: number;
  end: number;
  text: string;
  speaker?: string;
}

export interface TimedCue extends Cue {
  words: Word[];
}

export interface Track {
  id: string;
  lang: string;
  label: string;
  cues: Cue[];
  source: 'builtin' | 'upload';
  fileName?: string;
}

export interface Speaker {
  id: string;
  names: Record<string, string>;
  role: string;
  color: string;
  light: string;
  pitch?: number;
}

export interface SpeakerView {
  name: string;
  color: string;
  light: string;
  initial: string;
}

export interface Chapter {
  id: string;
  time: number;
  title: string;
  tr?: Record<string, string>;
}

export type ResourceId = 'cases' | 'numbers' | 'vocab';

export type LinkAction =
  | { kind: 'resource'; resource: ResourceId; highlight?: string }
  | { kind: 'seek'; time: number }
  | { kind: 'url'; url: string };

export type QuestionKind = 'single' | 'multi' | 'input' | 'order';

export interface QuestionOption {
  id: string;
  text: string;
  correct: boolean;
  feedback?: string;
}

export interface QuestionItem {
  id: string;
  type: 'question';
  time: number;
  kind: QuestionKind;
  prompt: string;
  promptTr?: Record<string, string>;
  sentence?: string;
  options?: QuestionOption[];
  answers?: string[];
  tokens?: string[];
  explanation?: string;
  link?: { label: string; action: LinkAction };
}

export interface HintItem {
  id: string;
  type: 'hint';
  time: number;
  duration: number;
  word: string;
  transcription?: string;
  ipa?: string;
  tr: Record<string, string>;
  note?: string;
  emoji?: string;
  corner: 'tl' | 'tr' | 'bl' | 'br';
}

export interface PointerItem {
  id: string;
  type: 'pointer';
  time: number;
  duration: number;
  x: number;
  y: number;
  label: string;
  tr: Record<string, string>;
  side: 'left' | 'right' | 'top' | 'bottom';
}

export interface ButtonItem {
  id: string;
  type: 'button';
  time: number;
  duration: number;
  x: number;
  y: number;
  label: string;
  icon?: string;
  action: LinkAction;
}

export type Interaction = QuestionItem | HintItem | PointerItem | ButtonItem;
export type InteractionType = Interaction['type'];

export interface LessonData {
  chapters: Chapter[];
  interactions: Interaction[];
}

export interface AnswerRecord {
  correct: boolean;
  attempts: number;
  /** Question time (s) when answered — records from an older timeline layout
      (different question time) are discarded on load. */
  at?: number;
}

export interface Settings {
  showRu: boolean;
  showTr: boolean;
  trIds: string[];
  mainTrackId: string;
  stress: StressMode;
  subSize: 'sm' | 'md' | 'lg';
  noSkip: boolean;
  autoScroll: boolean;
  showTrTranscript: boolean;
}

export interface KB {
  s: number;
  x: number;
  y: number;
}

export interface Scene {
  id: string;
  kind: 'title' | 'image' | 'review' | 'outro';
  start: number;
  end: number;
  image?: string;
  from: KB;
  to: KB;
}

/** Self-hosted video file (school owns a licensed copy): remote URL or a local file picked in the browser. */
export interface VideoSource {
  kind: 'video';
  url: string;
  name: string;
}
export type Source = { kind: 'demo' } | VideoSource;
export type SourceKind = Source['kind'];

export interface VocabEntry {
  id: string;
  word: string;
  transcription?: string;
  tr: Record<string, string>;
  time: number;
  emoji?: string;
}

export interface TrColumn {
  id: string;
  lang: string;
  label: string;
  texts: string[];
}
