import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick, waitForAsync} from '@angular/core/testing';

import {NEVER, of} from 'rxjs';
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
import {TestData} from '../../../testing/test-data';
import {member1} from '../../../testing/test-data';
import {Dictation} from '../../entity/dictation';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {EditDictationPageMode} from '../edit-dictation/edit-dictation-page-enum';
import {FFSAuthService} from '../../services/auth.service';
import {DictationService} from '../../services/dictation/dictation.service';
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
  let dictationServiceSpy, vocabPracticeServiceSpy, storageSpy,
    authServiceSpy, navigationServiceSpy, manageVocabHistoryServiceSpy, ionicComponentServiceSpy,
    inAppReviewServiceSpy, speechServiceSpy;
  let defaultInput;

  beforeEach(waitForAsync(() => {
    vocabPracticeServiceSpy = VocabPracticeServiceSpy();
    dictationServiceSpy = DictationServiceSpy();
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
      historyStored: false,
    };
  });

  describe('history', () => {
    it('does not save when history was already stored', fakeAsync(() => {
      defaultInput.dictation = TestData.fillInDictation();
      defaultInput.dictation.options = { practiceType: VocabPracticeType.Spell };
      defaultInput.historyStored = true;
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      authServiceSpy.isAuthenticated.and.returnValue(true);

      component.ionViewWillEnter();
      tick();

      expect(dictationServiceSpy.createVocabDictationHistory.calls.count()).toEqual(0);
    }));

    it('does not save when logged out', fakeAsync(() => {
      defaultInput.dictation = TestData.generateDictation();
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      authServiceSpy.isAuthenticated.and.returnValue(false);

      component.ionViewWillEnter();
      tick();

      expect(vocabPracticeServiceSpy.saveHistory.calls.count()).toEqual(0);
      expect(manageVocabHistoryServiceSpy.classifyVocabulary.calls.count()).toEqual(0);
      expect(dictationServiceSpy.createVocabDictationHistory.calls.count()).toEqual(0);
    }));

    it('does not save Puzzle', fakeAsync(() => {
      defaultInput.dictation.options.practiceType = VocabPracticeType.Puzzle;
      authServiceSpy.isAuthenticated.and.returnValue(true);
      const params = { 'practiceCompletePageInput': defaultInput };
      storageSpy.get.and.callFake((param) => params[param]);
      component.ionViewWillEnter();
      tick();

      expect(vocabPracticeServiceSpy.saveHistory).toHaveBeenCalledTimes(0);
      expect(dictationServiceSpy.createVocabDictationHistory).toHaveBeenCalledTimes(0);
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
        dictationServiceSpy.createVocabDictationHistory.and.returnValue(of(defaultInput.dictation));

        component.ionViewWillEnter();
        tick();

        expect(dictationServiceSpy.createVocabDictationHistory).toHaveBeenCalledWith(
          defaultInput.dictation,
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
    it('shows Retry Incorrect when saved or generated runs have misses and hides it on full marks or instant FillIn', () => {
      component.histories = TestData.vocabPracticeHistories;

      component.dictation = { ...TestData.fillInDictation(), id: 999 };
      component.mark = 1;
      expect(component.showRetryIncorrect()).toBeTrue();

      component.dictation = TestData.generateDictation();
      expect(component.showRetryIncorrect()).toBeTrue();

      component.mark = component.histories.length;
      expect(component.showRetryIncorrect()).toBeFalse();

      component.mark = 1;
      const instant = TestData.instantDictation();
      instant.id = -1;
      component.dictation = instant;
      expect(component.showRetryIncorrect()).toBeFalse();
    });
  });

  describe('in-app review', () => {
    it('always considers review after entering whether history is saved or skipped', fakeAsync(() => {
      defaultInput.dictation = TestData.fillInDictation();
      defaultInput.dictation.options = { practiceType: VocabPracticeType.Spell };
      storageSpy.get.and.callFake((param) => ({ 'practiceCompletePageInput': defaultInput })[param]);
      authServiceSpy.isAuthenticated.and.returnValue(true);
      dictationServiceSpy.createVocabDictationHistory.and.returnValue(NEVER);

      component.ionViewWillEnter();
      tick();
      expect(inAppReviewServiceSpy.considerReview).toHaveBeenCalledTimes(1);

      inAppReviewServiceSpy.considerReview.calls.reset();
      dictationServiceSpy.createVocabDictationHistory.calls.reset();
      defaultInput.dictation.options.practiceType = VocabPracticeType.Puzzle;
      component.ionViewWillEnter();
      tick();
      expect(dictationServiceSpy.createVocabDictationHistory).not.toHaveBeenCalled();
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
