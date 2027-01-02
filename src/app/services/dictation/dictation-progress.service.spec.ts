import {HttpErrorResponse} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideHttpClient, withInterceptorsFromDi} from '@angular/common/http';
import {TestBed} from '@angular/core/testing';
import {firstValueFrom} from 'rxjs';
import {environment} from '../../../environments/environment';
import {Dictation, Dictations} from '../../entity/dictation';
import {
  MemberDictationProgress,
  MemberDictationProgressDetailDto,
  SaveDictationProgressResponse,
  SpringPage,
  MemberDictationProgressSummaryDto,
} from '../../entity/member-dictation-progress';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {FFSAuthService} from '../auth.service';
import {DictationHelper} from './dictation-helper.service';
import {DictationProgressService} from './dictation-progress.service';
import {LocalDictationProgressService} from './local-dictation-progress.service';

describe('DictationProgressService', () => {
  let service: DictationProgressService;
  let httpMock: HttpTestingController;
  let authSpy: jasmine.SpyObj<FFSAuthService>;
  let localSpy: jasmine.SpyObj<LocalDictationProgressService>;

  const baseUrl = environment.apiHost + '/member/dictation/progress';

  const sampleDetailDto = (dictationId: number, type: 'Vocab' | 'Article' = 'Vocab'): MemberDictationProgressDetailDto => ({
    dictationId,
    title: 'Sample',
    dictationType: type,
    totalAttempt: 1,
    lastPracticeDate: '2027-01-02T00:00:00.000Z',
    lastPracticeType: VocabPracticeType.Puzzle,
    lastCorrect: 1,
    lastWrong: 0,
    lastScorePct: 100,
    recentScores: [],
    questions: [
      { questionKey: 'apple', correct: 1, wrong: 0, lastCorrect: true, lastAnswer: 'apple', lastPracticeDate: '2027-01-02T00:00:00.000Z' },
    ],
  });

  const sampleLocal = (key: string, iso: string): MemberDictationProgress => ({
    key,
    storage: 'local',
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

  beforeEach(() => {
    authSpy = jasmine.createSpyObj('FFSAuthService', ['isAuthenticated']);
    localSpy = jasmine.createSpyObj('LocalDictationProgressService', [
      'save',
      'listAll',
      'listInstantEntries',
      'getByDictationId',
      'getByKey',
      'deleteByKey',
    ]);

    TestBed.configureTestingModule({
      providers: [
        DictationProgressService,
        DictationHelper,
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: FFSAuthService, useValue: authSpy },
        { provide: LocalDictationProgressService, useValue: localSpy },
      ],
    });

    service = TestBed.inject(DictationProgressService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('posts logged-in cloud vocab runs (including Puzzle) and preserves dictation.options', async () => {
    authSpy.isAuthenticated.and.returnValue(true);
    const dictation: Dictation = {
      id: 10,
      source: Dictations.Source.FillIn,
      type: 'Vocab',
      options: { practiceType: VocabPracticeType.Puzzle, voiceMode: 'local' },
    };

    const promise = firstValueFrom(service.saveVocabProgress(dictation, VocabPracticeType.Puzzle, 1, [
      { question: { id: 55, word: 'apple' } as any, correct: true, answer: 'apple' },
    ]));

    const req = httpMock.expectOne(`${baseUrl}/save`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      dictationId: 10,
      practiceType: VocabPracticeType.Puzzle,
      mark: 1,
      questions: [{ vocabId: 55, questionKey: 'apple', correct: true, lastAnswer: 'apple' }],
    });
    const response: SaveDictationProgressResponse = {
      dictation: { id: 10, title: 'Sample' },
      progress: sampleDetailDto(10),
    };
    req.flush(response);

    const result = await promise;
    expect(result.dictation.options).toEqual({ practiceType: VocabPracticeType.Puzzle, voiceMode: 'local' });
    expect(result.progress.storage).toBe('cloud');
    expect(localSpy.save).not.toHaveBeenCalled();
  });

  it('posts logged-in cloud article runs with floored mark and all-segments-correct mapping', async () => {
    authSpy.isAuthenticated.and.returnValue(true);
    const dictation: Dictation = { id: 12, source: Dictations.Source.FillIn, type: 'Article' };

    const promise = firstValueFrom(service.saveArticleProgress(dictation, VocabPracticeType.Spell, 15, [
      { question: 'Hello world.', answer: 'Hello world.', questionSegments: ['Hello', 'world.'], isCorrect: [true, true] },
      { question: 'Good bye.', answer: 'Good', questionSegments: ['Good', 'bye.'], isCorrect: [true, false] },
    ]));

    const req = httpMock.expectOne(`${baseUrl}/save`);
    expect(req.request.body.mark).toBe(1);
    expect(req.request.body.questions).toEqual([
      { questionKey: 'Hello world.', correct: true, lastAnswer: 'Hello world.' },
      { questionKey: 'Good bye.', correct: false, lastAnswer: 'Good' },
    ]);
    req.flush({ dictation: { id: 12 }, progress: sampleDetailDto(12, 'Article') });
    await promise;
  });

  it('routes instant dictations (logged-in or guest) and guest cloud dictations to local storage', async () => {
    const localResult = sampleLocal('local:abc', '2027-01-02T00:00:00.000Z');
    localSpy.save.and.resolveTo(localResult);

    authSpy.isAuthenticated.and.returnValue(true);
    const instantRes = await firstValueFrom(service.saveVocabProgress(
      { id: -1, source: Dictations.Source.FillIn, type: 'Vocab', vocabs: [{ word: 'cat' }] },
      VocabPracticeType.Spell,
      1,
      [{ question: { word: 'cat' } as any, correct: true, answer: 'cat' }],
    ));
    expect(instantRes.dictation.localProgressKey).toBe('local:abc');

    authSpy.isAuthenticated.and.returnValue(false);
    const guestCloudRes = await firstValueFrom(service.saveVocabProgress(
      { id: 77, source: Dictations.Source.FillIn, type: 'Vocab', vocabs: [{ word: 'cat' }] },
      VocabPracticeType.Paper,
      1,
      [{ question: { word: 'cat' } as any, correct: true, answer: '' }],
    ));
    expect(guestCloudRes.dictation.id).toBe(77);
    expect(localSpy.save).toHaveBeenCalledTimes(2);
    httpMock.expectNone(`${baseUrl}/save`);
  });

  it('merges cloud pages with local instant entries when authenticated, and slices local entries when guest', async () => {
    authSpy.isAuthenticated.and.returnValue(true);
    localSpy.listInstantEntries.and.resolveTo([sampleLocal('local:new', '2027-01-03T00:00:00.000Z')]);

    const promise = firstValueFrom(service.listPage(0));
    const req = httpMock.expectOne(`${baseUrl}?page=0`);
    const page: SpringPage<MemberDictationProgressSummaryDto> = {
      content: [sampleDetailDto(5)],
      number: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      last: true,
    };
    req.flush(page);

    const merged = await promise;
    expect(merged.items.map(i => i.key)).toEqual(['local:new', 'cloud:5']);
    expect(merged.hasMore).toBeFalse();

    authSpy.isAuthenticated.and.returnValue(false);
    localSpy.listAll.and.resolveTo(Array.from({ length: 25 }, (_, i) => sampleLocal(`local:${i}`, '2027-01-01T00:00:00.000Z')));
    const guestPage0 = await firstValueFrom(service.listPage(0));
    expect(guestPage0.items).toHaveSize(20);
    expect(guestPage0.hasMore).toBeTrue();
  });

  it('returns null on 404 detail and routes delete to cloud or local storage', async () => {
    authSpy.isAuthenticated.and.returnValue(true);
    const detailPromise = firstValueFrom(service.getProgressByDictationId(404));
    const detailReq = httpMock.expectOne(`${baseUrl}/404`);
    detailReq.flush('Not found', { status: 404, statusText: 'Not Found' } as Partial<HttpErrorResponse> as any);
    expect(await detailPromise).toBeNull();

    const delCloudPromise = firstValueFrom(service.deleteProgress({ key: 'cloud:9', storage: 'cloud', dictationId: 9 }));
    const delReq = httpMock.expectOne(`${baseUrl}/9`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null);
    await delCloudPromise;

    localSpy.deleteByKey.and.resolveTo();
    await firstValueFrom(service.deleteProgress({ key: 'local:9', storage: 'local' }));
    expect(localSpy.deleteByKey).toHaveBeenCalledOnceWith('local:9');
  });
});
