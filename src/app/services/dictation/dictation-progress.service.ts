import {HttpClient, HttpErrorResponse, HttpParams} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {forkJoin, from, Observable, of, throwError} from 'rxjs';
import {catchError, map} from 'rxjs/operators';
import {environment} from '../../../environments/environment';
import {Dictation} from '../../entity/dictation';
import {
  DictationProgressPage,
  DictationType,
  MemberDictationProgress,
  MemberDictationProgressDetailDto,
  MemberDictationProgressSummaryDto,
  SaveDictationProgressRequest,
  SaveDictationProgressResponse,
  SpringPage,
} from '../../entity/member-dictation-progress';
import {SentenceHistory} from '../../entity/sentence-history';
import {VocabPracticeHistory} from '../../entity/vocab-practice-history';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {
  buildLocalProgressKey,
  mapDetailDtoToProgress,
  mapSummaryDtoToProgress,
  mergeChronologicalProgress,
} from '../../utils/dictation-progress.utils';
import {FFSAuthService} from '../auth.service';
import {DictationHelper} from './dictation-helper.service';
import {LocalDictationProgressService, LocalQuestionAttempt} from './local-dictation-progress.service';

export const PROGRESS_PAGE_SIZE = 20;

export interface SaveProgressResult {
  dictation: Dictation;
  progress: MemberDictationProgress;
}

@Injectable({ providedIn: 'root' })
export class DictationProgressService {
  private readonly baseUrl = environment.apiHost + '/member/dictation/progress';

  constructor(
    private readonly http: HttpClient,
    private readonly authService: FFSAuthService,
    private readonly dictationHelper: DictationHelper,
    private readonly localProgress: LocalDictationProgressService,
  ) {}

  saveVocabProgress(
    dictation: Dictation,
    practiceType: VocabPracticeType,
    mark: number,
    histories: VocabPracticeHistory[],
  ): Observable<SaveProgressResult> {
    const questions = histories.map(h => ({
      vocabId: h.question?.id,
      questionKey: h.question?.word ?? '',
      correct: h.correct === true,
      lastAnswer: h.answer ?? null,
    }));
    return this.save(dictation, 'Vocab', practiceType, mark, questions);
  }

  saveArticleProgress(
    dictation: Dictation,
    practiceType: VocabPracticeType,
    totalCorrect: number,
    histories: SentenceHistory[],
  ): Observable<SaveProgressResult> {
    const questions = histories.map(h => ({
      questionKey: h.question ?? '',
      correct: (h.isCorrect?.length ?? 0) > 0 && h.isCorrect.every(Boolean),
      lastAnswer: h.answer ?? null,
    }));
    const mark = Math.floor(totalCorrect / 10);
    return this.save(dictation, 'Article', practiceType, mark, questions);
  }

  listPage(
    page = 0,
    previousOldestCloudDate?: string,
  ): Observable<DictationProgressPage & { oldestCloudDate?: string }> {
    if (!this.authService.isAuthenticated()) {
      return from(this.localProgress.listAll()).pipe(
        map(all => {
          const start = page * PROGRESS_PAGE_SIZE;
          const items = all.slice(start, start + PROGRESS_PAGE_SIZE);
          return {
            items,
            page,
            hasMore: start + PROGRESS_PAGE_SIZE < all.length,
          };
        }),
      );
    }

    const params = new HttpParams().set('page', String(page));
    return forkJoin({
      cloudPage: this.http.get<SpringPage<MemberDictationProgressSummaryDto>>(this.baseUrl, { params }),
      localInstant: from(this.localProgress.listInstantEntries()),
    }).pipe(
      map(({ cloudPage, localInstant }) => {
        const cloudItems = (cloudPage.content ?? []).map(mapSummaryDtoToProgress);
        const hasMore = !cloudPage.last;
        const items = mergeChronologicalProgress(cloudItems, localInstant, hasMore, previousOldestCloudDate);
        const oldestCloudDate = cloudItems.length > 0
          ? cloudItems.reduce((oldest, item) =>
              (Date.parse(item.lastPracticeDate) || 0) < (Date.parse(oldest) || 0) ? item.lastPracticeDate : oldest,
            cloudItems[0].lastPracticeDate)
          : previousOldestCloudDate;
        return { items, page, hasMore, oldestCloudDate };
      }),
    );
  }

  getProgressByDictationId(dictationId: number): Observable<MemberDictationProgress | null> {
    if (!this.authService.isAuthenticated()) {
      return from(this.localProgress.getByDictationId(dictationId));
    }
    return this.http.get<MemberDictationProgressDetailDto>(`${this.baseUrl}/${dictationId}`).pipe(
      map(mapDetailDtoToProgress),
      catchError((err: HttpErrorResponse) => (err?.status === 404 ? of(null) : throwError(() => err))),
    );
  }

  getProgressByDictation(dictation: Dictation): Observable<MemberDictationProgress | null> {
    if (dictation.id != null && dictation.id > 0) {
      return this.getProgressByDictationId(dictation.id);
    }
    const type: DictationType = this.dictationHelper.isSentenceDictation(dictation) ? 'Article' : 'Vocab';
    return from(this.localProgress.getByKey(buildLocalProgressKey(dictation, type)));
  }

  deleteProgress(progress: Pick<MemberDictationProgress, 'key' | 'storage' | 'dictationId'>): Observable<void> {
    if (progress.storage === 'cloud' && progress.dictationId != null && progress.dictationId > 0) {
      return this.http.delete<void>(`${this.baseUrl}/${progress.dictationId}`);
    }
    return from(this.localProgress.deleteByKey(progress.key));
  }

  private save(
    dictation: Dictation,
    dictationType: DictationType,
    practiceType: VocabPracticeType,
    mark: number,
    questions: Array<LocalQuestionAttempt & { vocabId?: number }>,
  ): Observable<SaveProgressResult> {
    const isCloud = dictation.id != null && dictation.id > 0;
    if (this.authService.isAuthenticated() && isCloud) {
      const request: SaveDictationProgressRequest = {
        dictationId: dictation.id,
        practiceType,
        mark,
        questions,
      };
      return this.http.post<SaveDictationProgressResponse>(`${this.baseUrl}/save`, request).pipe(
        map(resp => ({
          dictation: { ...resp.dictation, options: dictation.options },
          progress: mapDetailDtoToProgress(resp.progress),
        })),
      );
    }

    return from(
      this.localProgress.save({
        dictation,
        dictationType,
        practiceType,
        questions,
      }),
    ).pipe(
      map(progress => ({
        dictation: isCloud ? dictation : { ...dictation, localProgressKey: progress.key },
        progress,
      })),
    );
  }
}
