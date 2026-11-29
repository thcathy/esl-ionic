import {Component, ViewChild} from '@angular/core';
import {IonInput} from '@ionic/angular';
import {of, Subject} from 'rxjs';
import {mergeMap, tap} from 'rxjs/operators';
import {VirtualKeyboardEvent} from '../../components/virtual-keyboard/virtual-keyboard';
import {DictationPreloadComponent, PreloadResult} from '../../components/dictation-preload/dictation-preload.component';
import {Dictation, PuzzleControls} from '../../entity/dictation';
import {VocabPractice} from '../../entity/voacb-practice';
import {VocabPracticeHistory} from '../../entity/vocab-practice-history';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {UIOptionsService} from '../../services/ui-options.service';
import {DictationHelper} from '../../services/dictation/dictation-helper.service';
import {NavigationService} from '../../services/navigation.service';
import {InterpretationService} from '../../services/practice/interpretation.service';
import {VocabPracticeService} from '../../services/practice/vocab-practice.service';
import {SpeechService} from '../../services/speech.service';
import {StorageService} from '../../services/storage.service';
import {AnalyticsService} from '../../services/analytics.service';

@Component({
    selector: 'app-dictation-practice',
    templateUrl: './dictation-practice.page.html',
    styleUrls: ['./dictation-practice.page.scss'],
    standalone: false
})
export class DictationPracticePage {
  @ViewChild('answerInput') answerInput: IonInput;
  @ViewChild('preload', { static: true }) preload: DictationPreloadComponent;

  dictation: Dictation;
  showPreload = true;
  vocabPractices: VocabPractice[] = [];
  questionIndex: number;
  phonics: string;
  answer: string;
  mark = 0;
  histories: VocabPracticeHistory[] = [];
  isKeyboardActive: boolean;
  puzzleControls: PuzzleControls;
  paperMarking = false;
  paperMarks: Array<boolean | null> = [];
  speak$ = new Subject<boolean>();
  private paperPlaybackId = 0;
  private paperPauseTimer: ReturnType<typeof setTimeout> | null = null;
  private paperPauseResolve: ((continued: boolean) => void) | null = null;

  constructor(
    public vocabPracticeService: VocabPracticeService,
    public speechService: SpeechService,
    public navigationService: NavigationService,
    public storage: StorageService,
    public dictationHelper: DictationHelper,
    private interpretationService: InterpretationService,
    private analytics: AnalyticsService,
  ) { }

  ionViewWillEnter() {
    this.clearVariables();
    this.initDictation();
  }

  ionViewWillLeave() {
    this.stopPaperPlayback();
  }

  clearVariables() {
    this.stopPaperPlayback();
    this.histories = [];
    this.dictation = null;
    this.vocabPractices = [];
    this.questionIndex = 0;
    this.mark = 0;
    this.answer = '';
    this.puzzleControls = null;
    this.paperMarking = false;
    this.paperMarks = [];
    this.showPreload = true;
  }

  async initDictation() {
    this.dictation = await this.storage.get(NavigationService.storageKeys.dictation);
    this.questionIndex = 0;
    this.mark = 0;
    this.phonics = 'Phonetic';

    const words = this.dictationHelper.wordsToPractice(this.dictation);
    const voiceMode = await this.speechService.getVoiceMode();
    const isOnline = voiceMode === UIOptionsService.voiceMode.online;

    this.preload.start({
      questions: words.length,
      voices: isOnline ? words.length : 0,
      images: this.dictation.showImage ? words.length : 0,
      interpretations: words.length,
    });

    this.vocabPractices = Array.from({length: words.length});
    words.forEach((word, index) => {
      this.fetchQuestion(word)
        .pipe(
          mergeMap(vp => this.fetchImages(vp)),
          tap(vp => this.prefetchVoice(vp, isOnline)),
          tap(vp => this.interpretationService.interpret(vp.word)
            .subscribe(() => this.preload.recordInterpretation(true)))
        )
        .subscribe(p => this.receiveVocabPractice(p, index));
    });
  }

  get type() { return VocabPracticeType; }
  get practiceType() { return this.dictation?.options?.practiceType ?? VocabPracticeType.Spell; }

  /** In-scroll footer yields while the spell-mode virtual keyboard occupies ion-footer. */
  get hideAppFooter(): boolean {
    return this.isKeyboardActive === true
      && this.practiceType !== VocabPracticeType.Puzzle
      && this.practiceType !== VocabPracticeType.Paper;
  }

  get showAnswerKeyboard(): boolean {
    return this.dictation != null && this.practiceType !== VocabPracticeType.Paper;
  }

  get canFinishPaper(): boolean {
    return this.paperMarks.length > 0
      && this.paperMarks.length === this.vocabPractices.length
      && this.paperMarks.every(mark => mark !== null);
  }

  get hasUnmarkedPaper(): boolean {
    return this.paperMarks.some(mark => mark === null);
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
    const seconds = this.dictation?.options?.pauseSeconds ?? 5;
    return Math.min(10, Math.max(1, seconds)) * 1000;
  }

  private get paperAutoPlay(): boolean {
    return this.practiceType === VocabPracticeType.Paper && this.dictation?.options?.autoPlayNext === true;
  }

  get puzzleCols(): number {
    const n = this.puzzleControls?.buttons?.length ?? 1;
    const maxPerRow = 6;
    if (n <= maxPerRow) return n;
    const rows = Math.ceil(n / maxPerRow);
    return Math.ceil(n / rows);
  }

  onPreloadCompleted(_result: PreloadResult) {
    this.showPreload = false;
    this.onNextQuestion();
  }

  private fetchQuestion(word: string) {
    return this.vocabPracticeService.getQuestion(word).pipe(
      tap(vp => this.preload.recordQuestion(!!vp))
    );
  }

  private prefetchVoice(vp: VocabPractice, isOnline: boolean): void {
    if (!isOnline) { return; }
    this.speechService.prefetchByVoiceMode(vp.word, {
      speakPunctuation: this.dictation?.options?.speakPunctuation,
      pronounceUrl: vp.activePronounceLink,
    }).then(success => this.preload.recordVoice(success));
  }

  private fetchImages(vocabPractice: VocabPractice) {
    return this.dictation.showImage
      ? this.vocabPracticeService.getImages(vocabPractice, this.dictation.includeAIImage).pipe(
          tap(vp => this.preload.recordImage(vp.picsFullPaths != null))
        )
      : of(vocabPractice);
  }

  private receiveVocabPractice(p: VocabPractice, index: number) {
    this.vocabPractices[index] = p;
  }

  speak() {
    if (this.practiceType === VocabPracticeType.Paper) {
      this.stopPaperPlayback();
      void this.playPaperQuestion(false);
      this.speak$.next(true);
      return;
    }
    this.speakPractice(this.questionIndex);
    this.speak$.next(true);
  }

  speakPractice(index: number) {
    const question = this.vocabPractices[index];
    if (!question) {
      return;
    }
    void this.speechService.speakByVoiceMode(question.word, {
      speakPunctuation: this.dictation?.options?.speakPunctuation,
      pronounceUrl: question.activePronounceLink,
    });
  }

  onPaperNext() {
    this.stopPaperPlayback();
    if (this.paperMarking) {
      return;
    }
    if (this.end()) {
      this.paperMarks = this.vocabPractices.map(() => null);
      this.paperMarking = true;
      return;
    }
    this.questionIndex++;
    this.onNextQuestion();
  }

  setPaperMark(index: number, correct: boolean) {
    this.paperMarks = this.paperMarks.map((mark, i) => {
      if (i !== index) {
        return mark;
      }
      return mark === correct ? null : correct;
    });
  }

  markUnmarkedPaper(correct: boolean) {
    this.paperMarks = this.paperMarks.map(mark => mark === null ? correct : mark);
  }

  finishPaper() {
    if (!this.canFinishPaper) {
      return;
    }
    this.histories = this.vocabPractices.map((question, index) => ({
      answer: '',
      question,
      correct: this.paperMarks[index] === true,
      state: 'in',
    }));
    this.mark = this.histories.filter(history => history.correct).length;
    this.analytics.practiceDidComplete({
      itemCount: this.histories.length,
      correctCount: this.mark,
    });
    this.navigationService.practiceComplete({
      dictation: this.dictation,
      histories: this.histories,
      mark: this.mark,
    });
  }

  showPhonics() {
    if (this.currentQuestion().ipaunavailable) {
      this.phonics = 'N.A.';
    } else {
      this.phonics = this.currentQuestion().ipa;
    }
  }

  currentQuestion() { return this.vocabPractices[this.questionIndex]; }

  submitSpellingAnswer() { this.submitAnswer(() => this.isSpellingCorrect()); }

  finishPuzzleQuestion() {
    this.submitAnswer(() => true);
  }

  submitAnswer(isCorrect: () => boolean) {
    this.checkAnswer(isCorrect);
    this.nextQuestion();
  }

  nextQuestion() {
    if (this.end()) {
      this.analytics.practiceDidComplete({
        itemCount: this.histories.length,
        correctCount: this.mark,
      });
      this.navigationService.practiceComplete({
        dictation : this.dictation, histories: this.histories, mark: this.mark
      });
      return;
    }
    this.questionIndex++;
    this.onNextQuestion();
  }

  onNextQuestion() {
    this.preNextQuestion();
    if (this.practiceType === VocabPracticeType.Paper) {
      void this.playPaperQuestion(true);
      return;
    }
    this.speak();
    this.focusAnswerInput();
    if (this.practiceType === VocabPracticeType.Puzzle) {
      this.puzzleControls = this.vocabPracticeService.createPuzzleControls(this.currentQuestion().word);
    }
  }

  private async playPaperQuestion(fromQuestion: boolean): Promise<void> {
    const run = ++this.paperPlaybackId;
    const times = fromQuestion ? this.paperRepeat : 1;
    for (let i = 0; i < times; i++) {
      if (run !== this.paperPlaybackId || this.paperMarking) {
        return;
      }
      await this.speakPaperAndWait(this.questionIndex);
    }
    if (!fromQuestion || !this.paperAutoPlay || run !== this.paperPlaybackId || this.paperMarking) {
      return;
    }
    const continued = await this.waitForPaperPause(run);
    if (!continued || run !== this.paperPlaybackId || this.paperMarking) {
      return;
    }
    this.onPaperNext();
  }

  private speakPaperAndWait(index: number): Promise<unknown> {
    const question = this.vocabPractices[index];
    if (!question) {
      return Promise.resolve();
    }
    return this.speechService.speakByVoiceMode(question.word, {
      speakPunctuation: this.dictation?.options?.speakPunctuation,
      pronounceUrl: question.activePronounceLink,
      rate: this.paperRate,
      untilEnd: true,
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
    if (this.paperPauseTimer != null) {
      clearTimeout(this.paperPauseTimer);
      this.paperPauseTimer = null;
    }
    const resolve = this.paperPauseResolve;
    this.paperPauseResolve = null;
    resolve?.(false);
    this.speechService.stop();
  }

  end = (): boolean => this.questionIndex + 1 >= this.vocabPractices.length;

  onKeyPress = (key: string) => this.answer += key;

  onCharacterButtonPress(character: string) {
    this.vocabPracticeService.receiveAnswer(this.puzzleControls, character);
    if (this.puzzleControls.isComplete()) {
      this.puzzleControls.answerState = 'correct';
      this.speak();
      setTimeout(() => this.finishPuzzleQuestion(), 3000);
    }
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
        break;
      case VirtualKeyboardEvent.Open:
        this.isKeyboardActive = true;
        break;
    }
  }

  backspace() { this.answer = this.answer.slice(0, this.answer.length - 1); }
  isSpellingCorrect() { return this.vocabPracticeService.isWordEqual(this.currentQuestion().word, this.answer ?? '', this.dictation.wordContainSpace); }

  private checkAnswer(isCorrect: () => boolean) {
    const correct = isCorrect();
    if (correct) { this.mark++; }

    const history = <VocabPracticeHistory>  {
      answer: this.answer,
      question: this.currentQuestion(),
      correct: correct,
      state: ''
    };
    this.histories.unshift(history);
    history.state = 'in';
  }

  private preNextQuestion() {
    this.phonics = 'Phonetic';
    this.answer = '';
  }

  focusAnswerInput() {
    if (!this.showPreload && !this.isKeyboardActive && this.answerInput) {
      setTimeout(() => this.answerInput.setFocus(), 100);
    }
  }
}
