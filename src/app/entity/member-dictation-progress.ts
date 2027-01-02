import {VocabPracticeType} from '../enum/vocab-practice-type.enum';
import {Dictation} from './dictation';

export type DictationType = 'Vocab' | 'Article';

export interface RecentScore {
  at: string;
  type: VocabPracticeType;
  correct: number;
  wrong: number;
  pct: number;
}

export interface MemberDictationQuestion {
  key: string;
  correct: number;
  wrong: number;
  lastCorrect: boolean | null;
  lastAnswer?: string | null;
  lastPracticeDate: string;
}

export interface LocalDictationSnapshot {
  title: string;
  type: DictationType;
  vocabs?: string[];
  article?: string;
  sentenceLength?: string;
  wordContainSpace?: boolean;
  showImage?: boolean;
  includeAIImage?: boolean;
}

export interface MemberDictationProgress {
  key: string;
  storage: 'cloud' | 'local';
  dictationId?: number;
  title: string;
  dictationType: DictationType;
  totalAttempt: number;
  lastPracticeDate: string;
  lastPracticeType: VocabPracticeType;
  lastCorrect: number;
  lastWrong: number;
  lastScorePct: number;
  recentScores: RecentScore[];
  questions?: Record<string, MemberDictationQuestion>;
  snapshot?: LocalDictationSnapshot;
}

export interface SaveDictationProgressQuestionRequest {
  vocabId?: number;
  questionKey: string;
  correct: boolean;
  lastAnswer?: string | null;
}

export interface SaveDictationProgressRequest {
  dictationId: number;
  practiceType: VocabPracticeType;
  mark?: number;
  questions: SaveDictationProgressQuestionRequest[];
}

export interface RecentScoreDto {
  at: string | number;
  type: VocabPracticeType;
  correct: number;
  wrong: number;
  pct: number;
}

export interface MemberDictationQuestionDto {
  questionKey: string;
  correct: number;
  wrong: number;
  lastCorrect: boolean | null;
  lastAnswer?: string | null;
  lastPracticeDate: string | number;
}

export interface MemberDictationProgressSummaryDto {
  dictationId: number;
  title: string;
  dictationType: DictationType;
  totalAttempt: number;
  lastPracticeDate: string | number;
  lastPracticeType: VocabPracticeType;
  lastCorrect: number;
  lastWrong: number;
  lastScorePct: number;
  recentScores: RecentScoreDto[];
}

export interface MemberDictationProgressDetailDto extends MemberDictationProgressSummaryDto {
  questions: MemberDictationQuestionDto[];
}

export interface SaveDictationProgressResponse {
  dictation: Dictation;
  progress: MemberDictationProgressDetailDto;
}

export interface SpringPage<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface DictationProgressPage {
  items: MemberDictationProgress[];
  page: number;
  hasMore: boolean;
}
