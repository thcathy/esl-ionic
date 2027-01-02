import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, TestBed, waitForAsync} from '@angular/core/testing';
import {NEVER, of, throwError} from 'rxjs';

import {ArticleDictationCompletePage} from './article-dictation-complete.page';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {dictation1, dictation1Histories, member1} from '../../../testing/test-data';
import {FFSAuthServiceSpy, InAppReviewServiceSpy, IonicComponentServiceSpy, ManageVocabHistoryServiceSpy, NavigationServiceSpy, StorageSpy} from '../../../testing/mocks-ionic';
import {DictationService} from '../../services/dictation/dictation.service';
import {DictationProgressService} from '../../services/dictation/dictation-progress.service';
import {IonicComponentService} from '../../services/ionic-component.service';
import {ManageVocabHistoryService} from '../../services/member/manage-vocab-history.service';
import {StorageService} from '../../services/storage.service';
import {FFSAuthService} from '../../services/auth.service';
import {NavigationService} from '../../services/navigation.service';
import {Dictation, Dictations} from '../../entity/dictation';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {InAppReviewService} from '../../services/in-app-review.service';
import {SpeechService} from '../../services/speech.service';
import {EditDictationPageMode} from '../edit-dictation/edit-dictation-page-enum';

describe('ArticleDictationCompletePage', () => {
  let component: ArticleDictationCompletePage;
  let fixture: ComponentFixture<ArticleDictationCompletePage>;
  let dictationServiceSpy;
  let dictationProgressServiceSpy;
  let authServiceSpy;
  let navigationServiceSpy;
  let inAppReviewServiceSpy;
  let ionicComponentServiceSpy;
  let speechServiceSpy;
  let storageSpy;

  beforeEach(waitForAsync(() => {
    dictationServiceSpy = jasmine.createSpyObj('DictationService', ['createSentenceDictationHistory', 'isInstantDictation', 'getById']);
    dictationServiceSpy.isInstantDictation.and.callFake((d: Dictation) => !!d && d.id < 0);
    dictationProgressServiceSpy = jasmine.createSpyObj('DictationProgressService', ['saveArticleProgress']);
    dictationProgressServiceSpy.saveArticleProgress.and.callFake((dictation: Dictation) => of({
      dictation,
      progress: { key: dictation.id > 0 ? `cloud:${dictation.id}` : 'local:test' },
    }));

    authServiceSpy = FFSAuthServiceSpy();
    authServiceSpy.isAuthenticated.and.returnValue(true);

    navigationServiceSpy = NavigationServiceSpy();
    navigationServiceSpy.editDictation = jasmine.createSpy('editDictation');
    inAppReviewServiceSpy = InAppReviewServiceSpy();
    ionicComponentServiceSpy = IonicComponentServiceSpy();
    speechServiceSpy = jasmine.createSpyObj('SpeechService', ['ensureVoiceLoaded']);

    const params = {
      'dictation': dictation1,
      'histories': dictation1Histories,
      'fromHistory': false,
      'historySaved': false,
    };
    storageSpy = StorageSpy();
    storageSpy.get.and.callFake((param) => Promise.resolve(params[param]));

    TestBed.configureTestingModule({
      declarations: [ ArticleDictationCompletePage ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: DictationService, useValue: dictationServiceSpy },
        { provide: DictationProgressService, useValue: dictationProgressServiceSpy },
        { provide: StorageService, useValue: storageSpy },
        { provide: ManageVocabHistoryService, useValue: ManageVocabHistoryServiceSpy() },
        { provide: FFSAuthService, useValue: authServiceSpy },
        { provide: NavigationService, useValue: navigationServiceSpy },
        { provide: InAppReviewService, useValue: inAppReviewServiceSpy },
        { provide: IonicComponentService, useValue: ionicComponentServiceSpy },
        { provide: SpeechService, useValue: speechServiceSpy },
      ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ArticleDictationCompletePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('Saving sentence dictation history', () => {
    it('saves history for an authenticated run of a saved sentence dictation', async () => {
      dictationProgressServiceSpy.saveArticleProgress.and.returnValue(NEVER);

      await component.init();

      expect(dictationProgressServiceSpy.saveArticleProgress).toHaveBeenCalledTimes(1);
    });

    it('persists historySaved without flipping fromHistory so re-entry does not double-save', async () => {
      const store: Record<string, any> = {
        dictation: dictation1,
        histories: dictation1Histories,
        fromHistory: false,
        historySaved: false,
      };
      storageSpy.get.and.callFake((key: string) => Promise.resolve(store[key]));
      storageSpy.set.and.callFake((key: string, value: any) => {
        store[key] = value;
        return Promise.resolve();
      });
      dictationProgressServiceSpy.saveArticleProgress.and.returnValue(of({ dictation: dictation1, progress: { key: 'cloud:1' } }));

      await component.init();

      expect(dictationProgressServiceSpy.saveArticleProgress).toHaveBeenCalledTimes(1);
      expect(component.historySaved).toBeTrue();
      expect(component.fromHistory).toBeFalse();
      expect(store['historySaved']).toBeTrue();

      await component.init();
      expect(dictationProgressServiceSpy.saveArticleProgress).toHaveBeenCalledTimes(1);
    });

    it('shows a toast when saving sentence history fails', async () => {
      dictationProgressServiceSpy.saveArticleProgress.and.returnValue(throwError(() => new Error('save failed')));

      await component.init();

      expect(ionicComponentServiceSpy.showToastMessage).toHaveBeenCalledWith('Fail to save practice history', 'top');
      expect(component.savingHistory).toBeFalse();
      expect(component.historySaved).toBeFalse();
    });

    it('skips saving when opened from history (fromHistory or legacy historyStored), and delegates guest/instant runs to DictationProgressService', async () => {
      const fromHistoryParams = { 'dictation': dictation1, 'histories': dictation1Histories, 'fromHistory': true };
      storageSpy.get.and.callFake((key: string) => Promise.resolve(fromHistoryParams[key]));
      await component.init();

      const legacyStoredParams = { 'dictation': dictation1, 'histories': dictation1Histories, 'historyStored': true };
      storageSpy.get.and.callFake((key: string) => Promise.resolve(legacyStoredParams[key]));
      await component.init();

      expect(dictationProgressServiceSpy.saveArticleProgress).not.toHaveBeenCalled();

      const loggedOutParams = { 'dictation': dictation1, 'histories': dictation1Histories, 'fromHistory': false };
      storageSpy.get.and.callFake((key: string) => Promise.resolve(loggedOutParams[key]));
      authServiceSpy.isAuthenticated.and.returnValue(false);
      await component.init();

      const instantParams = { 'dictation': { ...dictation1, id: -1 }, 'histories': dictation1Histories, 'fromHistory': false };
      storageSpy.get.and.callFake((key: string) => Promise.resolve(instantParams[key]));
      authServiceSpy.isAuthenticated.and.returnValue(true);
      await component.init();

      expect(dictationProgressServiceSpy.saveArticleProgress).toHaveBeenCalledTimes(2);
    });
  });

  describe('In-app review', () => {
    it('always considers review after entering whether history is saved or skipped', async () => {
      dictationProgressServiceSpy.saveArticleProgress.and.returnValue(NEVER);
      await component.init();
      expect(inAppReviewServiceSpy.considerReview).toHaveBeenCalledTimes(1);

      inAppReviewServiceSpy.considerReview.calls.reset();
      dictationProgressServiceSpy.saveArticleProgress.calls.reset();
      const params = {
        'dictation': dictation1,
        'histories': dictation1Histories,
        'historyStored': true,
      };
      storageSpy.get.and.callFake((key: string) => Promise.resolve(params[key]));
      await component.init();

      expect(dictationProgressServiceSpy.saveArticleProgress).not.toHaveBeenCalled();
      expect(inAppReviewServiceSpy.considerReview).toHaveBeenCalledTimes(1);
    });
  });

  describe('Edit button on Finished Practice', () => {
    function ownerFillInDictation(): Dictation {
      return { ...dictation1, id: 1, source: Dictations.Source.FillIn, creator: member1 };
    }

    beforeEach(() => {
      authServiceSpy.isAuthenticated.and.returnValue(true);
      authServiceSpy.userProfile = { email: member1.emailAddress };
    });

    it('shows Edit for the authenticated owner of a saved FillIn dictation and opens Edit mode', () => {
      const dictation = ownerFillInDictation();
      component.dictation = dictation;

      expect(component.showEditButton()).toBeTrue();
      component.editDictation();

      expect(navigationServiceSpy.editDictation).toHaveBeenCalledOnceWith(dictation, EditDictationPageMode.Edit);
    });

    it('hides Edit for non-owners, logged-out saved dictations, missing user profile, non-FillIn sources, id 0, and missing creator', () => {
      component.dictation = ownerFillInDictation();
      authServiceSpy.userProfile = { email: 'other@gmail.com' };
      expect(component.showEditButton()).toBeFalse();

      authServiceSpy.userProfile = { email: member1.emailAddress };
      authServiceSpy.isAuthenticated.and.returnValue(false);
      expect(component.showEditButton()).toBeFalse();

      authServiceSpy.isAuthenticated.and.returnValue(true);
      component.dictation = { ...ownerFillInDictation(), source: Dictations.Source.Generate };
      expect(component.showEditButton()).toBeFalse();

      component.dictation = { ...ownerFillInDictation(), id: -1, source: Dictations.Source.Generate };
      expect(component.showEditButton()).toBeFalse();

      component.dictation = { ...ownerFillInDictation(), id: 0 };
      expect(component.showEditButton()).toBeFalse();

      component.dictation = { ...ownerFillInDictation(), creator: undefined };
      expect(component.showEditButton()).toBeFalse();

      authServiceSpy.userProfile = undefined;
      expect(component.showEditButton()).toBeFalse();
    });

    it('shows Edit for an instant FillIn dictation logged out or logged in and opens Start mode', () => {
      const instant = { ...dictation1, id: -1, source: Dictations.Source.FillIn };
      component.dictation = instant;

      authServiceSpy.isAuthenticated.and.returnValue(false);
      expect(component.showEditButton()).toBeTrue();
      component.editDictation();

      authServiceSpy.isAuthenticated.and.returnValue(true);
      expect(component.showEditButton()).toBeTrue();
      component.editDictation();

      expect(navigationServiceSpy.editDictation.calls.allArgs()).toEqual([
        [instant, EditDictationPageMode.Start],
        [instant, EditDictationPageMode.Start],
      ]);
    });
  });

  describe('Retry on Finished Practice', () => {
    it('shows practice options and restarts an instant sentence dictation directly with selected options', async () => {
      const instant = {
        ...dictation1,
        id: -1,
        source: Dictations.Source.FillIn,
        options: { practiceType: VocabPracticeType.Spell, practiceQuestionKeys: ['I go to school.'] },
      };
      const params = {
        'dictation': instant,
        'histories': dictation1Histories,
        'historyStored': false,
      };
      storageSpy.get.and.callFake((key: string) => Promise.resolve(params[key]));

      await component.init();
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();

      const cardEl = fixture.nativeElement.querySelector('app-dictation-card');
      expect(cardEl.querySelector('app-vocab-practice-type-selector')).not.toBeNull();
      expect(cardEl.querySelector('app-voice-mode-selector')).not.toBeNull();

      component.dictationCard.onPracticeTypeChange(VocabPracticeType.Paper);
      await component.retryWithOptions();

      expect(speechServiceSpy.ensureVoiceLoaded).toHaveBeenCalledTimes(1);
      expect(dictationServiceSpy.getById).not.toHaveBeenCalled();
      expect(navigationServiceSpy.retryDictation).toHaveBeenCalledTimes(1);
      const restarted = <Dictation>navigationServiceSpy.retryDictation.calls.mostRecent().args[0];
      expect(restarted.options.practiceType).toEqual(VocabPracticeType.Paper);
      expect(restarted.options.practiceQuestionKeys).toBeUndefined();
    });
  });
});
