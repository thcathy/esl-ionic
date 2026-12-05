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
import {DictationHelper} from '../../services/dictation/dictation-helper.service';
import {InterpretationService} from '../../services/practice/interpretation.service';
import {NavigationService} from '../../services/navigation.service';
import {SpeechService} from '../../services/speech.service';
import {StorageService} from '../../services/storage.service';
import {TranslateService} from "@ngx-translate/core";
import {UIOptionsService} from '../../services/ui-options.service';
import {AnalyticsService} from '../../services/analytics.service';
import {summarizeDictationAttempt} from '../../services/analytics-events';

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
  @ViewChild(VocabPracticeTypeSelectorComponent) paperPlayback?: VocabPracticeTypeSelectorComponent;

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
  paperMarking = false;
  paperMarks: Array<boolean | null> = [];
  paperSpeaking = false;
  private paperPlaybackId = 0;
  private paperPauseTimer: ReturnType<typeof setTimeout> | null = null;
  private paperPauseResolve: ((continued: boolean) => void) | null = null;

  get caseSensitiveText() {
    return this?.dictation?.options?.caseSensitiveSentence ? 'Case Sensitive' : 'Case Insensitive';
  }

  get checkPunctuationText() {
    return this?.dictation?.options?.checkPunctuation ? 'Check Punctuation' : 'No Punctuation';
  }

  get currentSentence() {
    return this.sentences?.length > this.currentIndex ? this.sentences[this.currentIndex] : '';
  }

  get isPaper(): boolean {
    return this.dictation?.options?.practiceType === VocabPracticeType.Paper;
  }

  get vocabPracticeType() { return VocabPracticeType; }

  get allPaperMarked(): boolean {
    return this.paperMarks.length > 0
      && this.paperMarks.length === (this.sentences?.length ?? 0)
      && this.paperMarks.every(mark => mark !== null);
  }

  private get paperRepeat(): number {
    const count = this.dictation?.options?.repeatCount;
    return count === 2 || count === 3 ? count : 1;
  }

  private get paperRate(): number {
    const rate = this.dictation?.options?.speakRate;
    if (typeof rate !== 'number' || Number.isNaN(rate)) {
      return 0.7;
    }
    return Math.min(1, Math.max(0.1, Math.round(rate * 10) / 10));
  }

  private get paperPauseMs(): number {
    const seconds = this.dictation?.options?.pauseSeconds ?? 3;
    return Math.min(10, Math.max(1, seconds)) * 1000;
  }

  private get paperAutoPlay(): boolean {
    return this.isPaper && this.dictation?.options?.autoPlayNext === true;
  }

  constructor(
    public articleDictationService: ArticleDictationService,
    public speechService: SpeechService,
    public storage: StorageService,
    public navigationService: NavigationService,
    protected translate: TranslateService,
    private dictationHelper: DictationHelper,
    private interpretationService: InterpretationService,
    private log: NGXLogger,
    private analytics: AnalyticsService,
  ) {}

  clearVariables() {
    this.stopPaperPlayback();
    this.currentIndex = 0;
    this.mark = 0;
    this.answer = '';
    this.sentences = [];
    this.histories = [];
    this.dictation = null;
    this.showPreload = true;
    this.paperMarking = false;
    this.paperMarks = [];
    this.paperSpeaking = false;
  }

  ionViewDidEnter() {
    this.clearVariables();
    this.init();
  }

  ionViewWillLeave() {
    this.stopPaperPlayback();
  }

  async init() {
    this.dictation = await this.storage.get(NavigationService.storageKeys.dictation);
    this.voiceMode = await this.speechService.getVoiceMode();
    const retrySentences = this.dictationHelper.sentencesToPractice(this.dictation);
    this.sentences = retrySentences ?? this.articleDictationService.divideToSentences(
      this.dictation.article,
      this.articleDictationService.sentenceLengthOptionsToValue(this.dictation.sentenceLength)
    );
    this.log.debug(`divided into ${this.sentences.length} sentences`);
    this.initPreload();
  }

  onPreloadCompleted(result: PreloadResult) {
    this.showPreload = false;
    if (result.useLocalVoice) { this.voiceMode = UIOptionsService.voiceMode.local; }
    if (this.isPaper) {
      void this.speakPaperQuestion(true);
      return;
    }
    this.speak();
    this.focusAnswerInput();
  }

  onPracticePlaybackChange(): void {
    this.dictation.options = this.dictation.options ?? {};
    this.paperPlayback?.applyPlaybackOptions(this.dictation.options);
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
    if (this.isPaper && this.paperPlayback) {
      this.paperPlayback.slower();
      return;
    }
    this.speakingRate = this.speakingRate - 0.1;
    if (this.speakingRate < 0.01) { this.speakingRate = 0.1; }
  }

  faster() {
    if (this.isPaper && this.paperPlayback) {
      this.paperPlayback.faster();
      return;
    }
    this.speakingRate = this.speakingRate + 0.1;
    if (this.speakingRate > 0.99) { this.speakingRate = 1.0; }
  }

  speak() {
    if (this.isPaper) {
      this.stopPaperPlayback();
      void this.speakPaperQuestion(false);
      return;
    }
    this.speakCurrentSentence();
  }

  speakMarked(sentence: string) {
    void this.speechService.speakByVoiceMode(sentence, {
      speakPunctuation: !!this.dictation?.options?.speakPunctuation,
      mode: this.voiceMode,
    });
  }

  onPaperNext() {
    this.stopPaperPlayback();
    if (this.paperMarking) {
      return;
    }
    if (this.currentIndex + 1 >= this.sentences.length) {
      this.paperMarks = this.sentences.map(() => null);
      this.paperMarking = true;
      return;
    }
    this.currentIndex++;
    void this.speakPaperQuestion(true);
  }

  setPaperMark(index: number, correct: boolean) {
    this.paperMarks = this.paperMarks.map((mark, i) => {
      if (i !== index) {
        return mark;
      }
      return mark === correct ? null : correct;
    });
  }

  markAllPaper(correct: boolean) {
    this.paperMarks = this.paperMarks.map(() => correct);
  }

  finishPaper() {
    if (!this.allPaperMarked) {
      return;
    }
    const histories = this.sentences.map((sentence, index) => this.paperHistory(sentence, this.paperMarks[index] === true));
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

  private paperHistory(sentence: string, correct: boolean): SentenceHistory {
    const segments = this.articleDictationService.splitSentence(sentence);
    const parts = segments.length > 0 ? segments : [sentence];
    return {
      question: sentence,
      answer: '',
      questionSegments: parts,
      isCorrect: parts.map(() => correct),
    };
  }

  private async speakPaperQuestion(fromQuestion: boolean): Promise<void> {
    const run = ++this.paperPlaybackId;
    this.paperSpeaking = true;
    const spoken = await this.speakPaperRepeats(this.paperRepeat, run);
    if (!spoken || !this.paperRunActive(run) || !fromQuestion || !this.paperAutoPlay) {
      if (this.paperPlaybackId === run) {
        this.paperSpeaking = false;
      }
      return;
    }
    const continued = await this.waitForPaperPause(run);
    if (!(continued && this.paperRunActive(run) && this.paperAutoPlay)) {
      if (this.paperPlaybackId === run) {
        this.paperSpeaking = false;
      }
      return;
    }
    this.onPaperNext();
  }

  private paperRunActive(run: number): boolean {
    return run === this.paperPlaybackId && !this.paperMarking;
  }

  private async speakPaperRepeats(remaining: number, run: number): Promise<boolean> {
    if (!this.paperRunActive(run)) {
      return false;
    }
    if (remaining <= 0) {
      return true;
    }
    await this.speakPaperAndWait(run);
    if (remaining === 1 || !this.paperRunActive(run)) {
      return this.paperRunActive(run);
    }
    const continued = await this.waitForPaperPause(run);
    if (!continued || !this.paperRunActive(run)) {
      return false;
    }
    return this.speakPaperRepeats(remaining - 1, run);
  }

  private speakPaperAndWait(run: number): Promise<unknown> {
    const sentence = this.sentences?.[this.currentIndex];
    if (!sentence || !this.paperRunActive(run)) {
      return Promise.resolve();
    }
    return this.speechService.speakByVoiceMode(sentence, {
      rate: this.paperRate,
      speakPunctuation: !!this.dictation?.options?.speakPunctuation,
      mode: this.voiceMode,
    });
  }

  private waitForPaperPause(run: number): Promise<boolean> {
    return new Promise(resolve => {
      this.paperPauseResolve = resolve;
      this.paperPauseTimer = setTimeout(() => {
        this.paperPauseTimer = null;
        this.paperPauseResolve = null;
        resolve(this.paperPlaybackId === run);
      }, this.paperPauseMs);
    });
  }

  private stopPaperPlayback() {
    this.paperPlaybackId++;
    this.paperSpeaking = false;
    if (this.paperPauseTimer != null) {
      clearTimeout(this.paperPauseTimer);
      this.paperPauseTimer = null;
    }
    const resolve = this.paperPauseResolve;
    this.paperPauseResolve = null;
    resolve?.(false);
    this.speechService.stop();
  }

  private focusAnswerInput() {
    if (this.isPaper || this.isKeyboardActive || !this.answerInput) {
      return;
    }
    setTimeout(() => this.answerInput.setFocus(), 100);
  }
}
