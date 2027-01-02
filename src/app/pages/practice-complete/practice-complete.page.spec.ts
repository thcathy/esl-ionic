import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick, waitForAsync} from '@angular/core/testing';

import {NEVER, of, throwError} from 'rxjs';
import {
  DictationServiceSpy,
  FFSAuthServiceSpy,
  InAppReviewServiceSpy,
  IonicComponentServiceSpy,
  ManageVocabHistoryServiceSpy,
  NavigationServiceSpy,
  StorageSpy,
  VocabPracticeServiceSpy
} from '../../../testing/mocks-ionic';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {member1, TestData, vocab_apple, vocab_banana} from '../../../testing/test-data';
import {Dictation, Dictations} from '../../entity/dictation';
import {VocabPractice} from '../../entity/voacb-practice';
import {VocabPracticeHistory} from '../../entity/vocab-practice-history';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {EditDictationPageMode} from '../edit-dictation/edit-dictation-page-enum';
import {FFSAuthService} from '../../services/auth.service';
import {DictationService} from '../../services/dictation/dictation.service';
import {DictationProgressService} from '../../services/dictation/dictation-progress.service';
import {IonicComponentService} from '../../services/ionic-component.service';
import {ManageVocabHistoryService} from '../../services/member/manage-vocab-history.service';
import {NavigationService} from '../../services/navigation.service';
import {VocabPracticeService} from '../../services/practice/vocab-practice.service';
import {StorageService} from '../../services/storage.service';
import {InAppReviewService} from '../../services/in-app-review.service';
import {SpeechService} from '../../services/speech.service';
import {PracticeCompletePage, PracticeCompletePageInput} from './practice-complete.page';

describe('PracticeCompletePage', () => {
  let component: PracticeCompletePage;
  let fixture: ComponentFixture<PracticeCompletePage>;
  let dictationServiceSpy, dictationProgressServiceSpy, vocabPracticeServiceSpy, storageSpy,
    authServiceSpy, navigationServiceSpy, manageVocabHistoryServiceSpy, ionicComponentServiceSpy,
    inAppReviewServiceSpy, speechServiceSpy;
  let defaultInput;

  beforeEach(waitForAsync(() => {
    vocabPracticeServiceSpy = VocabPracticeServiceSpy();
    dictationServiceSpy = DictationServiceSpy();
    dictationProgressServiceSpy = jasmine.createSpyObj('DictationProgressService', ['saveVocabProgress']);
    dictationProgressServiceSpy.saveVocabProgress.and.callFake((dictation: Dictation) => of({
      dictation,
      progress: { key: dictation.id > 0 ? `cloud:${dictation.id}` : 'local:test' },
    }));
    storageSpy = StorageSpy();
    authServiceSpy = FFSAuthServiceSpy();
    navigationServiceSpy = NavigationServiceSpy();
    navigationServiceSpy.editDictation = jasmine.createSpy('editDictation');
    manageVocabHistoryServiceSpy = ManageVocabHistoryServiceSpy();
    ionicComponentServiceSpy = IonicComponentServiceSpy();
    inAppReviewServiceSpy = InAppReviewServiceSpy();
    speechServiceSpy = jasmine.createSpyObj('SpeechService', ['ensureVoiceLoaded']);

    TestBed.configureTestingModule({
      declarations: [ PracticeCompletePage ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: DictationService, useValue: dictationServiceSpy},
        { provide: DictationProgressService, useValue: dictationProgressServiceSpy},
        { provide: VocabPracticeService, useValue: vocabPracticeServiceSpy},
        { provide: StorageService, useValue: storageSpy },
        { provide: FFSAuthService, useValue: authServiceSpy },
        { provide: NavigationService, useValue: navigationServiceSpy },
        { provide: ManageVocabHistoryService, useValue: manageVocabHistoryServiceSpy },
        { provide: IonicComponentService, useValue: ionicComponentServiceSpy },
        { provide: InAppReviewService, useValue: inAppReviewServiceSpy },
        { provide: SpeechService, useValue: speechServiceSpy },
      ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(PracticeCompletePage);
    component = fixture.componentInstance;
    const dictation = TestData.fillInDictation();
    dictation.options = { 'practiceType': VocabPracticeType.Puzzle };
    defaultInput = <PracticeCompletePageInput>{
      dictation: dictation,
      mark: dictation.vocabs.length - 1,
      histories: TestData.vocabPracticeHistories,
      fromHistory: false,
      historySaved: false,
    };
  });

  const vocabCat: VocabPractice = { ...vocab_apple, id: 2, word: 'cat' };

  function createInstantDictation(options: Partial<Dictations.Options> = {}): Dictation {
    const dictation = TestData.instantDictation();
    dictation.id = -1;
    Object.assign(dictation.options, { practiceType: VocabPracticeType.Spell, ...options });
    return dictation;
  }

  function enterPage(input: Partial<PracticeCompletePageInput>): void {
    Object.assign(defaultInput, input);
    const params = { 'practiceCompletePageInput': defaultInput };
    storageSpy.get.and.callFake((param) => params[param]);
    component.ionViewWillEnter();
    tick();
    fixture.detectChanges();
  }

  function retryButtonLabels(): string[] {
    return Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll('.complete-retry-actions ion-button')
    ).map(el => el.textContent?.trim() ?? '');
  }

  describe('history', () => {
    it('does not save when opened from history (fromHistory or legacy historyStored)', fakeAsync(() => {
      defaultInput.dictation = TestData.fillInDictation();
      defaultInput.dictation.options = { practiceType: VocabPracticeType.Spell };
      defaultInput.fromHistory = true;
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      authServiceSpy.isAuthenticated.and.returnValue(true);

      component.ionViewWillEnter();
      tick();
      expect(dictationProgressServiceSpy.saveVocabProgress).not.toHaveBeenCalled();

      defaultInput.fromHistory = undefined;
      defaultInput.historyStored = true;
      component.ionViewWillEnter();
      tick();
      expect(dictationProgressServiceSpy.saveVocabProgress).not.toHaveBeenCalled();
    }));

    it('persists historySaved without flipping fromHistory so re-entry does not double-save', fakeAsync(() => {
      const dictation = TestData.fillInDictation();
      dictation.options = { practiceType: VocabPracticeType.Spell };
      const store: Record<string, any> = {
        practiceCompletePageInput: {
          ...defaultInput,
          dictation,
          fromHistory: false,
          historySaved: false,
        },
      };
      storageSpy.get.and.callFake((key: string) => Promise.resolve(store[key]));
      storageSpy.set.and.callFake((key: string, value: any) => {
        store[key] = value;
        return Promise.resolve();
      });
      authServiceSpy.isAuthenticated.and.returnValue(true);
      dictationProgressServiceSpy.saveVocabProgress.and.returnValue(of({ dictation, progress: { key: 'cloud:1' } }));

      component.ionViewWillEnter();
      tick();

      expect(dictationProgressServiceSpy.saveVocabProgress).toHaveBeenCalledTimes(1);
      expect(component.historySaved).toBeTrue();
      expect(component.fromHistory).toBeFalse();
      expect(component.showRecommendButton()).toBeTrue();
      expect(store['practiceCompletePageInput'].historySaved).toBeTrue();
      expect(store['practiceCompletePageInput'].fromHistory).toBeFalse();

      // Re-entering (e.g. Edit -> Back or refresh) must not save again
      component.ionViewWillEnter();
      tick();
      expect(dictationProgressServiceSpy.saveVocabProgress).toHaveBeenCalledTimes(1);
    }));

    it('shows a toast instead of alert when saving history fails', fakeAsync(() => {
      const dictation = TestData.fillInDictation();
      dictation.options = { practiceType: VocabPracticeType.Spell };
      defaultInput.dictation = dictation;
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      authServiceSpy.isAuthenticated.and.returnValue(true);
      dictationProgressServiceSpy.saveVocabProgress.and.returnValue(throwError(() => new Error('network error')));
      const alertSpy = spyOn(window, 'alert');

      component.ionViewWillEnter();
      tick();

      expect(alertSpy).not.toHaveBeenCalled();
      expect(ionicComponentServiceSpy.showToastMessage).toHaveBeenCalledWith('Fail to save practice history', 'top');
      expect(component.savingHistory).toBeFalse();
      expect(component.historySaved).toBeFalse();
    }));

    it('does not save Generate/Select vocabulary when logged out, but routes FillIn runs through DictationProgressService', fakeAsync(() => {
      defaultInput.dictation = TestData.generateDictation();
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      authServiceSpy.isAuthenticated.and.returnValue(false);

      component.ionViewWillEnter();
      tick();

      expect(vocabPracticeServiceSpy.saveHistory.calls.count()).toEqual(0);
      expect(manageVocabHistoryServiceSpy.classifyVocabulary.calls.count()).toEqual(0);
      expect(dictationProgressServiceSpy.saveVocabProgress).not.toHaveBeenCalled();

      defaultInput.dictation = createInstantDictation();
      component.ionViewWillEnter();
      tick();

      expect(dictationProgressServiceSpy.saveVocabProgress).toHaveBeenCalledTimes(1);
    }));

    it('saves Puzzle runs for FillIn dictations through DictationProgressService', fakeAsync(() => {
      defaultInput.dictation = TestData.fillInDictation();
      defaultInput.dictation.options = { practiceType: VocabPracticeType.Puzzle };
      authServiceSpy.isAuthenticated.and.returnValue(true);
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      component.ionViewWillEnter();
      tick();

      expect(vocabPracticeServiceSpy.saveHistory).toHaveBeenCalledTimes(0);
      expect(dictationProgressServiceSpy.saveVocabProgress).toHaveBeenCalledWith(
        defaultInput.dictation,
        VocabPracticeType.Puzzle,
        defaultInput.mark,
        defaultInput.histories,
      );
    }));

    it('saves Puzzle runs for Generate vocabulary exercises to MemberVocabulary when authenticated', fakeAsync(() => {
      defaultInput.dictation = TestData.generateDictation();
      defaultInput.dictation.options = { practiceType: VocabPracticeType.Puzzle };
      authServiceSpy.isAuthenticated.and.returnValue(true);
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      component.ionViewWillEnter();
      tick();

      expect(vocabPracticeServiceSpy.saveHistory).toHaveBeenCalledTimes(1);
      expect(dictationProgressServiceSpy.saveVocabProgress).not.toHaveBeenCalled();
    }));

    describe('Write on paper', () => {
      it('saves a Fill-in list with the tick and an empty answer', fakeAsync(() => {
        const histories = [
          { answer: '', correct: true, question: { word: 'apple' } },
          { answer: '', correct: false, question: { word: 'playground' } },
        ];
        defaultInput.dictation = TestData.fillInDictation();
        defaultInput.dictation.options = { practiceType: VocabPracticeType.Paper };
        defaultInput.histories = histories;
        defaultInput.mark = 1;
        const params = { 'practiceCompletePageInput': defaultInput };
        storageSpy.get.and.callFake((param) => params[param]);
        authServiceSpy.isAuthenticated.and.returnValue(true);
        dictationProgressServiceSpy.saveVocabProgress.and.returnValue(of({ dictation: defaultInput.dictation, progress: { key: 'cloud:1' } }));

        component.ionViewWillEnter();
        tick();

        expect(dictationProgressServiceSpy.saveVocabProgress).toHaveBeenCalledWith(
          defaultInput.dictation,
          VocabPracticeType.Paper,
          1,
          histories,
        );
        expect(vocabPracticeServiceSpy.saveHistory).not.toHaveBeenCalled();
      }));

      it('saves a generated list instead of skipping it like Puzzle', fakeAsync(() => {
        defaultInput.dictation = TestData.generateDictation();
        defaultInput.dictation.options.practiceType = VocabPracticeType.Paper;
        const params = { 'practiceCompletePageInput': defaultInput };
        storageSpy.get.and.callFake((param) => params[param]);
        authServiceSpy.isAuthenticated.and.returnValue(true);

        component.ionViewWillEnter();
        tick();

        expect(vocabPracticeServiceSpy.saveHistory).toHaveBeenCalledTimes(1);
        expect(dictationServiceSpy.createVocabDictationHistory).not.toHaveBeenCalled();
      }));
    });

    it('saves a generated spelling list to member vocabulary', fakeAsync(() => {
      defaultInput.dictation = TestData.generateDictation();
      defaultInput.dictation.options.practiceType = VocabPracticeType.Spell;
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      authServiceSpy.isAuthenticated.and.returnValue(true);
      component.ionViewWillEnter();
      tick();

      expect(vocabPracticeServiceSpy.saveHistory.calls.count()).toEqual(1);
      expect(manageVocabHistoryServiceSpy.classifyVocabulary.calls.count()).toEqual(1);
      expect(dictationServiceSpy.createVocabDictationHistory.calls.count()).toEqual(0);
    }));

    it('saves a Select list to member vocabulary', fakeAsync(() => {
      defaultInput.dictation = TestData.selectDictation();
      defaultInput.dictation.options.practiceType = VocabPracticeType.Spell;
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      authServiceSpy.isAuthenticated.and.returnValue(true);
      component.ionViewWillEnter();
      tick();

      expect(component.showOpenMyVocabulary()).toBeTrue();
      expect(vocabPracticeServiceSpy.saveHistory.calls.count()).toEqual(1);
      expect(manageVocabHistoryServiceSpy.classifyVocabulary.calls.count()).toEqual(1);
      expect(dictationServiceSpy.createVocabDictationHistory.calls.count()).toEqual(0);
    }));
  });

  describe('Retry on Finished Practice', () => {
    it('restarts a generated dictation directly with the selected practice type without fetching by id', fakeAsync(() => {
      defaultInput.dictation = TestData.generateDictation();
      defaultInput.dictation = defaultInput.dictation.withRetryWrongWordOptions();
      defaultInput.dictation.options.practiceType = VocabPracticeType.Puzzle;
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      component.ionViewWillEnter();
      tick();
      fixture.detectChanges();

      component.dictationCard.onPracticeTypeChange(VocabPracticeType.Paper);
      component.retryWithOptions(false);

      expect(speechServiceSpy.ensureVoiceLoaded).toHaveBeenCalledTimes(1);
      expect(dictationServiceSpy.getById).not.toHaveBeenCalled();
      expect(navigationServiceSpy.retryDictation).toHaveBeenCalledTimes(1);
      const dictationInParam = <Dictation>navigationServiceSpy.retryDictation.calls.mostRecent().args[0];
      expect(dictationInParam.options.practiceType).toEqual(VocabPracticeType.Paper);
      expect(dictationInParam.options.retryWrongWord).toBeFalse();
      expect(dictationInParam.options.vocabPracticeHistories?.length).toEqual(0);
    }));

    it('shows practice options and restarts an instant dictation directly with selected options on Retry All', fakeAsync(() => {
      const instant = TestData.instantDictation();
      instant.id = -1;
      instant.options = { practiceType: VocabPracticeType.Spell };
      defaultInput.dictation = instant;
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);

      component.ionViewWillEnter();
      tick();
      fixture.detectChanges();

      const cardEl = fixture.nativeElement.querySelector('app-dictation-card');
      expect(cardEl.querySelector('app-vocab-practice-type-selector')).not.toBeNull();
      expect(cardEl.querySelector('app-voice-mode-selector')).not.toBeNull();

      component.dictationCard.onPracticeTypeChange(VocabPracticeType.Paper);
      component.retryWithOptions(false);

      expect(speechServiceSpy.ensureVoiceLoaded).toHaveBeenCalledTimes(1);
      expect(dictationServiceSpy.getById).not.toHaveBeenCalled();
      expect(navigationServiceSpy.retryDictation).toHaveBeenCalledTimes(1);
      const restarted = <Dictation>navigationServiceSpy.retryDictation.calls.mostRecent().args[0];
      expect(restarted.options.practiceType).toEqual(VocabPracticeType.Paper);
      expect(restarted.options.retryWrongWord).toBeFalse();
      expect(restarted.options.vocabPracticeHistories?.length).toEqual(0);
      expect(restarted.options.practiceQuestionKeys).toBeUndefined();
    }));

    it('restarts an instant dictation on Retry Incorrect with only this run histories and selected practice type without saving', fakeAsync(() => {
      const instant = createInstantDictation();
      const originalWords = instant.vocabs.map(v => v.word);
      authServiceSpy.isAuthenticated.and.returnValue(true);

      enterPage({ dictation: instant, histories: TestData.vocabPracticeHistories, mark: 1 });
      component.dictationCard.onPracticeTypeChange(VocabPracticeType.Paper);
      component.retryWithOptions(true);

      expect(dictationServiceSpy.getById).not.toHaveBeenCalled();
      expect(dictationProgressServiceSpy.saveVocabProgress).toHaveBeenCalledTimes(1);
      expect(vocabPracticeServiceSpy.saveHistory).not.toHaveBeenCalled();
      expect(speechServiceSpy.ensureVoiceLoaded).toHaveBeenCalledTimes(1);
      expect(navigationServiceSpy.retryDictation).toHaveBeenCalledTimes(1);

      const restarted = <Dictation>navigationServiceSpy.retryDictation.calls.mostRecent().args[0];
      expect(restarted.id).toEqual(-1);
      expect(restarted.vocabs.map(v => v.word)).toEqual(originalWords);
      expect(restarted.options.retryWrongWord).toBeTrue();
      expect(restarted.options.vocabPracticeHistories).toEqual(TestData.vocabPracticeHistories);
      expect(restarted.options.practiceType).toEqual(VocabPracticeType.Paper);
    }));

    it('replaces vocabPracticeHistories with only the latest run histories on chained instant Retry Incorrect', fakeAsync(() => {
      const previousHistories: VocabPracticeHistory[] = [
        { question: vocab_apple, correct: true },
        { question: vocab_banana, correct: false },
        { question: vocabCat, correct: false },
      ];
      const latestHistories: VocabPracticeHistory[] = [
        { question: vocab_banana, correct: true },
        { question: vocabCat, correct: false },
      ];
      const instant = createInstantDictation({
        retryWrongWord: true,
        vocabPracticeHistories: previousHistories,
      });

      enterPage({ dictation: instant, histories: latestHistories, mark: 1 });
      component.retryWithOptions(true);

      expect(dictationServiceSpy.getById).not.toHaveBeenCalled();
      expect(navigationServiceSpy.retryDictation).toHaveBeenCalledTimes(1);

      const restarted = <Dictation>navigationServiceSpy.retryDictation.calls.mostRecent().args[0];
      expect(restarted.id).toEqual(-1);
      expect(restarted.vocabs.map(v => v.word)).toEqual(['apple', 'banana', 'cat']);
      expect(restarted.options.retryWrongWord).toBeTrue();
      expect(restarted.options.vocabPracticeHistories).toEqual(latestHistories);
    }));

    it('restarts an instant dictation on Retry All after Retry Incorrect with full original words and cleared histories', fakeAsync(() => {
      const instant = createInstantDictation({
        retryWrongWord: true,
        vocabPracticeHistories: TestData.vocabPracticeHistories,
      });

      enterPage({
        dictation: instant,
        histories: [{ question: vocab_banana, correct: true }],
        mark: 1,
      });
      component.retryWithOptions(false);

      expect(speechServiceSpy.ensureVoiceLoaded).toHaveBeenCalledTimes(1);
      expect(dictationServiceSpy.getById).not.toHaveBeenCalled();
      expect(navigationServiceSpy.retryDictation).toHaveBeenCalledTimes(1);

      const restarted = <Dictation>navigationServiceSpy.retryDictation.calls.mostRecent().args[0];
      expect(restarted.id).toEqual(-1);
      expect(restarted.vocabs.map(v => v.word)).toEqual(['apple', 'banana', 'cat']);
      expect(restarted.options.retryWrongWord).toBeFalse();
      expect(restarted.options.vocabPracticeHistories).toEqual([]);
    }));

    describe('for saved FillIn dictations', () => {
      let dictation: Dictation;

      beforeEach(fakeAsync(() => {
        dictation = TestData.fillInDictation().withRetryWrongWordOptions();
        dictation.options.practiceType = VocabPracticeType.Spell;
        dictation.id = 999;
        dictationServiceSpy.getById.and.returnValue(of(dictation));
        defaultInput.dictation = dictation;
        defaultInput.mark = 1;
        const params = { 'practiceCompletePageInput': defaultInput };
        storageSpy.get.and.callFake((param) => params[param]);
        component.ionViewWillEnter();
        tick();
        fixture.detectChanges();
      }));

      it('fetches latest dictation and restarts all words without wrong-word histories', fakeAsync(() => {
        component.retryWithOptions(false);
        tick();

        expect(speechServiceSpy.ensureVoiceLoaded).toHaveBeenCalledTimes(1);
        expect(dictationServiceSpy.getById).toHaveBeenCalledOnceWith(999);
        expect(navigationServiceSpy.retryDictation).toHaveBeenCalledTimes(1);
        const dictationInParam = <Dictation>navigationServiceSpy.retryDictation.calls.mostRecent().args[0];
        expect(dictationInParam.options.practiceType).toEqual(VocabPracticeType.Spell);
        expect(dictationInParam.options.retryWrongWord).toBeFalse();
        expect(dictationInParam.options.vocabPracticeHistories?.length).toEqual(0);
      }));

      it('passes wrong-word histories when retrying incorrect words', fakeAsync(() => {
        component.retryWithOptions(true);
        tick();

        expect(speechServiceSpy.ensureVoiceLoaded).toHaveBeenCalledTimes(1);
        expect(dictationServiceSpy.getById).toHaveBeenCalledOnceWith(999);
        expect(navigationServiceSpy.retryDictation).toHaveBeenCalledTimes(1);
        const dictationInParam = <Dictation>navigationServiceSpy.retryDictation.calls.mostRecent().args[0];
        expect(dictationInParam.options.practiceType).toEqual(dictation.options.practiceType);
        expect(dictationInParam.options.retryWrongWord).toBeTrue();
        expect(dictationInParam.options.vocabPracticeHistories?.length).toEqual(2);
      }));
    });
  });

  describe('Retry Incorrect button', () => {
    it('shows Retry Incorrect when runs have misses and hides it on full marks or empty histories', () => {
      component.histories = TestData.vocabPracticeHistories;

      const instant = createInstantDictation();
      const savedFillIn = { ...TestData.fillInDictation(), id: 999 } as Dictation;
      const generated = TestData.generateDictation();
      const select = TestData.selectDictation();

      component.mark = 1;
      for (const dictation of [instant, savedFillIn, generated, select]) {
        component.dictation = dictation;
        expect(component.showRetryIncorrect()).toBeTrue();
      }

      component.mark = component.histories.length;
      for (const dictation of [instant, savedFillIn, generated, select]) {
        component.dictation = dictation;
        expect(component.showRetryIncorrect()).toBeFalse();
      }

      component.histories = [];
      component.mark = 0;
      component.dictation = instant;
      expect(component.showRetryIncorrect()).toBeFalse();

      component.histories = undefined;
      expect(component.showRetryIncorrect()).toBeFalse();
    });

    it('renders Retry All and Retry Incorrect in the DOM for instant dictation with misses', fakeAsync(() => {
      enterPage({
        dictation: createInstantDictation(),
        histories: TestData.vocabPracticeHistories,
        mark: 1,
      });

      expect(retryButtonLabels()).toEqual(['Retry All', 'Retry Incorrect']);
    }));

    it('renders only Retry All in the DOM for instant dictation on full marks', fakeAsync(() => {
      enterPage({
        dictation: createInstantDictation(),
        histories: TestData.vocabPracticeHistories,
        mark: TestData.vocabPracticeHistories.length,
      });

      expect(retryButtonLabels()).toEqual(['Retry All']);
    }));
  });

  describe('in-app review', () => {
    it('always considers review after entering whether history is saved or skipped', fakeAsync(() => {
      defaultInput.dictation = TestData.fillInDictation();
      defaultInput.dictation.options = { practiceType: VocabPracticeType.Spell };
      storageSpy.get.and.callFake((param) => ({ 'practiceCompletePageInput': defaultInput })[param]);
      authServiceSpy.isAuthenticated.and.returnValue(true);
      dictationProgressServiceSpy.saveVocabProgress.and.returnValue(NEVER);

      component.ionViewWillEnter();
      tick();
      expect(inAppReviewServiceSpy.considerReview).toHaveBeenCalledTimes(1);

      inAppReviewServiceSpy.considerReview.calls.reset();
      dictationProgressServiceSpy.saveVocabProgress.calls.reset();
      defaultInput.fromHistory = true;
      component.ionViewWillEnter();
      tick();
      expect(dictationProgressServiceSpy.saveVocabProgress).not.toHaveBeenCalled();
      expect(inAppReviewServiceSpy.considerReview).toHaveBeenCalledTimes(1);
    }));
  });

  describe('Edit button on Finished Practice', () => {
    function ownerFillInDictation(): Dictation {
      const dictation = TestData.fillInDictation();
      dictation.id = 999;
      dictation.creator = member1;
      return dictation;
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
      const generated = TestData.generateDictation();
      generated.id = 999;
      generated.creator = member1;
      component.dictation = generated;
      expect(component.showEditButton()).toBeFalse();

      const instantGenerated = TestData.generateDictation();
      instantGenerated.id = -1;
      component.dictation = instantGenerated;
      expect(component.showEditButton()).toBeFalse();

      const zeroId = ownerFillInDictation();
      zeroId.id = 0;
      component.dictation = zeroId;
      expect(component.showEditButton()).toBeFalse();

      const noCreator = ownerFillInDictation();
      noCreator.creator = undefined;
      component.dictation = noCreator;
      expect(component.showEditButton()).toBeFalse();

      authServiceSpy.userProfile = undefined;
      component.dictation = noCreator;
      expect(component.showEditButton()).toBeFalse();
    });

    it('shows Edit for an instant FillIn dictation logged out or logged in and opens Start mode', () => {
      const instant = TestData.instantDictation();
      instant.id = -1;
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

});
