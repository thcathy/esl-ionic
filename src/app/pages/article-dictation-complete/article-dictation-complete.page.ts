import {Component, OnInit, ViewChild} from '@angular/core';
import {Dictation, Dictations} from "../../entity/dictation";
import {VocabPracticeType} from "../../enum/vocab-practice-type.enum";
import {SentenceHistory} from "../../entity/sentence-history";
import {DictationHelper} from "../../services/dictation/dictation-helper.service";
import {DictationService} from "../../services/dictation/dictation.service";
import {DictationProgressService} from "../../services/dictation/dictation-progress.service";
import {NavigationService} from "../../services/navigation.service";
import {TranslateService} from "@ngx-translate/core";
import {IonicComponentService} from "../../services/ionic-component.service";
import {StorageService} from '../../services/storage.service';
import {FFSAuthService} from '../../services/auth.service';
import {DictationCardComponent} from '../../components/dictation-card/dictation-card';
import {InAppReviewService} from '../../services/in-app-review.service';
import {SpeechService} from '../../services/speech.service';
import {EditDictationPageMode} from '../edit-dictation/edit-dictation-page-enum';
import {NGXLogger} from 'ngx-logger';

@Component({
    selector: 'app-article-dictation-complete',
    templateUrl: './article-dictation-complete.page.html',
    styleUrls: ['./article-dictation-complete.page.scss'],
    standalone: false
})
export class ArticleDictationCompletePage implements OnInit {
  @ViewChild('dictationCard') dictationCard: DictationCardComponent;

  dictation: Dictation;
  histories: SentenceHistory[];
  totalWrong: number;
  totalCorrect: number;
  recommended: boolean;
  fromHistory = false;
  historySaved = false;
  savingHistory = false;
  loader;

  constructor(
    public dictationService: DictationService,
    public dictationProgressService: DictationProgressService,
    public navigationService: NavigationService,
    public translate: TranslateService,
    public translateService: TranslateService,
    public ionicComponentService: IonicComponentService,
    public storage: StorageService,
    public authService: FFSAuthService,
    private inAppReview: InAppReviewService,
    private speechService: SpeechService,
    private dictationHelper: DictationHelper,
    private log: NGXLogger,
  ) { }

  ngOnInit() {}

  ionViewDidEnter() {
    this.init();
  }

  async init() {
    await this.getInputParameters();
    this.calculateCorrect(this.histories);
    if (
      !this.fromHistory
      && !this.historySaved
      && !this.savingHistory
      && this.histories?.length > 0
    ) {
      const practiceType = this.dictation?.options?.practiceType ?? VocabPracticeType.Spell;
      this.savingHistory = true;
      this.dictationProgressService.saveArticleProgress(this.dictation, practiceType, this.totalCorrect, this.histories)
        .subscribe({
          next: result => {
            this.dictation = result.dictation;
            this.historySaved = true;
            this.savingHistory = false;
            void this.storage.set(NavigationService.storageKeys.dictation, result.dictation);
            void this.storage.set(NavigationService.storageKeys.historySaved, true);
          },
          error: e => {
            this.savingHistory = false;
            this.log.error('Failed to save sentence dictation history', e);
            this.ionicComponentService.showToastMessage(
              this.translateService.instant('Fail to save practice history'),
              'top',
            );
          },
        });
    }
    this.inAppReview.considerReview();
  }

  async getInputParameters() {
    this.dictation = await this.storage.get(NavigationService.storageKeys.dictation);
    this.histories = await this.storage.get(NavigationService.storageKeys.histories);
    const fromHistory = await this.storage.get(NavigationService.storageKeys.fromHistory);
    if (fromHistory !== undefined && fromHistory !== null) {
      this.fromHistory = fromHistory === true;
    } else {
      this.fromHistory = (await this.storage.get(NavigationService.storageKeys.historyStored)) === true;
    }
    this.historySaved = (await this.storage.get(NavigationService.storageKeys.historySaved)) === true;
  }

  private calculateCorrect(histories: SentenceHistory[]) {
    const sumAccumulator = (acc, val) => acc + val;
    const wrongs = (h) => h.isCorrect.filter((s)=>!s).length;
    const corrects = (h) => h.isCorrect.filter(Boolean).length;

    this.totalCorrect = histories.map(corrects).reduce(sumAccumulator);
    this.totalWrong = histories.map(wrongs).reduce(sumAccumulator);
  }

  recommend() {
    this.dictationService.recommend(this.dictation.id).subscribe(d => {
      this.dictation = d;
      this.recommended = true;
      this.dictationCard.highlightRecommend();
    })
  }

  recommendBtnText(): string {
    return this.translate.instant(this.recommended ? 'Recommended' : 'Recommend');
  }

  async retryWithOptions() {
    void this.speechService.ensureVoiceLoaded();
    const start = (d: Dictation) => {
      const updated = this.dictationCard?.prepareStartDictation(d) ?? d;
      this.openDictation(updated);
    };

    if (this.dictationService.isInstantDictation(this.dictation)) {
      start(this.dictation);
      return;
    }

    this.loader = await this.ionicComponentService.showLoading();
    this.dictationService.getById(this.dictation.id)
      .subscribe(
        d => start(d),
        e => this.showCannotGetDictation(e)
      );
  }

  openDictation(d: Dictation) {
    if (this.loader) this.loader.dismiss();
    if (d?.options) {
      d.options.practiceQuestionKeys = undefined;
    }
    void this.navigationService.retryDictation(d);
  }

  showCannotGetDictation(error) {
    console.warn(`Cannot get dictation: ${JSON.stringify(error)}`);
    if (this.loader) this.loader.dismiss();
    this.ionicComponentService.showToastMessage(this.translateService.instant('Dictation not found'), 'top');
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

}
