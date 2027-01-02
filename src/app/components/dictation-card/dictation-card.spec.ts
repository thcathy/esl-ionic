import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, waitForAsync} from '@angular/core/testing';

import {SharedTestModule} from '../../../testing/shared-test.module';
import {DictationCardComponent} from './dictation-card';
import {
  memberVocabularyMember1Apple,
  memberVocabularyMember1Banana,
  memberVocabularyMember1Cat,
  TestData
} from '../../../testing/test-data';
import {ManageVocabHistoryServiceSpy} from '../../../testing/mocks-ionic';
import {ManageVocabHistoryService} from '../../services/member/manage-vocab-history.service';
import {NavigationService} from '../../services/navigation.service';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {VocabPracticeTypeSelectorComponent} from '../vocab-practice-type-selector/vocab-practice-type-selector.component';
import {dictation1} from '../../../testing/test-data';
import {UIOptionsService} from '../../services/ui-options.service';
import {ModalController} from '@ionic/angular';
import {ShareDictationModalComponent} from '../share-dictation-modal/share-dictation-modal.component';

describe('DictationCardComponent', () => {
  let component: DictationCardComponent;
  let fixture: ComponentFixture<DictationCardComponent>;
  let manageVocabHistoryServiceSpy, navigationServiceSpy, uiOptionsService;

  beforeEach(waitForAsync(() => {
    manageVocabHistoryServiceSpy = ManageVocabHistoryServiceSpy();

    TestBed.configureTestingModule({
      declarations: [ DictationCardComponent ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      providers: [
        { provide: ManageVocabHistoryService, useValue: manageVocabHistoryServiceSpy },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(DictationCardComponent);
    component = fixture.componentInstance;
    navigationServiceSpy = TestBed.inject(NavigationService) as any;
    uiOptionsService = TestBed.inject(UIOptionsService) as any;
  });

  describe('sharing', () => {
    it('does not share a list that is not a public Fill-in dictation', async () => {
      const modalController = TestBed.inject(ModalController);
      spyOn(modalController, 'create');

      component.dictation = TestData.instantDictation();
      await component.shareDictation();

      component.dictation = TestData.selectDictation();
      await component.shareDictation();

      expect(modalController.create).not.toHaveBeenCalled();
    });

    it('presents the share modal', async () => {
      const modalController = TestBed.inject(ModalController);
      const present = jasmine.createSpy('present').and.resolveTo();
      spyOn(modalController, 'create').and.resolveTo({present} as never);
      component.dictation = TestData.fillInDictation();

      await component.shareDictation();

      expect(modalController.create).toHaveBeenCalledWith({
        component: ShareDictationModalComponent,
        cssClass: 'share-dictation-modal',
        componentProps: {dictation: component.dictation},
      });
      expect(present).toHaveBeenCalled();
    });
  });

  describe('learnt words', () => {
    beforeEach(() => {
      component.dictation = TestData.selectDictation();
    });

    it('shows a Learnt badge only on learnt words', fakeAsync(() => {
      manageVocabHistoryServiceSpy.isLearnt.and.callFake((vocab) => vocab?.id?.word === 'banana');
      const apple = memberVocabularyMember1Apple();
      const banana = memberVocabularyMember1Banana();
      const cat = memberVocabularyMember1Cat();
      manageVocabHistoryServiceSpy.findMemberVocabulary.and.callFake((word: string) => {
        if (word === 'banana') {
          return banana;
        }
        if (word === 'cat') {
          return cat;
        }
        return apple;
      });
      fixture.detectChanges();
      const badges = fixture.nativeElement.querySelectorAll('.select-vocab-list ion-badge');
      expect(badges.length).toBe(1);
      expect(badges[0].textContent).toContain('Learnt');
    }));
  });

  describe('remembered practice', () => {
    it('uses the dictation type over the remembered type, and loads the voice', async () => {
      component.dictation = TestData.fillInDictation();
      component.dictation.options = {practiceType: VocabPracticeType.Puzzle} as any;
      spyOn(uiOptionsService, 'loadOption').and.callFake((key: string) => {
        if (key === UIOptionsService.keys.ttsVoiceMode) {
          return Promise.resolve(UIOptionsService.voiceMode.local);
        }
        if (key === UIOptionsService.keys.vocabPracticeType) {
          return Promise.resolve(VocabPracticeType.Spell);
        }
        return Promise.resolve(null);
      });

      await component.ngOnInit();

      expect(component.selectedVoiceMode).toBe(UIOptionsService.voiceMode.local);
      expect(component.practiceType).toBe(VocabPracticeType.Puzzle);
    });

    it('opens a sentence dictation as Type the answer when Puzzle is remembered', async () => {
      component.dictation = {...dictation1};
      spyOn(uiOptionsService, 'loadOption').and.callFake((key: string) => {
        if (key === UIOptionsService.keys.vocabPracticeType) {
          return Promise.resolve(VocabPracticeType.Puzzle);
        }
        return Promise.resolve(null);
      });

      await component.ngOnInit();

      expect(component.practiceType).toBe(VocabPracticeType.Spell);
    });

    it('uses a remembered Write on paper type when the dictation has none', async () => {
      component.dictation = TestData.fillInDictation();
      component.dictation.options = {} as any;
      spyOn(uiOptionsService, 'loadOption').and.callFake((key: string) => {
        if (key === UIOptionsService.keys.vocabPracticeType) {
          return Promise.resolve(VocabPracticeType.Paper);
        }
        return Promise.resolve(null);
      });

      await component.ngOnInit();

      expect(component.practiceType).toBe(VocabPracticeType.Paper);
    });
  });

  describe('starting', () => {
    it('starts with the chosen type and voice', fakeAsync(() => {
      spyOn(uiOptionsService, 'saveOption').and.returnValue(Promise.resolve());
      component.selectedVoiceMode = UIOptionsService.voiceMode.local;
      component.dictation = TestData.fillInDictation();

      component.startVocabDictation(VocabPracticeType.Puzzle);

      expect(component.dictation.options.practiceType).toBe(VocabPracticeType.Puzzle);
      expect(component.dictation.options.voiceMode).toBe(UIOptionsService.voiceMode.local);
      expect(uiOptionsService.saveOption).toHaveBeenCalledWith(UIOptionsService.keys.ttsVoiceMode, UIOptionsService.voiceMode.local);
      expect(uiOptionsService.saveOption).toHaveBeenCalledWith(UIOptionsService.keys.vocabPracticeType, VocabPracticeType.Puzzle);
      expect(navigationServiceSpy.startDictation).toHaveBeenCalledWith(component.dictation);
    }));

    it('starts a sentence dictation with the same practice method, and copies playback', async () => {
      spyOn(uiOptionsService, 'loadOption').and.callFake((key: string) => {
        if (key === UIOptionsService.keys.vocabPracticeType) {
          return Promise.resolve(VocabPracticeType.Puzzle);
        }
        return Promise.resolve(null);
      });
      spyOn(uiOptionsService, 'saveOption').and.returnValue(Promise.resolve());
      component.dictation = {...dictation1, options: {}};
      await component.ngOnInit();

      component.startArticleDictation();

      expect(component.dictation.options.practiceType).toBe(VocabPracticeType.Spell);
      expect(uiOptionsService.saveOption).not.toHaveBeenCalledWith(
        UIOptionsService.keys.vocabPracticeType,
        VocabPracticeType.Spell
      );

      const selector = new VocabPracticeTypeSelectorComponent({
        loadOption: () => Promise.resolve(null),
        saveOption: () => Promise.resolve(null),
      } as any);
      selector.repeatCount = 2;
      selector.autoPlayNext = true;
      selector.speed = 0.4;
      selector.pauseSeconds = 6;
      component.practiceTypeSelector = selector;
      component.onPracticeTypeChange(VocabPracticeType.Paper);
      component.articleDictationOptions = { speakPunctuation: { checked: true } } as any;

      component.startArticleDictation();

      expect(component.dictation.options.practiceType).toBe(VocabPracticeType.Paper);
      expect(uiOptionsService.saveOption).toHaveBeenCalledWith(
        UIOptionsService.keys.vocabPracticeType,
        VocabPracticeType.Paper
      );
      expect(component.dictation.options.repeatCount).toBe(2);
      expect(component.dictation.options.autoPlayNext).toBeTrue();
      expect(component.dictation.options.speakRate).toBe(0.4);
      expect(component.dictation.options.pauseSeconds).toBe(6);
      expect(component.dictation.options.speakPunctuation).toBeTrue();
      expect(component.dictation.options.caseSensitiveSentence).toBeUndefined();
    });

    it('keeps Write on paper instead of forcing Spell', fakeAsync(() => {
      spyOn(uiOptionsService, 'saveOption').and.returnValue(Promise.resolve());
      component.dictation = TestData.fillInDictation();

      component.startVocabDictation(VocabPracticeType.Paper);

      expect(component.dictation.options.practiceType).toBe(VocabPracticeType.Paper);
      expect(uiOptionsService.saveOption).toHaveBeenCalledWith(UIOptionsService.keys.vocabPracticeType, VocabPracticeType.Paper);
    }));

    it('clears practiceQuestionKeys and retryWrongWord when starting a full run', () => {
      spyOn(uiOptionsService, 'saveOption').and.returnValue(Promise.resolve());
      component.dictation = {
        ...TestData.fillInDictation(),
        options: {
          practiceType: VocabPracticeType.Spell,
          practiceQuestionKeys: ['apple'],
          retryWrongWord: true,
          vocabPracticeHistories: [{ correct: false, question: { word: 'apple' } }],
        },
      };

      component.startVocabDictation(VocabPracticeType.Spell);
      expect(component.dictation.options.practiceQuestionKeys).toBeUndefined();
      expect(component.dictation.options.retryWrongWord).toBeFalse();
      expect(component.dictation.options.vocabPracticeHistories).toEqual([]);

      component.dictation = {
        ...dictation1,
        options: {
          practiceType: VocabPracticeType.Spell,
          practiceQuestionKeys: ['I go to school.'],
          retryWrongWord: true,
          vocabPracticeHistories: [{ correct: false, question: { word: 'x' } }],
        },
      };
      component.startArticleDictation();
      expect(component.dictation.options.practiceQuestionKeys).toBeUndefined();
      expect(component.dictation.options.retryWrongWord).toBeFalse();
      expect(component.dictation.options.vocabPracticeHistories).toEqual([]);
    });
  });

  describe('copy dictation', () => {
    beforeEach(() => {
      component.dictation = TestData.fillInDictation();
    });

    it('show toast and do not navigate when user is not authenticated', fakeAsync(() => {
      (component.authService.isAuthenticated as jasmine.Spy).and.returnValue(false);
      spyOn(component, 'presentToast');

      component.copyDictation();

      expect(component.presentToast).toHaveBeenCalledWith('Please log in first to copy this dictation.');
      expect(navigationServiceSpy.copyDictation).not.toHaveBeenCalled();
    }));

    it('navigate with copy when user is authenticated', fakeAsync(() => {
      (component.authService.isAuthenticated as jasmine.Spy).and.returnValue(true);

      component.copyDictation();

      expect(navigationServiceSpy.copyDictation).toHaveBeenCalledWith(component.dictation);
    }));
  });

});
