import {Dictation, Dictations} from '../entity/dictation';
import {
  DictationType,
  LocalDictationSnapshot,
  MemberDictationProgress,
  MemberDictationProgressDetailDto,
  MemberDictationProgressSummaryDto,
  MemberDictationQuestion,
} from '../entity/member-dictation-progress';
import {Vocab} from '../entity/vocab';

export const DEFAULT_LEARNT_TARGET = 3;
export const LOCAL_PROGRESS_MAX_ENTRIES = 40;
export const MAX_RECENT_SCORES = 5;
export const MAX_QUESTION_KEY_LENGTH = 500;
export const MAX_ANSWER_LENGTH = 500;

export function normalizeQuestionKey(type: DictationType, raw: string | null | undefined): string {
  if (raw == null) {
    return '';
  }
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  return type === 'Vocab' ? collapsed.toLowerCase() : collapsed;
}

export function truncateText(value: string | null | undefined, maxLength: number): string | null {
  if (value == null) {
    return value ?? null;
  }
  return value.length <= maxLength ? value : value.substring(0, maxLength);
}

export function computeScorePct(correct: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round((correct * 1000) / total) / 10;
}

/** Deterministic synchronous dual 32-bit FNV-1a hex hash for local keys. */
export function hashProgressInput(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const code = input.codePointAt(i) ?? 0;
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function buildLocalProgressKey(dictation: Dictation, type: DictationType): string {
  if (dictation.localProgressKey) {
    return dictation.localProgressKey;
  }
  if (dictation.id != null && dictation.id > 0) {
    return `cloud:${dictation.id}`;
  }
  if (type === 'Article') {
    const sentenceLength = dictation.sentenceLength ?? '';
    const article = normalizeQuestionKey('Article', dictation.article);
    const hash = hashProgressInput(`Article:${sentenceLength}:${article}`);
    return `local:${hash}`;
  }
  const normalizedWords = (dictation.vocabs ?? [])
    .map(v => normalizeQuestionKey('Vocab', v?.word))
    .filter(w => w.length > 0);
  const hash = hashProgressInput(`Vocab:${normalizedWords.join('\n')}`);
  return `local:${hash}`;
}

export function resolveProgressTitle(dictation: Dictation, type: DictationType): string {
  const title = (dictation.title ?? '').trim();
  if (title.length > 0) {
    return title;
  }
  if (type === 'Article') {
    const article = (dictation.article ?? '').trim().replace(/\s+/g, ' ');
    if (article.length > 0) {
      return article.length <= 40 ? article : article.substring(0, 40);
    }
  } else {
    const words = (dictation.vocabs ?? [])
      .map(v => (v?.word ?? '').trim())
      .filter(w => w.length > 0)
      .slice(0, 3);
    if (words.length > 0) {
      return words.join(', ');
    }
  }
  return 'Quick Dictation';
}

export function buildLocalSnapshot(dictation: Dictation, type: DictationType): LocalDictationSnapshot {
  const base: LocalDictationSnapshot = {
    title: resolveProgressTitle(dictation, type),
    type,
    wordContainSpace: dictation.wordContainSpace,
    showImage: dictation.showImage,
    includeAIImage: dictation.includeAIImage,
  };
  if (type === 'Article') {
    return {
      ...base,
      article: dictation.article ?? '',
      sentenceLength: dictation.sentenceLength,
    };
  }
  return {
    ...base,
    vocabs: (dictation.vocabs ?? [])
      .map(v => (v?.word ?? '').trim())
      .filter(w => w.length > 0),
  };
}

export function snapshotToDictation(entry: MemberDictationProgress): Dictation {
  const snapshot = entry.snapshot;
  const type: DictationType = snapshot?.type ?? entry.dictationType;
  const dictation: Dictation = {
    id: -1,
    source: Dictations.Source.FillIn,
    localProgressKey: entry.key,
    type,
    title: snapshot?.title ?? entry.title,
    wordContainSpace: snapshot?.wordContainSpace,
    showImage: snapshot?.showImage,
    includeAIImage: snapshot?.includeAIImage,
    options: {
      practiceType: entry.lastPracticeType,
    },
  };
  if (type === 'Article') {
    dictation.article = snapshot?.article ?? '';
    dictation.sentenceLength = snapshot?.sentenceLength;
  } else {
    dictation.vocabs = (snapshot?.vocabs ?? []).map(word => ({ word } as Vocab));
  }
  return dictation;
}

export function countLearnt(
  questions: Record<string, MemberDictationQuestion> | undefined,
  currentKeys: string[],
  type: DictationType,
  target: number = DEFAULT_LEARNT_TARGET,
): { learntCount: number; totalCount: number; unlearntKeys: string[] } {
  const seen = new Set<string>();
  const unlearntKeys: string[] = [];
  let learntCount = 0;

  for (const raw of currentKeys) {
    const normalized = normalizeQuestionKey(type, raw);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    const correct = questions?.[normalized]?.correct ?? 0;
    if (correct >= target) {
      learntCount++;
    } else {
      unlearntKeys.push(normalized);
    }
  }

  return { learntCount, totalCount: seen.size, unlearntKeys };
}

export function toIsoDate(value: string | number | Date | null | undefined): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date(0).toISOString() : value.toISOString();
  }
  if (typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toISOString();
  }
  return new Date(0).toISOString();
}

export function mapSummaryDtoToProgress(dto: MemberDictationProgressSummaryDto): MemberDictationProgress {
  return {
    key: `cloud:${dto.dictationId}`,
    storage: 'cloud',
    dictationId: dto.dictationId,
    title: dto.title ?? '',
    dictationType: dto.dictationType,
    totalAttempt: dto.totalAttempt,
    lastPracticeDate: toIsoDate(dto.lastPracticeDate),
    lastPracticeType: dto.lastPracticeType,
    lastCorrect: dto.lastCorrect,
    lastWrong: dto.lastWrong,
    lastScorePct: dto.lastScorePct,
    recentScores: (dto.recentScores ?? []).map(s => ({
      at: toIsoDate(s.at),
      type: s.type,
      correct: s.correct,
      wrong: s.wrong,
      pct: s.pct,
    })),
  };
}

export function mapDetailDtoToProgress(dto: MemberDictationProgressDetailDto): MemberDictationProgress {
  const questions: Record<string, MemberDictationQuestion> = {};
  for (const q of dto.questions ?? []) {
    const key = normalizeQuestionKey(dto.dictationType, q.questionKey);
    if (!key) {
      continue;
    }
    questions[key] = {
      key,
      correct: q.correct,
      wrong: q.wrong,
      lastCorrect: q.lastCorrect ?? null,
      lastAnswer: q.lastAnswer ?? null,
      lastPracticeDate: toIsoDate(q.lastPracticeDate),
    };
  }
  return {
    ...mapSummaryDtoToProgress(dto),
    questions,
  };
}

export function mergeChronologicalProgress(
  cloudItems: MemberDictationProgress[],
  localInstantItems: MemberDictationProgress[],
  hasMoreCloud: boolean,
  previousOldestCloudDate?: string,
): MemberDictationProgress[] {
  const upperBound = previousOldestCloudDate != null ? Date.parse(previousOldestCloudDate) : Number.POSITIVE_INFINITY;
  const oldestCloudDateInPage = cloudItems.length > 0
    ? Math.min(...cloudItems.map(item => Date.parse(item.lastPracticeDate) || 0))
    : undefined;

  const eligibleLocals = localInstantItems.filter(item => {
    const ts = Date.parse(item.lastPracticeDate) || 0;
    if (previousOldestCloudDate != null && ts > upperBound) {
      return false;
    }
    if (hasMoreCloud && oldestCloudDateInPage != null) {
      return ts > oldestCloudDateInPage;
    }
    return true;
  });

  return [...cloudItems, ...eligibleLocals].sort((a, b) => {
    const diff = (Date.parse(b.lastPracticeDate) || 0) - (Date.parse(a.lastPracticeDate) || 0);
    if (diff !== 0) {
      return diff;
    }
    return b.key.localeCompare(a.key);
  });
}
