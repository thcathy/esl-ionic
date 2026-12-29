import {Component, OnInit, ViewChild} from '@angular/core';
import {Location} from '@angular/common';
import {Dictation, Dictations} from '../../entity/dictation';
import {MemberScore} from '../../entity/member-score';
import {PracticeHistory} from '../../entity/practice-models';
import {MemberDictationService} from '../../services/dictation/member-dictation.service';
import {PracticeHistoryService} from '../../services/dictation/practice-history.service';
import {RankingService} from '../../services/ranking/ranking.service';
import {ManageVocabHistoryService} from '../../services/member/manage-vocab-history.service';
import {NavigationService} from '../../services/navigation.service';
import {ActivatedRoute} from '@angular/router';
import {NGXLogger} from 'ngx-logger';
import {finalize} from 'rxjs/operators';
import {ModalController} from '@ionic/angular';
import {VocabSelectionComponent} from '../../components/vocab-selection/vocab-selection.component';
import {faCheckCircle, faTimesCircle} from '@fortawesome/free-regular-svg-icons';
import {FFSAuthService} from '../../services/auth.service';
import {UIOptionsService} from '../../services/ui-options.service';
import {resolveVocabPracticeType} from '../../enum/vocab-practice-type.enum';

@Component({
    selector: 'app-member-home',
    templateUrl: './member-home.page.html',
    styleUrls: ['./member-home.page.scss'],
    standalone: false
})
export class MemberHomePage implements OnInit {
  createdDictations = [] as Dictation[];
  createdVocabExercise = [] as Dictation[];
  allTimesScore: MemberScore;
  latestScore = [] as MemberScore[];
  practiceHistories = [] as PracticeHistory[];
  selectedSegment: String;
  @ViewChild('ionSegment', { static: true }) ionSegment;
  loadingAllTimesAndLast6Score = false;
  loadingPracticeHistories = false;
  loadingAllDictations = false;
  loadingVocabHistory = false;
  private scoresLoaded = false;
  private practiceHistoriesLoaded = false;
  private memberDictationsLoaded = false;
  private vocabHistoryLoaded = false;

  faTimesCircle = faTimesCircle;
  faCheckCircle = faCheckCircle;

  constructor(
    public memberDictationService: MemberDictationService,
    public practiceHistoryService: PracticeHistoryService,
    public rankingService: RankingService,
    public manageVocabHistoryService: ManageVocabHistoryService,
    public route: ActivatedRoute,
    public navigationService: NavigationService,
    public location: Location,
    private log: NGXLogger,
    public modalController: ModalController,
    public authService: FFSAuthService,
    private uiOptionsService: UIOptionsService,
  ) { }

  ngOnInit() {
  }

  ionViewDidEnter() {
    this.init();
  }

  async init() {
    this.selectedSegment = this.route.snapshot.queryParamMap?.get('segment') || 'dictation';
    if (!this.authService.requireAuthenticationWithRedirect('/member-home', { segment: this.selectedSegment })) {
      return;
    }

    this.log.info(`${this.selectedSegment}`);
    this.scoresLoaded = false;
    this.practiceHistoriesLoaded = false;
    this.memberDictationsLoaded = false;
    this.vocabHistoryLoaded = false;
    this.ionSegment.value = this.selectedSegment;
    window.history.replaceState({}, '', `/member-home?segment=${this.selectedSegment}`);

    this.loadScores();
    this.loadActiveSegment();
  }

  private loadScores() {
    if (this.scoresLoaded || this.loadingAllTimesAndLast6Score) {
      return;
    }
    this.loadingAllTimesAndLast6Score = true;
    this.rankingService.allTimesAndLast6Score().pipe(
      finalize(() => this.loadingAllTimesAndLast6Score = false),
    ).subscribe({
      next: s => {
        this.scoresLoaded = true;
        this.setScores(s);
      },
      error: e => this.log.error('Failed to load member scores', e),
    });
  }

  private loadActiveSegment() {
    this.loadMemberDictations();
    if (this.selectedSegment === 'vocabulary') {
      this.loadVocabHistory();
    } else {
      this.loadPracticeHistories();
    }
  }

  private loadMemberDictations() {
    if (this.memberDictationsLoaded || this.loadingAllDictations) {
      return;
    }
    this.loadingAllDictations = true;
    this.memberDictationService.getAllDictation().pipe(
      finalize(() => this.loadingAllDictations = false),
    ).subscribe({
      next: dictations => {
        this.memberDictationsLoaded = true;
        this.createdDictations = dictations.filter(d => d.source === Dictations.Source.FillIn);
        this.createdVocabExercise = dictations.filter(d => d.source === Dictations.Source.Select);
      },
      error: e => this.log.error('Failed to load member dictations', e),
    });
  }

  private loadPracticeHistories() {
    if (this.practiceHistoriesLoaded || this.loadingPracticeHistories) {
      return;
    }
    this.loadingPracticeHistories = true;
    this.practiceHistoryService.getAll().pipe(
      finalize(() => this.loadingPracticeHistories = false),
    ).subscribe({
      next: s => {
        this.practiceHistoriesLoaded = true;
        this.practiceHistories = s;
      },
      error: e => this.log.error('Failed to load practice histories', e),
    });
  }

  private loadVocabHistory() {
    if (this.vocabHistoryLoaded || this.loadingVocabHistory) {
      return;
    }
    this.loadingVocabHistory = true;
    this.manageVocabHistoryService.loadFromServer()
      .then(() => {
        this.vocabHistoryLoaded = true;
      })
      .catch(e => this.log.error('Failed to load vocabulary history', e))
      .finally(() => this.loadingVocabHistory = false);
  }

  get learntVocabs() { return this.manageVocabHistoryService.learntVocabs; }
  get answeredBeforeVocabs() { return this.manageVocabHistoryService.answeredBefore; }
  get source() { return Dictations.Source; }

  private setScores(scores: MemberScore[]) {
    this.log.info(`${scores.length} scores is returned`);
    this.allTimesScore = scores.find(s => s.scoreYearMonth > 999999);
    this.latestScore = scores.filter(s => s.scoreYearMonth < 999999)
      .sort( (a, b) => b.scoreYearMonth - a.scoreYearMonth);
  }

  segmentChanged(ev: any) {
    this.selectedSegment = ev.detail.value;
    this.location.go(`/member-home?segment=${ev.detail.value}`);
    this.loadActiveSegment();
  }

  async onVocabHistoryList(value: string) {
    if (value === 'reviewAll') {
      const dictation = this.manageVocabHistoryService.generatePracticeFromAnsweredBefore();
      const savedType = await this.uiOptionsService.loadOption(UIOptionsService.keys.vocabPracticeType);
      dictation.options = {
        practiceType: resolveVocabPracticeType(savedType),
      };
      await this.navigationService.startDictation(dictation);
    } else if (value === 'reviewSelected') {
      this.presentVocabSelectionModal();
    }
  }

  async presentVocabSelectionModal() {
    const modal = await this.modalController.create({
      component: VocabSelectionComponent,
      cssClass: 'vocab-selection-class',
      componentProps: {
        'inputVocab': Array.from(this.answeredBeforeVocabs.values()),
      }
    });
    await modal.present();
    modal.onDidDismiss().then(v => this.presentVocabCard(v.data));
  }

  presentVocabCard(data) {
    if (data !== undefined && data['dictation'] !== undefined) {
      const dictation = data['dictation'] as Dictation;
      this.navigationService.pushOpenDictation(dictation);
    }
  }
}
