import {Component, ViewChild} from '@angular/core';
import {NGXLogger} from 'ngx-logger';
import {IonInput} from '@ionic/angular';
import {VocabPracticeTypeSelectorComponent} from '../../components/vocab-practice-type-selector/vocab-practice-type-selector.component';
import {VirtualKeyboardComponent, VirtualKeyboardEvent} from '../../components/virtual-keyboard/virtual-keyboard';
import {DictationPreloadComponent, PreloadCategoryName, PreloadResult} from '../../components/dictation-preload/dictation-preload.component';
import {Dictation} from '../../entity/dictation';
import {SentenceHistory} from '../../entity/sentence-history';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {ArticleDictationService} from '../../services/dictation/article-dictation.service';
import {
  everyItemMarked,
  paperAutoPlayEnabled,
  paperPauseMilliseconds,
  paperRepeatCount,
  paperSpeakRate,
  Playback,
} from '../../services/practice/playback';
import {InterpretationService} from '../../services/practice/interpretation.service';
import {NavigationService} from '../../services/navigation.service';
import {SpeechService} from '../../services/speech.service';
import {StorageService} from '../../services/storage.service';
import {TranslateService} from "@ngx-translate/core";
import {UIOptionsService} from '../../services/ui-options.service';
import {AnalyticsService} from '../../services/analytics.service';
import {summarizeDictationAttempt} from '../../services/analytics-events';
import {normalizeQuestionKey} from '../../utils/dictation-progress.utils';

@Component({
    selector: 'app-article-dictation',
    templateUrl: './article-dictation.page.html',
    styleUrls: ['./article-dictation.page.scss'],
    standalone: false
})
export class ArticleDictationPage {
  @ViewChild('answerInput') answerInput: IonInput;
  @ViewChild('virtualKeyboard') virtualKeyboard: VirtualKeyboardComponent;
  @ViewChild('preload', { static: true }) preload: DictationPreloadComponent;
  @ViewChild(VocabPracticeTypeSelectorComponent) playbackControls?: VocabPracticeTypeSelectorComponent;

  dictation: Dictation;
  sentences: string[];
  speakingRate = 0.7;
  currentIndex = 0;
  mark = 0;
  answer = '';
  histories: SentenceHistory[] = [];
  isKeyboardActive: boolean;
  voiceMode: string;
  showPreload = true;
  marking = false;
  marks: Array<boolean | null> = [];
  private readonly playback = new Playback();

  get caseSensitiveText() {
    return this?.dictation?.options?.caseSensitiveSentence ? 'Case Sensitive' : 'Case Insensitive';
  }

  get checkPunctuationText() {
    return this?.dictation?.options?.checkPunctuation ? 'Check Punctuation' : 'No Punctuation';
  }

  get currentSentence() {
    return this.sentences?.length > this.currentIndex ? this.sentences[this.currentIndex] : '';
  }

  get speaking(): boolean {
    return this.playback.speaking;
  }

  get practiceType(): VocabPracticeType {
    return this.dictation?.options?.practiceType ?? VocabPracticeType.Spell;
  }

  get paperMode(): boolean {
    return this.practiceType === VocabPracticeType.Paper;
  }

  get vocabPracticeType() { return VocabPracticeType; }

  get everyItemMarked(): boolean {
    return everyItemMarked(this.marks, this.sentences?.length ?? 0);
  }

  private get repeatCount(): number {
    return paperRepeatCount(this.dictation?.options);
  }

  private get speakRate(): number {
    return paperSpeakRate(this.dictation?.options);
  }

  private get pauseMs(): number {
    return paperPauseMilliseconds(this.dictation?.options);
  }

  private get autoPlayNext(): boolean {
    return paperAutoPlayEnabled(this.practiceType, this.dictation?.options);
  }

  constructor(
    public articleDictationService: ArticleDictationService,
    public speechService: SpeechService,
    public storage: StorageService,
    public navigationService: NavigationService,
    protected translate: TranslateService,
    private interpretationService: InterpretationService,
    private log: NGXLogger,
    private analytics: AnalyticsService,
  ) {}

  clearVariables() {
    this.stopPlayback();
    this.currentIndex = 0;
    this.mark = 0;
    this.answer = '';
    this.sentences = [];
    this.histories = [];
    this.dictation = null;
    this.showPreload = true;
    this.marking = false;
    this.marks = [];
  }

  ionViewDidEnter() {
    this.clearVariables();
    this.init();
  }

  ionViewWillLeave() {
    this.stopPlayback();
  }

  async init() {
    this.dictation = await this.storage.get(NavigationService.storageKeys.dictation);
    this.voiceMode = await this.speechService.getVoiceMode();
    this.sentences = this.articleDictationService.divideToSentences(
      this.dictation.article,
      this.articleDictationService.sentenceLengthOptionsToValue(this.dictation.sentenceLength)
    );
    const filterKeys = this.dictation?.options?.practiceQuestionKeys;
    if (filterKeys?.length) {
      const allowed = new Set(filterKeys.map(k => normalizeQuestionKey('Article', k)).filter(Boolean));
      const filtered = this.sentences.filter(s => allowed.has(normalizeQuestionKey('Article', s)));
      if (filtered.length > 0) {
        this.sentences = filtered;
      }
    }
    this.log.debug(`divided into ${this.sentences.length} sentences`);
    this.initPreload();
  }

  onPreloadCompleted(result: PreloadResult) {
    this.showPreload = false;
    if (result.useLocalVoice) { this.voiceMode = UIOptionsService.voiceMode.local; }
    if (this.paperMode) {
      void this.playSentence(true);
      return;
    }
    this.speak();
    this.focusAnswerInput();
  }

  onPracticePlaybackChange(): void {
    this.dictation.options = this.dictation.options ?? {};
    this.playbackControls?.applyPlaybackOptions(this.dictation.options);
    if (typeof this.dictation.options.speakRate === 'number') {
      this.speakingRate = this.dictation.options.speakRate;
    }
  }

  private initPreload() {
    const total = this.sentences.length;
    const isVoiceModeOnline = this.voiceMode === UIOptionsService.voiceMode.online;
    const interpretationsTotal = this.interpretationService.isEN() ? 0 : total;

    this.preload.start({
      questions: total,
      voices: isVoiceModeOnline ? total : 0,
      images: 0,
      interpretations: interpretationsTotal,
    });

    if (isVoiceModeOnline) {
      this.sentences.forEach(sentence => {
        this.speechService.prefetchByVoiceMode(sentence, {
          speakPunctuation: !!this.dictation?.options?.speakPunctuation,
          mode: this.voiceMode,
        }).then(success => this.preload.recordVoice(success));
      });
    }

    if (interpretationsTotal > 0) {
      this.sentences.forEach(sentence => {
        this.interpretationService.interpret(sentence)
          .subscribe(() => this.preload.recordInterpretation(true));
      });
    }

    this.preload.completeCategory(PreloadCategoryName.Questions);
  }

  slower() {
    this.speakingRate = this.speakingRate - 0.1;
    if (this.speakingRate < 0.01) { this.speakingRate = 0.1; }
  }

  faster() {
    this.speakingRate = this.speakingRate + 0.1;
    if (this.speakingRate > 0.99) { this.speakingRate = 1.0; }
  }

  speak() {
    if (this.paperMode) {
      this.stopPlayback();
      void this.playSentence(false);
      return;
    }
    this.speakCurrentSentence();
  }

  speakMarked(sentence: string) {
    void this.speechService.speakByVoiceMode(sentence, {
      rate: this.speakRate,
      speakPunctuation: !!this.dictation?.options?.speakPunctuation,
      mode: this.voiceMode,
    });
  }

  nextSentence() {
    this.stopPlayback();
    if (this.marking) {
      return;
    }
    if (this.currentIndex + 1 >= this.sentences.length) {
      this.marks = this.sentences.map(() => null);
      this.marking = true;
      return;
    }
    this.currentIndex++;
    void this.playSentence(true);
  }

  setMark(index: number, correct: boolean) {
    this.marks = this.marks.map((mark, i) => {
      if (i !== index) {
        return mark;
      }
      return mark === correct ? null : correct;
    });
  }

  markAll(correct: boolean) {
    this.marks = this.marks.map(() => correct);
  }

  finishMarking() {
    if (!this.everyItemMarked) {
      return;
    }
    const histories = this.sentences.map((sentence, index) => this.markedSentence(sentence, this.marks[index] === true));
    this.analytics.dictationDidFinish(summarizeDictationAttempt(histories));
    void this.navigationService.articleDictationComplete(this.dictation, histories);
  }

  submitAnswer() {
    this.histories.unshift(
      this.articleDictationService.checkAnswer(
        this.sentences[this.currentIndex], this.answer, {
          caseSensitive: this.dictation?.options?.caseSensitiveSentence,
          checkPunctuation: this.dictation?.options?.checkPunctuation,
        }
      )
    );

    this.currentIndex++;
    this.answer = '';

    if (this.currentIndex >= this.sentences.length) {
      this.analytics.dictationDidFinish(summarizeDictationAttempt(this.histories));
      void this.navigationService.articleDictationComplete(this.dictation, this.histories.reverse());
    } else {
      this.speak();
      this.focusAnswerInput();
    }
  }

  openKeyboard() {
    this.virtualKeyboard?.changeKeyboardType();
  }

  onKeyPress(key: string) {
    this.answer += key;
  }

  onKeyboardEvent(event: VirtualKeyboardEvent) {
    switch (event) {
      case VirtualKeyboardEvent.Backspace:
        this.backspace();
        break;
      case VirtualKeyboardEvent.Clear:
        this.answer = '';
        break;
      case VirtualKeyboardEvent.Close:
        this.isKeyboardActive = false;
        this.focusAnswerInput();
        break;
      case VirtualKeyboardEvent.Open:
        this.isKeyboardActive = true;
        break;
    }
  }
  backspace() {
    this.answer = this.answer.slice(0, this.answer.length - 1);
  }

  private speakCurrentSentence() {
    const sentence = this.sentences?.[this.currentIndex];
    if (!sentence) {
      return;
    }
    void this.speechService.speakByVoiceMode(sentence, {
      rate: this.speakingRate,
      speakPunctuation: !!this.dictation?.options?.speakPunctuation,
      mode: this.voiceMode,
    });
  }

  private markedSentence(sentence: string, correct: boolean): SentenceHistory {
    const segments = this.articleDictationService.splitSentence(sentence);
    const parts = segments.length > 0 ? segments : [sentence];
    return {
      question: sentence,
      answer: '',
      questionSegments: parts,
      isCorrect: parts.map(() => correct),
    };
  }

  private playSentence(fromQuestion: boolean): Promise<void> {
    return this.playback.play({
      fromQuestion,
      repeat: this.repeatCount,
      pauseMs: () => this.pauseMs,
      autoPlay: () => this.autoPlayNext,
      stillRunning: () => !this.marking,
      speak: () => this.speakSentence(),
      onAutoNext: () => this.nextSentence(),
    });
  }

  private speakSentence(): Promise<unknown> {
    const sentence = this.sentences?.[this.currentIndex];
    if (!sentence) {
      return Promise.resolve();
    }
    return this.speechService.speakByVoiceMode(sentence, {
      rate: this.speakRate,
      speakPunctuation: !!this.dictation?.options?.speakPunctuation,
      mode: this.voiceMode,
    });
  }

  private stopPlayback() {
    this.playback.stop(() => this.speechService.stop());
  }

  private focusAnswerInput() {
    if (this.paperMode || this.isKeyboardActive || !this.answerInput) {
      return;
    }
    setTimeout(() => this.answerInput.setFocus(), 100);
  }
}
