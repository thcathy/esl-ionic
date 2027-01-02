import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick, waitForAsync} from '@angular/core/testing';
import {of} from 'rxjs';
import {delay} from 'rxjs/operators';

import {VocabPracticeTypeSelectorComponent} from '../../components/vocab-practice-type-selector/vocab-practice-type-selector.component';
import {DictationPracticePage} from './dictation-practice.page';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {NavigationServiceSpy, StorageSpy, VocabPracticeServiceSpy} from '../../../testing/mocks-ionic';
import {dictation2_vocabDictation} from '../../../testing/test-data';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {NavigationService} from '../../services/navigation.service';
import {VocabPracticeService} from '../../services/practice/vocab-practice.service';
import {SpeechService} from '../../services/speech.service';
import {StorageService} from '../../services/storage.service';
import {TranslateService} from '@ngx-translate/core';

describe('DictationPracticePage', () => {
  let component: DictationPracticePage;
  let fixture: ComponentFixture<DictationPracticePage>;
  let storageSpy, navigationServiceSpy, speechServiceSpy, translateService;

  beforeEach(waitForAsync(() => {
    storageSpy = StorageSpy();
    navigationServiceSpy = NavigationServiceSpy();
    speechServiceSpy = jasmine.createSpyObj('SpeechService', ['speakByVoiceMode', 'prefetchByVoiceMode', 'getVoiceMode', 'ensureVoiceModeLoaded', 'stop']);
    speechServiceSpy.speakByVoiceMode.and.resolveTo('local');
    speechServiceSpy.prefetchByVoiceMode.and.resolveTo(true);
    speechServiceSpy.getVoiceMode.and.resolveTo('local');
    speechServiceSpy.ensureVoiceModeLoaded.and.resolveTo();

    TestBed.configureTestingModule({
      declarations: [ DictationPracticePage ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: StorageService, useValue: storageSpy },
        { provide: NavigationService, useValue: navigationServiceSpy },
        { provide: VocabPracticeService, useValue: VocabPracticeServiceSpy() },
        { provide: SpeechService, useValue: speechServiceSpy },
      ],
    });
    TestBed.overrideTemplate(DictationPracticePage, '');
    TestBed
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(DictationPracticePage);
    component = fixture.componentInstance;
    component.preload = jasmine.createSpyObj('DictationPreloadComponent', [
      'start', 'completeCategory',
      'recordQuestion', 'recordVoice', 'recordImage',
    ]) as any;
    translateService = TestBed.inject(TranslateService);
    translateService.currentLang = 'en';
  });

  describe('initDictation', () => {
    it('will call speak once', fakeAsync(() => {
      const dictation = dictation2_vocabDictation;
      dictation.options = { 'practiceType': VocabPracticeType.Spell };
      const params = { 'dictation': dictation };
      storageSpy.get.and.callFake((param) => Promise.resolve(params[param]));
      let total = 0;
      component.speak$.subscribe(v => total += 1);

      component.initDictation();
      tick();
      component.onPreloadCompleted({ useLocalVoice: false });
      expect(component.vocabPractices.length).toBe(dictation.vocabs.length);
      expect(total).toBe(1);
    }));

    it('default practice type be Spell', fakeAsync(() => {
      const params = { 'dictation': dictation2_vocabDictation };
      storageSpy.get.and.callFake((param) => params[param]);
      component.initDictation();
      tick();
      expect(component.practiceType).toBe(VocabPracticeType.Spell);
    }));
  });

  describe('footer', () => {
    it('stays visible when the virtual keyboard is closed', () => {
      component.dictation = { options: { practiceType: VocabPracticeType.Spell } } as any;
      component.isKeyboardActive = false;
      expect(component.hideAppFooter).toBeFalse();
    });

    it('hides while the spell keyboard is open', () => {
      component.dictation = { options: { practiceType: VocabPracticeType.Spell } } as any;
      component.isKeyboardActive = true;
      expect(component.hideAppFooter).toBeTrue();
    });

    it('stays visible when the practice has no spell keyboard', () => {
      component.isKeyboardActive = true;

      component.dictation = { options: { practiceType: VocabPracticeType.Puzzle } } as any;
      expect(component.hideAppFooter).toBeFalse();

      component.dictation = { options: { practiceType: VocabPracticeType.Paper } } as any;
      expect(component.hideAppFooter).toBeFalse();
    });
  });

  describe('answer keyboard', () => {
    it('hides the answer keyboard for Write on paper and shows it for spelling', () => {
      component.dictation = { options: { practiceType: VocabPracticeType.Paper } } as any;
      expect(component.showAnswerKeyboard).toBeFalse();

      component.dictation = { options: { practiceType: VocabPracticeType.Spell } } as any;
      expect(component.showAnswerKeyboard).toBeTrue();
    });
  });

  describe('Write on paper', () => {
    function questions() {
      return [{ word: 'apple' }, { word: 'playground' }, { word: 'elephant' }] as any[];
    }

    beforeEach(() => {
      component.dictation = { options: { practiceType: VocabPracticeType.Paper } } as any;
      component.vocabPractices = questions();
      component.questionIndex = 0;
    });

    describe('listening', () => {
      it('speaks each word the chosen number of times, with the pause between plays', fakeAsync(() => {
        component.dictation.options.repeatCount = 3;
        component.dictation.options.speakRate = 0.4;
        component.dictation.options.pauseSeconds = 5;

        component.onNextQuestion();
        tick();
        expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledTimes(1);

        tick(5000);
        tick();
        expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledTimes(2);

        tick(5000);
        tick();
        expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledTimes(3);
        expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledWith('apple', jasmine.objectContaining({
          rate: 0.4,
        }));
        tick(10000);
        expect(component.questionIndex).toBe(0);
        expect(component.paperMarking).toBeFalse();
      }));

      it('advances after the pause when auto play is on', fakeAsync(() => {
        component.dictation.options.autoPlayNext = true;
        component.dictation.options.pauseSeconds = 5;
        component.dictation.options.repeatCount = 1;

        component.onNextQuestion();
        tick();
        expect(component.questionIndex).toBe(0);

        tick(4999);
        expect(component.questionIndex).toBe(0);
        tick(1);
        tick();
        expect(component.questionIndex).toBe(1);

        tick(5000);
        tick();
        expect(component.questionIndex).toBe(2);

        tick(5000);
        tick();
        expect(component.paperMarking).toBeTrue();
        expect(component.questionIndex).toBe(2);
        expect(navigationServiceSpy.practiceComplete).not.toHaveBeenCalled();
      }));

      it('stores a playback change for the next word', () => {
        const selector = new VocabPracticeTypeSelectorComponent({
          loadOption: () => Promise.resolve(null),
          saveOption: () => Promise.resolve(null),
        } as any);
        selector.playbackSource = component.dictation.options;
        selector.setRepeat(3);
        selector.setAutoPlay(true);
        component.paperPlayback = selector;

        component.onPracticePlaybackChange();

        expect(component.dictation.options.repeatCount).toBe(3);
        expect(component.dictation.options.autoPlayNext).toBeTrue();
      });

      it('stops a pending auto advance when auto play is turned off', fakeAsync(() => {
        component.dictation.options.autoPlayNext = true;
        component.dictation.options.pauseSeconds = 5;
        component.dictation.options.repeatCount = 1;
        component.onNextQuestion();
        tick();

        component.dictation.options.autoPlayNext = false;
        tick(5000);
        tick();

        expect(component.questionIndex).toBe(0);
        expect(component.paperMarking).toBeFalse();
      }));

      it('Listen repeats the current word with the pause and does not advance', fakeAsync(() => {
        component.dictation.options.autoPlayNext = true;
        component.dictation.options.repeatCount = 2;
        component.dictation.options.pauseSeconds = 5;

        component.speak();
        tick();
        expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledTimes(1);

        tick(5000);
        tick();
        expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledTimes(2);
        tick(5000);
        expect(component.questionIndex).toBe(0);
        expect(component.paperMarking).toBeFalse();
      }));

      it('keeps Listen in the playing state during the pause before it speaks again', fakeAsync(() => {
        component.dictation.options.repeatCount = 2;
        component.dictation.options.pauseSeconds = 5;

        component.speak();
        tick();
        expect(component.speaking).toBeTrue();

        tick(5000);
        tick();
        expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledTimes(2);
        expect(component.speaking).toBeFalse();
      }));

      it('manual Next cancels a pending auto advance', fakeAsync(() => {
        component.dictation.options.autoPlayNext = true;
        component.dictation.options.pauseSeconds = 5;
        component.onNextQuestion();
        tick();

        component.dictation.options.autoPlayNext = false;
        component.onPaperNext();

        expect(component.questionIndex).toBe(1);
        tick(5000);
        expect(component.questionIndex).toBe(1);
        expect(component.paperMarking).toBeFalse();
      }));
    });

    describe('marking', () => {
      it('advances with Next and does not save a skip as wrong', () => {
        component.onPaperNext();

        expect(component.questionIndex).toBe(1);
        expect(component.histories).toEqual([]);
        expect(component.paperMarking).toBeFalse();
        expect(navigationServiceSpy.practiceComplete).not.toHaveBeenCalled();
      });

      it('opens marking after the last word without saving', () => {
        component.questionIndex = 2;

        component.onPaperNext();

        expect(component.paperMarking).toBeTrue();
        expect(component.paperMarks).toEqual([null, null, null]);
        expect(component.histories).toEqual([]);
        expect(component.everyItemMarked).toBeFalse();
        expect(navigationServiceSpy.practiceComplete).not.toHaveBeenCalled();
      });

      it('mark all replaces every row', () => {
        component.paperMarks = [true, null, false];

        component.markAllPaper(false);

        expect(component.paperMarks).toEqual([false, false, false]);

        component.markAllPaper(true);

        expect(component.paperMarks).toEqual([true, true, true]);
        expect(component.everyItemMarked).toBeTrue();
      });

      it('keeps Finish disabled until every item is ticked', () => {
        component.paperMarking = true;
        component.paperMarks = [null, null, null];

        component.finishPaper();
        expect(navigationServiceSpy.practiceComplete).not.toHaveBeenCalled();

        component.setPaperMark(0, true);
        expect(component.everyItemMarked).toBeFalse();
        component.setPaperMark(1, false);
        expect(component.everyItemMarked).toBeFalse();
        component.setPaperMark(2, true);
        expect(component.everyItemMarked).toBeTrue();
      });

      it('finishes with tick results and empty answers in list order', () => {
        component.paperMarking = true;
        component.paperMarks = [true, false, true];

        component.finishPaper();

        expect(navigationServiceSpy.practiceComplete).toHaveBeenCalledOnceWith({
          dictation: component.dictation,
          mark: 2,
          histories: [
            jasmine.objectContaining({ answer: '', correct: true, question: component.vocabPractices[0] }),
            jasmine.objectContaining({ answer: '', correct: false, question: component.vocabPractices[1] }),
            jasmine.objectContaining({ answer: '', correct: true, question: component.vocabPractices[2] }),
          ],
        });
      });
    });

    describe('question order', () => {
      it('keeps questions in list order when responses arrive out of order', fakeAsync(() => {
        const vocabPractice = TestBed.inject(VocabPracticeService) as jasmine.SpyObj<VocabPracticeService>;
        vocabPractice.getQuestion.and.callFake((word: string) => of({word} as any).pipe(delay(word === 'apple' ? 40 : 0)));
        const dictation = {
          id: 2,
          vocabs: [{word: 'apple'}, {word: 'banana'}, {word: 'cat'}],
          showImage: false,
          options: {practiceType: VocabPracticeType.Paper},
        };
        storageSpy.get.and.callFake((param) => Promise.resolve(param === 'dictation' ? dictation : null));

        component.initDictation();
        tick(50);

        expect(component.vocabPractices.map(question => question.word)).toEqual(['apple', 'banana', 'cat']);
      }));
    });
  });

  describe('Puzzle', () => {
    let vocabPractice: jasmine.SpyObj<VocabPracticeService>;

    function buildControls(word: string, filled: number) {
      const chars = word.split('');
      const answers = chars.map((c, idx) => (idx < filled ? c : '?'));
      return {
        word,
        answers,
        buttons: chars,
        buttonCorrects: chars.map((_, idx) => idx === filled),
        counter: filled,
        answerState: '',
        isComplete() { return this.counter >= this.word.length; },
      };
    }

    beforeEach(() => {
      vocabPractice = TestBed.inject(VocabPracticeService) as jasmine.SpyObj<VocabPracticeService>;
      vocabPractice.createPuzzleControls = jasmine.createSpy('createPuzzleControls')
        .and.callFake((word: string) => buildControls(word, 0) as any);
      vocabPractice.receiveAnswer = jasmine.createSpy('receiveAnswer')
        .and.callFake((controls: any, answer: string) => {
          if (controls.isComplete()) { return; }
          controls.answers[controls.counter] = answer;
          controls.counter++;
        });

      component.dictation = { options: { practiceType: VocabPracticeType.Puzzle } } as any;
      component.vocabPractices = [{ word: 'cat' }, { word: 'dog' }] as any[];
      component.questionIndex = 0;
      component.mark = 0;
      component.histories = [];
      component.puzzleWrongCount = 0;
      component.puzzleCrackingSlot = null;
      component.puzzleControls = buildControls('cat', 0) as any;
    });

    it('marks the word correct and increments mark when completed with fewer than 5 wrong taps', fakeAsync(() => {
      for (let i = 0; i < 4; i++) {
        component.onCharacterButtonPress({ character: 'x', correct: false });
      }
      expect(component.puzzleWrongCount).toBe(4);
      expect(component.puzzleChancesRemaining).toBe(1);
      expect(component.questionIndex).toBe(0);

      component.onCharacterButtonPress({ character: 'c', correct: true });
      component.onCharacterButtonPress({ character: 'a', correct: true });
      component.onCharacterButtonPress({ character: 't', correct: true });
      tick(3000);

      expect(component.mark).toBe(1);
      expect(component.histories[0].correct).toBeTrue();
      expect(component.questionIndex).toBe(1);
      expect(component.puzzleWrongCount).toBe(0);
      expect(component.puzzleChancesRemaining).toBe(5);
      expect(component.puzzleCrackingSlot).toBeNull();
    }));

    it('cracks the just-lost heart slot on wrong taps and clears after the animation duration', fakeAsync(() => {
      component.onCharacterButtonPress({ character: 'x', correct: false });
      expect(component.puzzleCrackingSlot).toBe(4);

      tick(200);
      component.onCharacterButtonPress({ character: 'y', correct: false });
      expect(component.puzzleCrackingSlot).toBe(3);

      tick(419);
      expect(component.puzzleCrackingSlot).toBe(3);

      tick(1);
      expect(component.puzzleCrackingSlot).toBeNull();
    }));

    it('clears the cracking heart slot immediately when leaving the page', fakeAsync(() => {
      component.onCharacterButtonPress({ character: 'x', correct: false });
      expect(component.puzzleCrackingSlot).toBe(4);

      component.ionViewWillLeave();
      expect(component.puzzleCrackingSlot).toBeNull();

      tick(500);
      expect(component.puzzleCrackingSlot).toBeNull();
    }));

    it('marks the word wrong with partial answer, advances immediately on the 5th wrong tap, and resets chances', () => {
      component.onCharacterButtonPress({ character: 'c', correct: true });
      for (let i = 0; i < 4; i++) {
        component.onCharacterButtonPress({ character: 'x', correct: false });
      }
      expect(component.questionIndex).toBe(0);
      expect(component.puzzleChancesRemaining).toBe(1);

      component.onCharacterButtonPress({ character: 'z', correct: false });

      expect(component.mark).toBe(0);
      expect(component.histories.length).toBe(1);
      expect(component.histories[0].correct).toBeFalse();
      expect(component.histories[0].answer).toBe('c');
      expect(component.questionIndex).toBe(1);
      expect(component.puzzleWrongCount).toBe(0);
      expect(component.puzzleChancesRemaining).toBe(5);
      expect(component.puzzleCrackingSlot).toBeNull();
    });

    it('ignores wrong taps during the post-complete delay when puzzle is already complete', fakeAsync(() => {
      component.onCharacterButtonPress({ character: 'c', correct: true });
      component.onCharacterButtonPress({ character: 'a', correct: true });
      component.onCharacterButtonPress({ character: 't', correct: true });
      expect(component.puzzleControls.isComplete()).toBeTrue();

      for (let i = 0; i < 6; i++) {
        component.onCharacterButtonPress({ character: 'x', correct: false });
      }
      expect(component.puzzleWrongCount).toBe(0);
      expect(component.questionIndex).toBe(0);

      tick(3000);
      expect(component.mark).toBe(1);
      expect(component.histories[0].correct).toBeTrue();
      expect(component.questionIndex).toBe(1);
    }));

    it('cancels the pending post-complete timer when leaving the page', fakeAsync(() => {
      component.onCharacterButtonPress({ character: 'c', correct: true });
      component.onCharacterButtonPress({ character: 'a', correct: true });
      component.onCharacterButtonPress({ character: 't', correct: true });
      expect(component.puzzleControls.isComplete()).toBeTrue();

      component.ionViewWillLeave();
      tick(3000);

      expect(component.questionIndex).toBe(0);
      expect(component.histories.length).toBe(0);
      expect(navigationServiceSpy.practiceComplete).not.toHaveBeenCalled();
    }));
  });

  describe('speak', () => {
    it('routes to speech service with pronounce url when available', () => {
      component.dictation = { options: { speakPunctuation: true } } as any;
      component.vocabPractices = [{ word: 'hello', activePronounceLink: 'https://x/a.mp3' } as any];
      component.questionIndex = 0;

      component.speak();

      expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledWith('hello', {
        speakPunctuation: true,
        pronounceUrl: 'https://x/a.mp3',
      });
    });

    it('routes to speech service when pronounce link is unavailable', () => {
      component.dictation = { options: { speakPunctuation: true } } as any;
      component.vocabPractices = [{ word: 'hello' } as any];
      component.questionIndex = 0;

      component.speak();

      expect(speechServiceSpy.speakByVoiceMode).toHaveBeenCalledWith('hello', {
        speakPunctuation: true,
        pronounceUrl: undefined,
      });
    });
  });
});
