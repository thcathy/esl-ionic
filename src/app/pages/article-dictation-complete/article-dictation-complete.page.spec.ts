import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick, waitForAsync} from '@angular/core/testing';
import {of} from 'rxjs';

import {ArticleDictationCompletePage} from './article-dictation-complete.page';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {dictation1, dictation1Histories, member1} from '../../../testing/test-data';
import {FFSAuthServiceSpy, InAppReviewServiceSpy, ManageVocabHistoryServiceSpy, NavigationServiceSpy, StorageSpy} from '../../../testing/mocks-ionic';
import {DictationService} from '../../services/dictation/dictation.service';
import {ActivatedRoute, convertToParamMap} from '@angular/router';
import {ManageVocabHistoryService} from '../../services/member/manage-vocab-history.service';
import {StorageService} from '../../services/storage.service';
import {FFSAuthService} from '../../services/auth.service';
import {NavigationService} from '../../services/navigation.service';
import {Dictation, Dictations} from '../../entity/dictation';
import {InAppReviewService} from '../../services/in-app-review.service';

describe('ArticleDictationCompletePage', () => {
  let component: ArticleDictationCompletePage;
  let fixture: ComponentFixture<ArticleDictationCompletePage>;
  let dictationServiceSpy;
  let authServiceSpy;
  let navigationServiceSpy;
  let inAppReviewServiceSpy;

  beforeEach(waitForAsync(() => {
    dictationServiceSpy = jasmine.createSpyObj('DictationService', ['createSentenceDictationHistory', 'isInstantDictation']);
    dictationServiceSpy.isInstantDictation.and.returnValue(false);

    authServiceSpy = FFSAuthServiceSpy();
    authServiceSpy.isAuthenticated.and.returnValue(true);

    navigationServiceSpy = NavigationServiceSpy();
    navigationServiceSpy.editDictation = jasmine.createSpy('editDictation');
    inAppReviewServiceSpy = InAppReviewServiceSpy();

    const params = {
      'dictation': dictation1,
      'histories': dictation1Histories
    };
    const storageSpy = StorageSpy();
    storageSpy.get.and.callFake((param) => params[param]);

    TestBed.configureTestingModule({
      declarations: [ ArticleDictationCompletePage,  ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: DictationService, useValue: dictationServiceSpy},
        { provide: StorageService, useValue: storageSpy },
        { provide: ManageVocabHistoryService, useValue: ManageVocabHistoryServiceSpy},
        { provide: FFSAuthService, useValue: authServiceSpy },
        { provide: NavigationService, useValue: navigationServiceSpy },
        { provide: InAppReviewService, useValue: inAppReviewServiceSpy },
        { provide: ActivatedRoute, useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                historyStored: 'true'
              })
            }
          }},
      ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ArticleDictationCompletePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should not call create history if history stored is true', fakeAsync(() => {
    fixture.detectChanges();
    expect(dictationServiceSpy.createSentenceDictationHistory.calls.count()).toEqual(0);
  }));

  it('should not call create history if not authenticated', fakeAsync(() => {
    authServiceSpy.isAuthenticated.and.returnValue(false);
    component.historyStored = false;
    component.init();
    expect(dictationServiceSpy.createSentenceDictationHistory.calls.count()).toEqual(0);
  }));

  describe('in-app review', () => {
    it('calls considerReview after ionViewDidEnter regardless of history HTTP', fakeAsync(() => {
      dictationServiceSpy.createSentenceDictationHistory.and.returnValue({ subscribe: () => ({}) });
      component.ionViewDidEnter();
      tick();

      expect(inAppReviewServiceSpy.considerReview).toHaveBeenCalledTimes(1);
    }));

    it('calls considerReview when historyStored skips history HTTP', fakeAsync(() => {
      const params = {
        'dictation': dictation1,
        'histories': dictation1Histories,
        'historyStored': true,
      };
      const storageSpy = TestBed.inject(StorageService) as jasmine.SpyObj<StorageService>;
      storageSpy.get.and.callFake((key: string) => Promise.resolve(params[key]));

      component.ionViewDidEnter();
      tick();

      expect(dictationServiceSpy.createSentenceDictationHistory).not.toHaveBeenCalled();
      expect(inAppReviewServiceSpy.considerReview).toHaveBeenCalledTimes(1);
    }));
  });

  describe('showEditButton', () => {
    function ownerFillInDictation(): Dictation {
      const dictation = { ...dictation1, id: 1, source: Dictations.Source.FillIn, creator: member1 };
      return dictation;
    }

    beforeEach(() => {
      authServiceSpy.isAuthenticated.and.returnValue(true);
      authServiceSpy.userProfile = { email: member1.emailAddress };
    });

    it('returns true for owner FillIn saved dictation', () => {
      component.dictation = ownerFillInDictation();
      expect(component.showEditButton()).toBeTrue();
    });

    it('returns false for non-owner', () => {
      component.dictation = ownerFillInDictation();
      authServiceSpy.userProfile = { email: 'other@gmail.com' };
      expect(component.showEditButton()).toBeFalse();
    });

    it('returns false when unauthenticated', () => {
      component.dictation = ownerFillInDictation();
      authServiceSpy.isAuthenticated.and.returnValue(false);
      expect(component.showEditButton()).toBeFalse();
    });

    it('returns false for non-FillIn source', () => {
      component.dictation = { ...ownerFillInDictation(), source: Dictations.Source.Generate };
      expect(component.showEditButton()).toBeFalse();
    });

    it('returns false when id <= 0', () => {
      component.dictation = { ...ownerFillInDictation(), id: 0 };
      expect(component.showEditButton()).toBeFalse();
    });

    it('returns false when creator is undefined', () => {
      component.dictation = { ...ownerFillInDictation(), creator: undefined };
      expect(component.showEditButton()).toBeFalse();
    });

    describe('Retry Incorrect', () => {
      const wrong = 'I walk to school every single morning now.';

      function savedDictation(): Dictation {
        return {
          ...dictation1,
          id: 12,
          sentenceLength: 'Long',
          article: `${wrong} She runs fast today.`,
        };
      }

      beforeEach(() => {
        dictationServiceSpy.getById = jasmine.createSpy('getById').and.returnValue(of(savedDictation()));
        dictationServiceSpy.isInstantDictation.and.callFake((dictation: Dictation) => dictation.id < 0);
        if (!jasmine.isSpy(component.ionicComponentService.showLoading)) {
          spyOn(component.ionicComponentService, 'showLoading').and.resolveTo({ dismiss() {} } as never);
        }
        component.dictationCard = { prepareStartDictation: (dictation: Dictation) => dictation } as never;
      });

      it('is offered for a saved list with a wrong sentence, and hidden for an instant list or a perfect run', () => {
        component.dictation = savedDictation();
        component.histories = [
          { question: wrong, answer: '', questionSegments: ['I'], isCorrect: [false] },
        ];
        expect(component.showRetryIncorrect()).toBeTrue();

        component.histories = [
          { question: 'She runs.', answer: 'She runs.', questionSegments: ['She'], isCorrect: [true] },
        ];
        expect(component.showRetryIncorrect()).toBeFalse();

        component.dictation = { ...savedDictation(), id: -1 };
        component.histories = [
          { question: wrong, answer: '', questionSegments: ['I'], isCorrect: [false] },
        ];
        expect(component.showRetryIncorrect()).toBeFalse();
      });

      it('retries the saved list and this run’s wrong sentences without making a new list', fakeAsync(() => {
        component.dictation = savedDictation();
        component.histories = [
          { question: wrong, answer: '', questionSegments: ['I'], isCorrect: [false] },
          { question: 'She runs.', answer: 'She runs.', questionSegments: ['She'], isCorrect: [true] },
        ];

        component.retryWithOptions(true);
        tick();

        expect(dictationServiceSpy.getById).toHaveBeenCalledOnceWith(12);
        const started = navigationServiceSpy.retryDictation.calls.mostRecent().args[0] as Dictation;
        expect(started.id).toBe(12);
        expect(started.sentenceLength).toBe('Long');
        expect(started.article).toBe(savedDictation().article);
        expect(started.options.retryWrongWord).toBeTrue();
        expect(started.options.sentenceHistories.map(history => history.question)).toEqual([
          wrong,
          'She runs.',
        ]);
      }));
    });

    it('Edit tap calls navigationService.editDictation once', () => {
      const dictation = ownerFillInDictation();
      component.dictation = dictation;
      component.navigationService.editDictation(dictation);
      expect(navigationServiceSpy.editDictation).toHaveBeenCalledOnceWith(dictation);
    });
  });
});
