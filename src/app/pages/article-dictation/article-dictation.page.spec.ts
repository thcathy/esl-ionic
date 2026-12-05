import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick, waitForAsync} from '@angular/core/testing';

import {ArticleDictationPage} from './article-dictation.page';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {NavigationService} from '../../services/navigation.service';
import {VocabPracticeTypeSelectorComponent} from '../../components/vocab-practice-type-selector/vocab-practice-type-selector.component';

describe('ArticleDictationPage', () => {
  let component: ArticleDictationPage;
  let fixture: ComponentFixture<ArticleDictationPage>;
  let articleDictationComplete: jasmine.Spy;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ ArticleDictationPage ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ArticleDictationPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('Type the answer', () => {
    it('lets the learner type while Listen is still speaking', () => {
      let settleSpeech: (value: 'local') => void;
      spyOn(component.speechService, 'speakByVoiceMode').and.returnValue(new Promise(resolve => {
        settleSpeech = resolve;
      }));
      component.dictation = { options: { practiceType: VocabPracticeType.Spell } } as any;
      component.sentences = ['I go to school.'];
      component.currentIndex = 0;
      component.voiceMode = 'local';

      component.speak();
      component.answer = 'I go';

      expect(component.speechService.speakByVoiceMode).toHaveBeenCalled();
      expect(component.answer).toBe('I go');
      settleSpeech('local');
    });
  });

  describe('Write on paper', () => {
    beforeEach(() => {
      spyOn(component.speechService, 'stop');
      spyOn(component.speechService, 'speakByVoiceMode').and.resolveTo('local');
      const navigation = TestBed.inject(NavigationService);
      articleDictationComplete = jasmine.isSpy(navigation.articleDictationComplete)
        ? navigation.articleDictationComplete as jasmine.Spy
        : spyOn(navigation, 'articleDictationComplete');
      articleDictationComplete.calls.reset();
      component.dictation = {
        options: { practiceType: VocabPracticeType.Paper, speakPunctuation: true },
      } as any;
      component.sentences = ['I go to school.', 'She runs.', 'We read.'];
      component.currentIndex = 0;
      component.voiceMode = 'local';
    });

    it('speaks the sentence the chosen number of times, then waits, and does not show it yet', fakeAsync(() => {
      component.dictation.options.repeatCount = 2;
      component.dictation.options.pauseSeconds = 5;
      component.dictation.options.speakRate = 0.4;

      component.speak();
      tick();
      expect(component.speechService.speakByVoiceMode).toHaveBeenCalledTimes(1);
      expect(component.speechService.speakByVoiceMode).toHaveBeenCalledWith('I go to school.', jasmine.objectContaining({
        rate: 0.4,
      }));

      tick(5000);
      tick();
      expect(component.speechService.speakByVoiceMode).toHaveBeenCalledTimes(2);
      expect(component.currentIndex).toBe(0);
      expect(component.paperMarking).toBeFalse();
    }));

    it('plays the next sentence after the pause when auto play is on, then opens marking', fakeAsync(() => {
      component.dictation.options.autoPlayNext = true;
      component.dictation.options.pauseSeconds = 5;
      component.dictation.options.repeatCount = 1;

      component.onPreloadCompleted({ useLocalVoice: false });
      tick();
      tick(5000);
      tick();
      expect(component.currentIndex).toBe(1);

      tick(5000);
      tick();
      expect(component.currentIndex).toBe(2);

      tick(5000);
      tick();
      expect(component.paperMarking).toBeTrue();
      expect(component.paperMarks).toEqual([null, null, null]);
    }));

    it('abandons a pending auto play when the learner leaves', fakeAsync(() => {
      component.dictation.options.autoPlayNext = true;
      component.dictation.options.pauseSeconds = 5;
      component.dictation.options.repeatCount = 1;

      component.onPreloadCompleted({ useLocalVoice: false });
      tick();
      component.ionViewWillLeave();
      tick(5000);

      expect(component.currentIndex).toBe(0);
      expect(component.paperMarking).toBeFalse();
    }));

    it('keeps a playback change for the next sentence', () => {
      const selector = new VocabPracticeTypeSelectorComponent({
        loadOption: () => Promise.resolve(null),
        saveOption: () => Promise.resolve(null),
      } as any);
      selector.playbackSource = component.dictation.options;
      selector.selectedType = VocabPracticeType.Paper;
      selector.setAutoPlay(true);
      component.paperPlayback = selector;

      component.onPracticePlaybackChange();

      expect(component.dictation.options.autoPlayNext).toBeTrue();
    });

    it('plays a marked sentence once without waiting', () => {
      component.paperMarking = true;
      component.speakMarked('She runs.');

      expect(component.speechService.speakByVoiceMode).toHaveBeenCalledOnceWith('She runs.', jasmine.objectContaining({
        speakPunctuation: true,
      }));
      expect(component.paperSpeaking).toBeFalse();
    });

    it('keeps Finish locked until every sentence is ticked, and mark-all sets every row', () => {
      component.paperMarking = true;
      component.paperMarks = [null, null, null];

      component.finishPaper();
      expect(articleDictationComplete).not.toHaveBeenCalled();

      component.markAllPaper(false);
      expect(component.paperMarks).toEqual([false, false, false]);
      expect(component.allPaperMarked).toBeTrue();

      component.paperMarks = [true, null, false];
      component.markAllPaper(true);
      expect(component.paperMarks).toEqual([true, true, true]);
    });

    it('saves an empty answer and marks every segment of a sentence right or wrong', () => {
      component.paperMarking = true;
      component.paperMarks = [true, false, true];

      component.finishPaper();

      const histories = articleDictationComplete.calls.mostRecent().args[1];
      expect(histories.map(history => history.question)).toEqual(component.sentences);
      expect(histories.every(history => history.answer === '')).toBeTrue();
      expect(histories[0].isCorrect.every(Boolean)).toBeTrue();
      expect(histories[1].isCorrect.every(part => part === false)).toBeTrue();
      expect(histories[0].isCorrect.length).toBe(histories[0].questionSegments.length);
      expect(histories[0].isCorrect.length).toBeGreaterThan(0);
    });

    it('practices the exact wrong sentences from this run instead of dividing the article again', fakeAsync(() => {
      const wrong = 'I walk to school every single morning now.';
      (component.storage.get as jasmine.Spy).and.resolveTo({
        article: `${wrong} She runs fast today.`,
        sentenceLength: 'Short',
        options: {
          retryWrongWord: true,
          sentenceHistories: [
            { question: wrong, answer: '', questionSegments: ['I'], isCorrect: [false] },
            { question: 'She runs.', answer: 'She runs.', questionSegments: ['She'], isCorrect: [true] },
          ],
        },
      });
      spyOn(component.speechService, 'getVoiceMode').and.resolveTo('local');
      component.preload = jasmine.createSpyObj('preload', ['start', 'completeCategory', 'recordVoice', 'recordInterpretation']);

      component.init();
      tick();

      expect(component.sentences).toEqual([wrong]);
    }));
  });
});
