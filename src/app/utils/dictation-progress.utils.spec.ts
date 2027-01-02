import {Dictation, Dictations} from '../entity/dictation';
import {
  MemberDictationProgress,
  MemberDictationProgressDetailDto,
  MemberDictationQuestion,
} from '../entity/member-dictation-progress';
import {VocabPracticeType} from '../enum/vocab-practice-type.enum';
import {
  buildLocalProgressKey,
  buildLocalSnapshot,
  computeScorePct,
  countLearnt,
  DEFAULT_LEARNT_TARGET,
  mapDetailDtoToProgress,
  mergeChronologicalProgress,
  normalizeQuestionKey,
  resolveProgressTitle,
  snapshotToDictation,
  truncateText,
} from './dictation-progress.utils';

describe('dictation-progress.utils', () => {
  describe('question key normalization', () => {
    it('trims, collapses whitespace, and lowercases Vocab keys', () => {
      expect(normalizeQuestionKey('Vocab', '  Ice   Cream\n ')).toBe('ice cream');
      expect(normalizeQuestionKey('Vocab', null)).toBe('');
    });

    it('trims and collapses whitespace while preserving case for Article keys', () => {
      expect(normalizeQuestionKey('Article', '  Hello   World.\n')).toBe('Hello World.');
    });
  });

  describe('answer truncation and score rounding', () => {
    it('truncates strings over maxLength and leaves null/short values intact', () => {
      expect(truncateText('abcdef', 4)).toBe('abcd');
      expect(truncateText('abc', 4)).toBe('abc');
      expect(truncateText(null, 4)).toBeNull();
    });

    it('rounds percentages to 1 decimal and handles zero total', () => {
      expect(computeScorePct(2, 3)).toBe(66.7);
      expect(computeScorePct(5, 5)).toBe(100);
      expect(computeScorePct(0, 0)).toBe(0);
    });
  });

  describe('local progress identity keys', () => {
    it('prefers explicit localProgressKey and uses cloud:<id> for saved dictations', () => {
      expect(buildLocalProgressKey({ id: -1, localProgressKey: 'local:abc123' }, 'Vocab')).toBe('local:abc123');
      expect(buildLocalProgressKey({ id: 42 }, 'Vocab')).toBe('cloud:42');
    });

    it('hashes normalized instant vocab list deterministically', () => {
      const k1 = buildLocalProgressKey({ id: -1, vocabs: [{ word: 'Apple' }, { word: '  ice   cream ' }] }, 'Vocab');
      const k2 = buildLocalProgressKey({ id: -1, vocabs: [{ word: 'apple' }, { word: 'ice cream' }] }, 'Vocab');
      const k3 = buildLocalProgressKey({ id: -1, vocabs: [{ word: 'apple' }, { word: 'banana' }] }, 'Vocab');

      expect(k1).toMatch(/^local:[0-9a-f]{16}$/);
      expect(k1).toBe(k2);
      expect(k1).not.toBe(k3);
    });

    it('hashes instant article text together with sentenceLength', () => {
      const k1 = buildLocalProgressKey({ id: -1, article: 'Hello   world.', sentenceLength: 'Short' }, 'Article');
      const k2 = buildLocalProgressKey({ id: -1, article: 'Hello world.', sentenceLength: 'Short' }, 'Article');
      const k3 = buildLocalProgressKey({ id: -1, article: 'Hello world.', sentenceLength: 'Long' }, 'Article');

      expect(k1).toBe(k2);
      expect(k1).not.toBe(k3);
    });
  });

  describe('titles and lightweight instant snapshots', () => {
    it('uses explicit title when present and falls back to words/article/Quick Dictation', () => {
      expect(resolveProgressTitle({ title: '  Animals  ', vocabs: [{ word: 'cat' }] }, 'Vocab')).toBe('Animals');
      expect(resolveProgressTitle({ vocabs: [{ word: 'a' }, { word: 'b' }, { word: 'c' }, { word: 'd' }] }, 'Vocab')).toBe('a, b, c');
      expect(resolveProgressTitle({ article: 'x'.repeat(50) }, 'Article')).toBe('x'.repeat(40));
      expect(resolveProgressTitle({}, 'Vocab')).toBe('Quick Dictation');
    });

    it('builds a lightweight snapshot without images/IPA and hydrates back to a runnable Dictation', () => {
      const source: Dictation = {
        id: -1,
        source: Dictations.Source.FillIn,
        showImage: true,
        includeAIImage: false,
        wordContainSpace: true,
        vocabs: [
          { word: 'apple', picsFullPaths: ['https://img/a.png'], ipa: '/a/' } as any,
          { word: '  ' } as any,
          { word: 'banana', picsFullPaths: ['https://img/b.png'] } as any,
        ],
      };

      const snapshot = buildLocalSnapshot(source, 'Vocab');
      expect(snapshot.vocabs).toEqual(['apple', 'banana']);
      expect((snapshot as any).picsFullPaths).toBeUndefined();

      const progress: MemberDictationProgress = {
        key: 'local:deadbeef',
        storage: 'local',
        title: snapshot.title,
        dictationType: 'Vocab',
        totalAttempt: 2,
        lastPracticeDate: '2027-01-01T00:00:00.000Z',
        lastPracticeType: VocabPracticeType.Puzzle,
        lastCorrect: 1,
        lastWrong: 1,
        lastScorePct: 50,
        recentScores: [],
        snapshot,
      };

      const hydrated = snapshotToDictation(progress);
      expect(hydrated.id).toBe(-1);
      expect(hydrated.source).toBe(Dictations.Source.FillIn);
      expect(hydrated.localProgressKey).toBe('local:deadbeef');
      expect(hydrated.vocabs?.map(v => v.word)).toEqual(['apple', 'banana']);
      expect(hydrated.options?.practiceType).toBe(VocabPracticeType.Puzzle);
      expect(hydrated.wordContainSpace).toBeTrue();
    });
  });

  describe('learnt mastery counting', () => {
    it('deduplicates keys and counts questions meeting the learnt target', () => {
      const questions: Record<string, MemberDictationQuestion> = {
        apple: { key: 'apple', correct: DEFAULT_LEARNT_TARGET, wrong: 0, lastCorrect: true, lastPracticeDate: '' },
        banana: { key: 'banana', correct: 2, wrong: 1, lastCorrect: true, lastPracticeDate: '' },
      };

      const result = countLearnt(questions, ['Apple', 'apple', 'banana', 'Cherry'], 'Vocab');
      expect(result).toEqual({
        learntCount: 1,
        totalCount: 3,
        unlearntKeys: ['banana', 'cherry'],
      });
    });
  });

  describe('cloud detail DTO mapping', () => {
    it('maps cloud detail DTO questions into a normalized dictionary', () => {
      const dto: MemberDictationProgressDetailDto = {
        dictationId: 9,
        title: 'Unit 1',
        dictationType: 'Vocab',
        totalAttempt: 3,
        lastPracticeDate: '2027-01-02T00:00:00.000Z',
        lastPracticeType: VocabPracticeType.Spell,
        lastCorrect: 2,
        lastWrong: 0,
        lastScorePct: 100,
        recentScores: [{ at: '2027-01-02T00:00:00.000Z', type: VocabPracticeType.Spell, correct: 2, wrong: 0, pct: 100 }],
        questions: [
          { questionKey: '  Apple ', correct: 3, wrong: 1, lastCorrect: true, lastAnswer: 'apple', lastPracticeDate: '2027-01-02T00:00:00.000Z' },
        ],
      };

      const mapped = mapDetailDtoToProgress(dto);
      expect(mapped.key).toBe('cloud:9');
      expect(mapped.storage).toBe('cloud');
      expect(mapped.questions?.['apple']).toEqual({
        key: 'apple',
        correct: 3,
        wrong: 1,
        lastCorrect: true,
        lastAnswer: 'apple',
        lastPracticeDate: '2027-01-02T00:00:00.000Z',
      });
    });
  });

  describe('chronological cloud and local page merging', () => {
    const makeItem = (key: string, iso: string): MemberDictationProgress => ({
      key,
      storage: key.startsWith('cloud:') ? 'cloud' : 'local',
      title: key,
      dictationType: 'Vocab',
      totalAttempt: 1,
      lastPracticeDate: iso,
      lastPracticeType: VocabPracticeType.Spell,
      lastCorrect: 1,
      lastWrong: 0,
      lastScorePct: 100,
      recentScores: [],
    });

    it('partitions local Instant entries cleanly across cloud pages without duplicates or drops', () => {
      const locals = [
        makeItem('local:newest', '2027-01-05T00:00:00.000Z'),
        makeItem('local:mid', '2027-01-03T00:00:00.000Z'),
        makeItem('local:oldest', '2026-12-01T00:00:00.000Z'),
      ];

      const page0Cloud = [
        makeItem('cloud:1', '2027-01-04T00:00:00.000Z'),
        makeItem('cloud:2', '2027-01-02T00:00:00.000Z'),
      ];
      const page0Merged = mergeChronologicalProgress(page0Cloud, locals, true);
      expect(page0Merged.map(i => i.key)).toEqual(['local:newest', 'cloud:1', 'local:mid', 'cloud:2']);

      const page1Cloud = [makeItem('cloud:3', '2027-01-01T00:00:00.000Z')];
      const page1Merged = mergeChronologicalProgress(page1Cloud, locals, false, '2027-01-02T00:00:00.000Z');
      expect(page1Merged.map(i => i.key)).toEqual(['cloud:3', 'local:oldest']);
    });
  });
});
