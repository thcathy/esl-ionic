import {Component, ViewChild} from '@angular/core';
import {IonInput} from '@ionic/angular';
import {of, Subject} from 'rxjs';
import {mergeMap, tap} from 'rxjs/operators';
import {CharacterPressEvent} from '../../components/character-button/character-button.component';
import {VocabPracticeTypeSelectorComponent} from '../../components/vocab-practice-type-selector/vocab-practice-type-selector.component';
import {VirtualKeyboardComponent, VirtualKeyboardEvent} from '../../components/virtual-keyboard/virtual-keyboard';
import {DictationPreloadComponent, PreloadResult} from '../../components/dictation-preload/dictation-preload.component';
import {Dictation, PuzzleControls} from '../../entity/dictation';
import {VocabPractice} from '../../entity/voacb-practice';
import {VocabPracticeHistory} from '../../entity/vocab-practice-history';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {UIOptionsService} from '../../services/ui-options.service';
import {DictationHelper} from '../../services/dictation/dictation-helper.service';
import {NavigationService} from '../../services/navigation.service';
import {InterpretationService} from '../../services/practice/interpretation.service';
import {
  everyItemMarked,
  paperAutoPlayEnabled,
  paperPauseMilliseconds,
  paperRepeatCount,
  paperSpeakRate,
  Playback,
} from '../../services/practice/playback';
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
  @ViewChild('virtualKeyboard') virtualKeyboard: VirtualKeyboardComponent;
  @ViewChild(VocabPracticeTypeSelectorComponent) paperPlayback?: VocabPracticeTypeSelectorComponent;

  dictation: Dictation;
  showPreload = true;
  vocabPractices: VocabPractice[] = [];
  questionIndex: number;
  phonics: string;
  answer: string;
  mark = 0;
  histories: VocabPracticeHistory[] = [];
  isKeyboardActive: boolean;
  private static readonly PUZZLE_CRACK_DURATION_MS = 420;
  readonly maxPuzzleChances = 5;
  readonly puzzleChanceSlots = Array.from({ length: this.maxPuzzleChances }, (_, i) => i);
  puzzleControls: PuzzleControls;
  puzzleWrongCount = 0;
  puzzleCrackingSlot: number | null = null;
  private puzzleCompleteTimer?: ReturnType<typeof setTimeout>;
  private puzzleCrackTimer?: ReturnType<typeof setTimeout>;
  paperMarking = false;
  paperMarks: Array<boolean | null> = [];
  speak$ = new Subject<boolean>();
  private readonly playback = new Playback();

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
    this.stopPlayback();
    this.clearPuzzleTimers();
  }

  clearVariables() {
    this.stopPlayback();
    this.clearPuzzleTimers();
    this.histories = [];
    this.dictation = null;
    this.vocabPractices = [];
    this.questionIndex = 0;
    this.mark = 0;
    this.answer = '';
    this.puzzleControls = null;
    this.puzzleWrongCount = 0;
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

  get speaking(): boolean {
    return this.playback.speaking;
  }

  get everyItemMarked(): boolean {
    return everyItemMarked(this.paperMarks, this.vocabPractices.length);
  }

  private get paperRepeat(): number {
    return paperRepeatCount(this.dictation?.options);
  }

  private get paperRate(): number {
    return paperSpeakRate(this.dictation?.options);
  }

  private get paperPauseMs(): number {
    return paperPauseMilliseconds(this.dictation?.options);
  }

  private get paperAutoPlay(): boolean {
    return paperAutoPlayEnabled(this.practiceType, this.dictation?.options);
  }

  get puzzleCols(): number {
    const n = this.puzzleControls?.buttons?.length ?? 1;
    const maxPerRow = 6;
    if (n <= maxPerRow) return n;
    const rows = Math.ceil(n / maxPerRow);
    return Math.ceil(n / rows);
  }

  onPracticePlaybackChange(): void {
    this.dictation.options = this.dictation.options ?? {};
    this.paperPlayback?.applyPlaybackOptions(this.dictation.options);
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
      this.stopPlayback();
      void this.speakPaperQuestion(false);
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
    this.stopPlayback();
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

  markAllPaper(correct: boolean) {
    this.paperMarks = this.paperMarks.map(() => correct);
  }

  finishPaper() {
    if (!this.everyItemMarked) {
      return;
    }
    this.histories = this.vocabPractices.map((question, index) => ({
      answer: '',
      question,
      correct: this.paperMarks[index] === true,
      state: 'in',
    }));
    this.mark = this.histories.filter(history => history.correct).length;
    this.completePractice();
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
      this.completePractice();
      return;
    }
    this.questionIndex++;
    this.onNextQuestion();
  }

  onNextQuestion() {
    this.preNextQuestion();
    if (this.practiceType === VocabPracticeType.Paper) {
      void this.speakPaperQuestion(true);
      return;
    }
    this.speak();
    this.focusAnswerInput();
    if (this.practiceType === VocabPracticeType.Puzzle) {
      this.puzzleControls = this.vocabPracticeService.createPuzzleControls(this.currentQuestion().word);
    }
  }

  private speakPaperQuestion(fromQuestion: boolean): Promise<void> {
    return this.playback.play({
      fromQuestion,
      repeat: this.paperRepeat,
      pauseMs: () => this.paperPauseMs,
      autoPlay: () => this.paperAutoPlay,
      stillRunning: () => !this.paperMarking,
      speak: () => this.speakPaperWord(),
      onAutoNext: () => this.onPaperNext(),
    });
  }

  private speakPaperWord(): Promise<unknown> {
    const question = this.vocabPractices[this.questionIndex];
    if (!question) {
      return Promise.resolve();
    }
    return this.speechService.speakByVoiceMode(question.word, {
      speakPunctuation: this.dictation?.options?.speakPunctuation,
      pronounceUrl: question.activePronounceLink,
      rate: this.paperRate,
    });
  }

  private stopPlayback() {
    this.playback.stop(() => this.speechService.stop());
  }

  private completePractice() {
    this.analytics.practiceDidComplete({
      itemCount: this.histories.length,
      correctCount: this.mark,
    });
    void this.navigationService.practiceComplete({
      dictation: this.dictation,
      histories: this.histories,
      mark: this.mark,
    });
  }

  end = (): boolean => this.questionIndex + 1 >= this.vocabPractices.length;

  onKeyPress = (key: string) => this.answer += key;

  get puzzleChancesRemaining(): number {
    return Math.max(0, this.maxPuzzleChances - this.puzzleWrongCount);
  }

  onCharacterButtonPress(event: CharacterPressEvent) {
    if (!this.puzzleControls || this.puzzleControls.isComplete()) {
      return;
    }
    if (!event.correct) {
      this.puzzleWrongCount++;
      if (this.puzzleWrongCount >= this.maxPuzzleChances) {
        this.clearPuzzleCrackTimer();
        this.answer = this.puzzleControls.answers.slice(0, this.puzzleControls.counter).join('');
        this.submitAnswer(() => false);
      } else {
        this.triggerPuzzleHeartCrack(this.puzzleChancesRemaining);
      }
      return;
    }

    this.vocabPracticeService.receiveAnswer(this.puzzleControls, event.character);
    if (this.puzzleControls.isComplete()) {
      this.puzzleControls.answerState = 'correct';
      this.speak();
      this.clearPuzzleTimer();
      this.puzzleCompleteTimer = setTimeout(() => {
        this.puzzleCompleteTimer = undefined;
        this.finishPuzzleQuestion();
      }, 3000);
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
    this.clearPuzzleTimers();
    this.phonics = 'Phonetic';
    this.answer = '';
    this.puzzleWrongCount = 0;
  }

  private triggerPuzzleHeartCrack(slot: number) {
    this.clearPuzzleCrackTimer();
    this.puzzleCrackingSlot = slot;
    this.puzzleCrackTimer = setTimeout(() => {
      this.puzzleCrackTimer = undefined;
      this.puzzleCrackingSlot = null;
    }, DictationPracticePage.PUZZLE_CRACK_DURATION_MS);
  }

  private clearPuzzleTimers() {
    this.clearPuzzleTimer();
    this.clearPuzzleCrackTimer();
  }

  private clearPuzzleTimer() {
    if (this.puzzleCompleteTimer != null) {
      clearTimeout(this.puzzleCompleteTimer);
      this.puzzleCompleteTimer = undefined;
    }
  }

  private clearPuzzleCrackTimer() {
    if (this.puzzleCrackTimer != null) {
      clearTimeout(this.puzzleCrackTimer);
      this.puzzleCrackTimer = undefined;
    }
    this.puzzleCrackingSlot = null;
  }

  focusAnswerInput() {
    if (!this.showPreload && !this.isKeyboardActive && this.answerInput) {
      setTimeout(() => this.answerInput.setFocus(), 100);
    }
  }
}
