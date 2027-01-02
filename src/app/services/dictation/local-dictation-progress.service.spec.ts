import {Dictation, Dictations} from '../../entity/dictation';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {LOCAL_PROGRESS_MAX_ENTRIES, MAX_RECENT_SCORES} from '../../utils/dictation-progress.utils';
import {StorageService} from '../storage.service';
import {
  LOCAL_DICTATION_PROGRESS_STORAGE_KEY,
  LocalDictationProgressService,
} from './local-dictation-progress.service';

describe('LocalDictationProgressService', () => {
  let backingStore: Record<string, any>;
  let storageSpy: jasmine.SpyObj<StorageService>;
  let service: LocalDictationProgressService;

  beforeEach(() => {
    backingStore = {};
    storageSpy = jasmine.createSpyObj('StorageService', ['get', 'set']);
    storageSpy.get.and.callFake((key: string) => Promise.resolve(backingStore[key]));
    storageSpy.set.and.callFake((key: string, value: any) => {
      backingStore[key] = value;
      return Promise.resolve();
    });
    service = new LocalDictationProgressService(storageSpy);
  });

  function instantVocab(words: string[], extra: Partial<Dictation> = {}): Dictation {
    return {
      id: -1,
      source: Dictations.Source.FillIn,
      type: 'Vocab',
      vocabs: words.map(word => ({ word, picsFullPaths: ['https://img/x.png'], ipa: '/x/' } as any)),
      ...extra,
    };
  }

  it('groups repeated runs under the same key, accumulates question stats, and caps recentScores at 5', async () => {
    const dictation = instantVocab(['Apple', 'Banana']);

    for (let i = 0; i < 6; i++) {
      await service.recordRun({
        dictation,
        dictationType: 'Vocab',
        practiceType: i % 2 === 0 ? VocabPracticeType.Spell : VocabPracticeType.Puzzle,
        questions: [
          { questionKey: 'Apple', correct: true, lastAnswer: 'apple' },
          { questionKey: 'Banana', correct: i >= 3, lastAnswer: i >= 3 ? 'banana' : 'banan' },
        ],
        now: new Date(Date.UTC(2027, 0, i + 1)),
      });
    }

    const entries = await service.listAll();
    expect(entries.length).toBe(1);
    const entry = entries[0];
    expect(entry.totalAttempt).toBe(6);
    expect(entry.lastPracticeType).toBe(VocabPracticeType.Puzzle);
    expect(entry.recentScores.length).toBe(MAX_RECENT_SCORES);
    expect(entry.questions?.['apple']?.correct).toBe(6);
    expect(entry.questions?.['apple']?.wrong).toBe(0);
    expect(entry.questions?.['banana']?.correct).toBe(3);
    expect(entry.questions?.['banana']?.wrong).toBe(3);
    expect(entry.snapshot?.vocabs).toEqual(['Apple', 'Banana']);
    expect(JSON.stringify(entry.snapshot)).not.toContain('picsFullPaths');
  });

  it('keeps subset retries grouped under the parent instant entry via localProgressKey', async () => {
    const parent = instantVocab(['apple', 'banana', 'cat']);
    const first = await service.recordRun({
      dictation: parent,
      dictationType: 'Vocab',
      practiceType: VocabPracticeType.Spell,
      questions: [
        { questionKey: 'apple', correct: true },
        { questionKey: 'banana', correct: false, lastAnswer: 'ban' },
        { questionKey: 'cat', correct: true },
      ],
      now: new Date('2027-01-01T10:00:00.000Z'),
    });

    const reopened = service.toDictation(first);
    reopened.options = { ...reopened.options, practiceQuestionKeys: ['banana'] };
    await service.recordRun({
      dictation: reopened,
      dictationType: 'Vocab',
      practiceType: VocabPracticeType.Paper,
      questions: [{ questionKey: 'banana', correct: true, lastAnswer: '' }],
      now: new Date('2027-01-01T11:00:00.000Z'),
    });

    const entries = await service.listAll();
    expect(entries.length).toBe(1);
    expect(entries[0].key).toBe(first.key);
    expect(entries[0].totalAttempt).toBe(2);
    expect(entries[0].questions?.['banana']?.correct).toBe(1);
    expect(entries[0].questions?.['banana']?.wrong).toBe(1);
    expect(entries[0].snapshot?.vocabs).toEqual(['apple', 'banana', 'cat']);
  });

  it('separates instant entries from guest cloud-dictation entries', async () => {
    await service.recordRun({
      dictation: instantVocab(['dog']),
      dictationType: 'Vocab',
      practiceType: VocabPracticeType.Spell,
      questions: [{ questionKey: 'dog', correct: true }],
    });
    await service.recordRun({
      dictation: { id: 99, title: 'Cloud List', type: 'Vocab', vocabs: [{ word: 'fish' }] },
      dictationType: 'Vocab',
      practiceType: VocabPracticeType.Spell,
      questions: [{ questionKey: 'fish', correct: true }],
    });

    expect((await service.listAll()).length).toBe(2);
    const instantOnly = await service.listInstantEntries();
    expect(instantOnly.length).toBe(1);
    expect(instantOnly[0].dictationId).toBeUndefined();

    const cloudRef = await service.getByDictationId(99);
    expect(cloudRef?.dictationId).toBe(99);
    expect(cloudRef?.snapshot).toBeUndefined();
  });

  it('evicts oldest entries beyond LOCAL_PROGRESS_MAX_ENTRIES (40)', async () => {
    for (let i = 0; i < LOCAL_PROGRESS_MAX_ENTRIES + 5; i++) {
      await service.recordRun({
        dictation: instantVocab([`word-${i}`]),
        dictationType: 'Vocab',
        practiceType: VocabPracticeType.Spell,
        questions: [{ questionKey: `word-${i}`, correct: true }],
        now: new Date(Date.UTC(2027, 0, 1, 0, i)),
      });
    }

    const entries = await service.listAll();
    expect(entries.length).toBe(LOCAL_PROGRESS_MAX_ENTRIES);
    expect(entries[0].title).toBe(`word-${LOCAL_PROGRESS_MAX_ENTRIES + 4}`);
    expect(entries.some(e => e.title === 'word-0')).toBeFalse();
  });

  it('deletes an entry by key and recovers cleanly from corrupt storage', async () => {
    backingStore[LOCAL_DICTATION_PROGRESS_STORAGE_KEY] = { version: 99, entries: 'broken' };
    expect(await service.listAll()).toEqual([]);

    const saved = await service.recordRun({
      dictation: instantVocab(['sun']),
      dictationType: 'Vocab',
      practiceType: VocabPracticeType.Spell,
      questions: [{ questionKey: 'sun', correct: true }],
    });
    expect((await service.listAll()).length).toBe(1);

    await service.deleteByKey(saved.key);
    expect(await service.listAll()).toEqual([]);
  });

  it('rejects runs whose question keys are all blank without polluting storage', async () => {
    await expectAsync(service.recordRun({
      dictation: instantVocab(['sun']),
      dictationType: 'Vocab',
      practiceType: VocabPracticeType.Spell,
      questions: [{ questionKey: '   ', correct: true }],
    })).toBeRejectedWithError('At least one non-blank questionKey is required');

    expect(await service.listAll()).toEqual([]);
  });
});
