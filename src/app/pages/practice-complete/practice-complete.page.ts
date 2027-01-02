import {Component, OnInit, ViewChild} from '@angular/core';
import {VocabPracticeHistory} from '../../entity/vocab-practice-history';
import {Dictation, Dictations} from '../../entity/dictation';
import {NavigationService} from '../../services/navigation.service';
import {DictationService} from '../../services/dictation/dictation.service';
import {DictationProgressService} from '../../services/dictation/dictation-progress.service';
import {TranslateService} from '@ngx-translate/core';
import {IonicComponentService} from '../../services/ionic-component.service';
import {FFSAuthService} from '../../services/auth.service';
import {VocabPracticeService} from '../../services/practice/vocab-practice.service';
import {ManageVocabHistoryService} from '../../services/member/manage-vocab-history.service';
import {NGXLogger} from 'ngx-logger';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {DictationHelper} from '../../services/dictation/dictation-helper.service';
import {StorageService} from '../../services/storage.service';
import {DictationCardComponent} from '../../components/dictation-card/dictation-card';
import {InAppReviewService} from '../../services/in-app-review.service';
import {SpeechService} from '../../services/speech.service';
import {EditDictationPageMode} from '../edit-dictation/edit-dictation-page-enum';

@Component({
    selector: 'app-practice-complete',
    templateUrl: './practice-complete.page.html',
    styleUrls: ['./practice-complete.page.scss'],
    standalone: false
})
export class PracticeCompletePage implements OnInit {
  @ViewChild('dictationCard') dictationCard: DictationCardComponent;
  dictation: Dictation;
  mark = 0;
  histories: VocabPracticeHistory[] = [];
  recommended: boolean;
  finished = false;
  fromHistory = false;
  historySaved = false;
  savingHistory = false;
  loader: any;
  practiceType: VocabPracticeType;
  private currentInput?: PracticeCompletePageInput;

  constructor(
    public dictationService: DictationService,
    public dictationProgressService: DictationProgressService,
    public dictationHelper: DictationHelper,
    public vocabPracticeService: VocabPracticeService,
    public translate: TranslateService,
    public translateService: TranslateService,
    public ionicComponentService: IonicComponentService,
    public storage: StorageService,
    public navigationService: NavigationService,
    public authService: FFSAuthService,
    public manageVocabHistoryService: ManageVocabHistoryService,
    private log: NGXLogger,
    private inAppReview: InAppReviewService,
    private speechService: SpeechService,
  ) { }

  ngOnInit() {}

  ionViewWillEnter() {
    this.init();
  }

  async init() {
    await this.getNavParams();
    this.createHistory();
    this.inAppReview.considerReview();
  }

  async getNavParams() {
    const input = <PracticeCompletePageInput> await this.storage.get(NavigationService.storageKeys.practiceCompletePageInput);
    this.currentInput = input;
    this.dictation = input.dictation;
    this.histories = input.histories;
    this.mark = input.mark;
    this.practiceType = input.dictation?.options?.practiceType ?? VocabPracticeType.Spell;
    this.fromHistory = input.fromHistory ?? input.historyStored ?? false;
    this.historySaved = input.historySaved ?? false;
  }

  createHistory() {
    if (this.fromHistory || this.historySaved || this.savingHistory) {
      return;
    }

    if (this.dictationHelper.isGeneratedDictation(this.dictation) || this.dictationHelper.isSelectVocabExercise(this.dictation)) {
      if (!this.authService.isAuthenticated()) {
        return;
      }
      this.savingHistory = true;
      this.vocabPracticeService.saveHistory(this.histories, this.dictation.id)
        .subscribe({
          next: results => {
            this.log.info(`update vocab history cache: size: ${results.length}`);
            this.manageVocabHistoryService.classifyVocabulary(results);
            this.markHistorySaved();
          },
          error: e => this.handleSaveHistoryError(e),
        });
      return;
    }

    if (!this.histories?.length) {
      return;
    }

    this.savingHistory = true;
    this.dictationProgressService.saveVocabProgress(this.dictation, this.practiceType, this.mark, this.histories)
      .subscribe({
        next: result => {
          this.dictation = result.dictation;
          this.markHistorySaved();
        },
        error: e => this.handleSaveHistoryError(e),
        complete: () => this.finished = true,
      });
  }

  private markHistorySaved() {
    this.historySaved = true;
    this.savingHistory = false;
    if (this.currentInput) {
      const updatedInput: PracticeCompletePageInput = {
        ...this.currentInput,
        dictation: this.dictation,
        fromHistory: this.fromHistory,
        historySaved: true,
      };
      this.currentInput = updatedInput;
      void this.storage.set(NavigationService.storageKeys.practiceCompletePageInput, updatedInput);
    }
  }

  private handleSaveHistoryError(error: unknown) {
    this.savingHistory = false;
    this.log.error('Failed to save practice history', error);
    this.ionicComponentService.showToastMessage(
      this.translateService.instant('Fail to save practice history'),
      'top',
    );
  }

  recommend() {
    this.dictationService.recommend(this.dictation.id).subscribe(d => {
      this.dictation = d;
      this.recommended = true;
      this.dictationCard.highlightRecommend();
    });
  }

  showRecommendButton() {
    return this.dictation && !this.dictationHelper.isInstantDictation(this.dictation) && !this.fromHistory && this.dictation.source === Dictations.Source.FillIn;
  }

  showEditButton(): boolean {
    return this.editMode() !== null;
  }

  editDictation() {
    const mode = this.editMode();
    if (!mode) {
      return;
    }
    void this.navigationService.editDictation(this.dictation, mode);
  }

  private editMode(): EditDictationPageMode | null {
    return this.dictationHelper.editModeForDictation(
      this.dictation,
      this.authService.isAuthenticated(),
      this.authService.userProfile?.email,
    );
  }

  recommendBtnText(): string {
    return this.translate.instant(this.recommended ? 'Recommended' : 'Recommend');
  }

  retryWithOptions(retryWrongWord: boolean) {
    void this.speechService.ensureVoiceLoaded();
    const selectedType = this.dictationCard?.getSelectedPracticeType() ?? this.practiceType;
    if (this.dictationHelper.isGeneratedDictation(this.dictation) || this.dictationHelper.isInstantDictation(this.dictation)) {
      const updatedDictation = this.dictationCard?.prepareStartDictation(this.dictation, selectedType) ?? this.dictation;
      this.openDictation(updatedDictation, selectedType, retryWrongWord);
      return;
    }

    this.dictationService.getById(this.dictation.id)
      .toPromise()
      .then(d => {
        const updatedDictation = this.dictationCard?.prepareStartDictation(d, selectedType) ?? d;
        this.openDictation(updatedDictation, selectedType, retryWrongWord);
      })
      .catch(e => this.showCannotGetDictation(e));
  }

  openDictation(d: Dictation, type: VocabPracticeType, retryWrongWord: boolean) {
    if (this.loader) { this.loader.dismiss(); }
    d.options = {
      ...(d.options || {}),
      practiceType : type,
      retryWrongWord: retryWrongWord,
      vocabPracticeHistories: retryWrongWord ? this.histories : [],
      practiceQuestionKeys: undefined,
    };
    void this.navigationService.retryDictation(d);
  }

  showCannotGetDictation(error) {
    console.warn(`Cannot get dictation: ${JSON.stringify(error)}`);
    if (this.loader) { this.loader.dismiss(); }
    this.ionicComponentService.showToastMessage(this.translateService.instant('Dictation not found'), 'top');
  }

  showOpenMyVocabulary() {
    return this.dictation
      && this.authService.isAuthenticated()
      && (this.dictation.source === Dictations.Source.Select || this.dictation.source === Dictations.Source.Generate);
  }

  showRetryIncorrect(): boolean {
    return this.mark < (this.histories?.length ?? 0);
  }

  get showDictationContent() { return this.dictation?.options?.retryWrongWord; }
  get type() { return VocabPracticeType; }

}

export interface PracticeCompletePageInput {
  dictation: Dictation;
  histories: VocabPracticeHistory[];
  mark?: number;
  fromHistory?: boolean;
  historySaved?: boolean;
  /** @deprecated Legacy fallback; use fromHistory instead. */
  historyStored?: boolean;
}
