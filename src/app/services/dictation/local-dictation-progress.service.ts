import {Injectable} from '@angular/core';
import {Dictation} from '../../entity/dictation';
import {
  DictationType,
  MemberDictationProgress,
  MemberDictationQuestion,
} from '../../entity/member-dictation-progress';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {
  buildLocalProgressKey,
  buildLocalSnapshot,
  computeScorePct,
  LOCAL_PROGRESS_MAX_ENTRIES,
  MAX_ANSWER_LENGTH,
  MAX_QUESTION_KEY_LENGTH,
  MAX_RECENT_SCORES,
  normalizeQuestionKey,
  resolveProgressTitle,
  snapshotToDictation,
  truncateText,
} from '../../utils/dictation-progress.utils';
import {StorageService} from '../storage.service';

export const LOCAL_DICTATION_PROGRESS_STORAGE_KEY = 'member_dictation_progress_v1';
const SCHEMA_VERSION = 1;

interface StoredProgressPayload {
  version: number;
  entries: MemberDictationProgress[];
}

export interface LocalQuestionAttempt {
  questionKey: string;
  correct: boolean;
  lastAnswer?: string | null;
}

export interface SaveLocalProgressParams {
  dictation: Dictation;
  dictationType: DictationType;
  practiceType: VocabPracticeType;
  questions: LocalQuestionAttempt[];
  now?: Date;
}

@Injectable({ providedIn: 'root' })
export class LocalDictationProgressService {
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly storage: StorageService) {}

  async listAll(): Promise<MemberDictationProgress[]> {
    const entries = await this.readEntries();
    return this.sortByRecent(entries);
  }

  async listInstantEntries(): Promise<MemberDictationProgress[]> {
    const entries = await this.listAll();
    return entries.filter(entry => !entry.dictationId || entry.dictationId <= 0);
  }

  async getByKey(key: string): Promise<MemberDictationProgress | null> {
    const entries = await this.readEntries();
    return entries.find(entry => entry.key === key) ?? null;
  }

  async getByDictationId(dictationId: number): Promise<MemberDictationProgress | null> {
    return this.getByKey(`cloud:${dictationId}`);
  }

  save(params: SaveLocalProgressParams): Promise<MemberDictationProgress> {
    return this.enqueueWrite(() => this.performSave(params));
  }

  deleteByKey(key: string): Promise<void> {
    return this.enqueueWrite(async () => {
      const entries = await this.readEntries();
      const filtered = entries.filter(entry => entry.key !== key);
      if (filtered.length !== entries.length) {
        await this.writeEntries(filtered);
      }
    });
  }

  private async performSave(params: SaveLocalProgressParams): Promise<MemberDictationProgress> {
    const { dictation, dictationType, practiceType } = params;
    const nowIso = (params.now ?? new Date()).toISOString();
    const normalizedQuestions = this.normalizeAttempts(dictationType, params.questions);

    if (normalizedQuestions.length === 0) {
      throw new Error('At least one non-blank questionKey is required');
    }

    const correctCount = normalizedQuestions.filter(q => q.correct).length;
    const wrongCount = normalizedQuestions.length - correctCount;
    const scorePct = computeScorePct(correctCount, normalizedQuestions.length);

    const key = buildLocalProgressKey(dictation, dictationType);
    const isCloudRef = dictation.id != null && dictation.id > 0;
    const entries = await this.readEntries();
    const existingIndex = entries.findIndex(entry => entry.key === key);
    const existing = existingIndex >= 0 ? entries[existingIndex] : undefined;

    const questions = this.mergeQuestionStats(existing?.questions, normalizedQuestions, nowIso);
    const recentScores = [
      ...(existing?.recentScores ?? []),
      {
        at: nowIso,
        type: practiceType,
        correct: correctCount,
        wrong: wrongCount,
        pct: scorePct,
      },
    ].slice(-MAX_RECENT_SCORES);

    const entry: MemberDictationProgress = {
      key,
      storage: 'local',
      dictationId: isCloudRef ? dictation.id : undefined,
      title: resolveProgressTitle(dictation, dictationType),
      dictationType,
      totalAttempt: (existing?.totalAttempt ?? 0) + 1,
      lastPracticeDate: nowIso,
      lastPracticeType: practiceType,
      lastCorrect: correctCount,
      lastWrong: wrongCount,
      lastScorePct: scorePct,
      recentScores,
      questions,
      snapshot: this.resolveSnapshot(dictation, dictationType, isCloudRef, existing),
    };

    const nextEntries = existingIndex >= 0
      ? entries.map((item, idx) => (idx === existingIndex ? entry : item))
      : [...entries, entry];

    const capped = this.sortByRecent(nextEntries).slice(0, LOCAL_PROGRESS_MAX_ENTRIES);
    await this.writeEntries(capped);
    return entry;
  }

  private normalizeAttempts(
    dictationType: DictationType,
    attempts: LocalQuestionAttempt[],
  ): Array<{ key: string; correct: boolean; lastAnswer: string | null }> {
    return attempts
      .map(q => ({
        key: truncateText(normalizeQuestionKey(dictationType, q.questionKey), MAX_QUESTION_KEY_LENGTH) ?? '',
        correct: q.correct === true,
        lastAnswer: truncateText(q.lastAnswer, MAX_ANSWER_LENGTH),
      }))
      .filter(q => q.key.length > 0);
  }

  private mergeQuestionStats(
    existing: Record<string, MemberDictationQuestion> | undefined,
    normalized: Array<{ key: string; correct: boolean; lastAnswer: string | null }>,
    nowIso: string,
  ): Record<string, MemberDictationQuestion> {
    const questions: Record<string, MemberDictationQuestion> = { ...existing };
    for (const q of normalized) {
      const prev = questions[q.key];
      questions[q.key] = {
        key: q.key,
        correct: (prev?.correct ?? 0) + (q.correct ? 1 : 0),
        wrong: (prev?.wrong ?? 0) + (q.correct ? 0 : 1),
        lastCorrect: q.correct,
        lastAnswer: q.lastAnswer,
        lastPracticeDate: nowIso,
      };
    }
    return questions;
  }

  private resolveSnapshot(
    dictation: Dictation,
    dictationType: DictationType,
    isCloudRef: boolean,
    existing?: MemberDictationProgress,
  ) {
    if (isCloudRef) {
      return undefined;
    }
    const snapshot = buildLocalSnapshot(dictation, dictationType);
    const incomingEmpty = dictationType === 'Article'
      ? !(snapshot.article ?? '').trim()
      : !snapshot.vocabs?.length;
    return incomingEmpty && existing?.snapshot ? existing.snapshot : snapshot;
  }

  private enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(task, task);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  toDictation(entry: MemberDictationProgress): Dictation {
    return snapshotToDictation(entry);
  }

  private sortByRecent(entries: MemberDictationProgress[]): MemberDictationProgress[] {
    return [...entries].sort((a, b) => (Date.parse(b.lastPracticeDate) || 0) - (Date.parse(a.lastPracticeDate) || 0));
  }

  private async readEntries(): Promise<MemberDictationProgress[]> {
    try {
      const raw = await this.storage.get(LOCAL_DICTATION_PROGRESS_STORAGE_KEY) as Partial<StoredProgressPayload> | null | undefined;
      if (raw?.version !== SCHEMA_VERSION || !Array.isArray(raw.entries)) {
        return [];
      }
      return raw.entries.filter(item => item != null && typeof item.key === 'string');
    } catch {
      return [];
    }
  }

  private async writeEntries(entries: MemberDictationProgress[]): Promise<void> {
    const payload: StoredProgressPayload = {
      version: SCHEMA_VERSION,
      entries,
    };
    await this.storage.set(LOCAL_DICTATION_PROGRESS_STORAGE_KEY, payload);
  }
}
