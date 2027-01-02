import {animate, state, style, transition, trigger} from '@angular/animations';
import {Component, Input, OnChanges, OnInit, SimpleChanges, ViewChild} from '@angular/core';
import {AlertController, ModalController, ToastController} from '@ionic/angular';
import {TranslateService} from '@ngx-translate/core';
import {Dictation, Dictations} from '../../entity/dictation';
import {resolveVocabPracticeType, VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {DictationHelper} from '../../services/dictation/dictation-helper.service';
import {MemberDictationService} from '../../services/dictation/member-dictation.service';
import {ManageVocabHistoryService} from '../../services/member/manage-vocab-history.service';
import {NavigationService} from '../../services/navigation.service';
import {SpeechService} from '../../services/speech.service';
import {UIOptionsService} from '../../services/ui-options.service';
import {FFSAuthService} from '../../services/auth.service';
import {ShareService} from '../../services/share.service';
import {ArticleDictationOptionsComponent} from "../article-dictation-options/article-dictation-options.component";
import {ShareDictationModalComponent} from '../share-dictation-modal/share-dictation-modal.component';
import {VocabPracticeTypeSelectorComponent} from '../vocab-practice-type-selector/vocab-practice-type-selector.component';

@Component({
    selector: 'app-dictation-card',
    templateUrl: 'dictation-card.html',
    styleUrls: ['dictation-card.scss'],
    animations: [
        trigger('recommend', [
            state('highlight', style({ backgroundColor: 'transparent' })),
            transition('normal => highlight', [
                animate('1s ease-out', style({
                    backgroundColor: '#A7C713',
                    color: '#ffffff'
                })),
                animate('1s ease-in', style({ backgroundColor: '#ffffff' }))
            ])
        ])
    ],
    standalone: false
})
export class DictationCardComponent implements OnChanges, OnInit {
  @Input() dictation: Dictation;
  @Input() edit = false;
  @Input() showContent = true;
  @Input() showStartButton = true;
  @Input() showOptions = true;
  @Input() showCopyButton = false;

  @ViewChild('articleDictationOptions') articleDictationOptions: ArticleDictationOptionsComponent;
  @ViewChild(VocabPracticeTypeSelectorComponent) practiceTypeSelector?: VocabPracticeTypeSelectorComponent;

  recommendState = 'normal';
  practiceType: VocabPracticeType = VocabPracticeType.Spell;
  selectedVoiceMode = UIOptionsService.voiceMode.online;
  private rememberedPracticeType: unknown;
  private practiceTypeReady = false;
  private practiceMethodChosen = false;
  constructor(public navService: NavigationService,
              public dictationHelper: DictationHelper,
              public manageVocabHistoryService: ManageVocabHistoryService,
              public memberDictationService: MemberDictationService,
              public uiOptionsService: UIOptionsService,
              public translate: TranslateService,
              public alertController: AlertController,
              public toastController: ToastController,
              public authService: FFSAuthService,
              private speechService: SpeechService,
              private modalController: ModalController,
              private readonly shareService: ShareService) {}

  get sourceType() { return Dictations.Source; }
  get vocabPracticeType() { return VocabPracticeType; }
  get memberVocabularies() { return (this.dictation?.vocabs ?? []).map(v => v.word).map(w => this.manageVocabHistoryService.findMemberVocabulary(w)); }

  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['dictation'];
    if (!change) {
      return;
    }
    if (change.previousValue != null && change.previousValue.id !== change.currentValue?.id) {
      this.practiceMethodChosen = false;
    }
    if (this.practiceTypeReady) {
      this.applyPracticeType();
    }
  }

  async ngOnInit() {
    const [savedVoiceMode, savedPracticeType] = await Promise.all([
      this.uiOptionsService.loadOption(UIOptionsService.keys.ttsVoiceMode),
      this.uiOptionsService.loadOption(UIOptionsService.keys.vocabPracticeType),
    ]);
    this.selectedVoiceMode = this.resolveVoiceMode(savedVoiceMode);
    this.rememberedPracticeType = savedPracticeType;
    this.practiceTypeReady = true;
    this.applyPracticeType();
  }

  onPracticeTypeChange(type: VocabPracticeType) {
    this.practiceType = type;
    this.rememberedPracticeType = type;
    this.practiceMethodChosen = true;
  }

  private applyPracticeType() {
    if (!this.dictation) {
      return;
    }
    this.practiceType = resolveVocabPracticeType(
      this.dictation.options?.practiceType || this.rememberedPracticeType,
      this.dictationHelper.isSentenceDictation(this.dictation),
    );
  }

  highlightRecommend() {
    this.recommendState = 'highlight';
  }

  recommendAnimationDone(_event): void {
    this.recommendState = 'normal';
  }

  async confirmDeleteDictation() {
    const alert = await this.alertController.create({
      header: `${this.translate.instant('Confirm')}!`,
      message: `${this.translate.instant('Delete this exercise')}?`,
      buttons: [
        {
          text: this.translate.instant('Cancel'),
          role: 'cancel'
        },
        {
          text: this.translate.instant('OK'),
          handler: this.deleteDictation,
          cssClass: 'leave-button'
        }
      ]
    });

    await alert.present();
  }

  openSearchByIdPopup() {
    this.presentAlert(`${this.translate.instant('You can use the ID number to search this dictation')}`, null);
  }

  deleteDictation = () => {
    this.memberDictationService.deleteDictation(this.dictation.id)
      .subscribe(this.afterDelete, this.failDelete);
  }

  afterDelete = (d) => {
    console.log(`deleted dictation id: ${d.id}`);
    this.presentToast(this.translate.instant('DeletedDictation', {title: d.title}));
    if (d.source === Dictations.Source.Select) {
      this.navService.openMemberHome('vocabulary');
    } else {
      this.navService.openMemberHome('dictation');
    }
  }

  async presentToast(message: string) {
    const toast = await this.toastController.create({
      message: message,
      duration: 3000,
      position: 'top'
    });
    toast.present();
  }

  failDelete = (err) => {
    console.warn(`Cannot delete exercise: ${err}`);
    this.presentAlert(`${this.translate.instant('Error')}!`, this.translate.instant('Fail to delete exercise'));
  }

  async presentAlert(header: string, message: string) {
    const alert = await this.alertController.create({
      header: header,
      message: message,
      buttons: [this.translate.instant('OK')]
    });
    await alert.present();
  }

  canShareDictation(): boolean {
    return this.dictation?.source === Dictations.Source.FillIn
      && this.shareService.dictationShareUrl(this.dictation) != null;
  }

  async shareDictation() {
    if (!this.canShareDictation()) {
      return;
    }
    const modal = await this.modalController.create({
      component: ShareDictationModalComponent,
      cssClass: 'share-dictation-modal',
      componentProps: {dictation: this.dictation},
    });
    await modal.present();
  }

  copyDictation() {
    if (!this.authService.isAuthenticated()) {
      this.presentToast(this.translate.instant('Please log in first to copy this dictation.'));
      return;
    }
    this.navService.copyDictation(this.dictation);
  }

  startArticleDictation(): void {
    void this.speechService.ensureVoiceLoaded();
    const updated = this.prepareStartDictation(this.dictation, this.practiceType);
    updated.options.practiceQuestionKeys = undefined;
    updated.options.retryWrongWord = false;
    updated.options.vocabPracticeHistories = [];
    this.navService.startDictation(updated);
  }

  startVocabDictation(type: VocabPracticeType): void {
    void this.speechService.ensureVoiceLoaded();
    const updated = this.prepareStartDictation(this.dictation, type);
    updated.options.practiceQuestionKeys = undefined;
    updated.options.retryWrongWord = false;
    updated.options.vocabPracticeHistories = [];
    this.navService.startDictation(updated);
  }

  onVoiceModeChange(mode: string) {
    this.selectedVoiceMode = this.resolveVoiceMode(mode);
    void this.uiOptionsService
      .saveOption(UIOptionsService.keys.ttsVoiceMode, this.selectedVoiceMode)
      .then(() => this.speechService.ensureVoiceModeLoaded());
  }

  getSelectedPracticeType(): VocabPracticeType {
    return resolveVocabPracticeType(this.practiceType);
  }

  prepareStartDictation(dictation: Dictation, practiceType?: VocabPracticeType): Dictation {
    const isSentenceDictation = this.dictationHelper.isSentenceDictation(dictation);
    const chosenType = practiceType ?? this.practiceType;
    const resolvedType = resolveVocabPracticeType(chosenType, isSentenceDictation);
    const rememberedOrChosenPuzzle = resolveVocabPracticeType(this.rememberedPracticeType) === VocabPracticeType.Puzzle
      || resolveVocabPracticeType(chosenType) === VocabPracticeType.Puzzle;
    const keepRememberedPuzzle = isSentenceDictation
      && !this.practiceMethodChosen
      && rememberedOrChosenPuzzle
      && resolvedType === VocabPracticeType.Spell;
    this.practiceType = resolvedType;
    this.persistStartOptions(resolvedType, keepRememberedPuzzle);

    dictation.options = {
      ...(dictation.options || {}),
      practiceType: resolvedType,
      voiceMode: this.selectedVoiceMode,
    };

    if (isSentenceDictation && this.articleDictationOptions) {
      if (resolvedType !== VocabPracticeType.Paper && this.articleDictationOptions.caseSensitive) {
        dictation.options.caseSensitiveSentence = this.articleDictationOptions.caseSensitive.checked;
      }
      if (resolvedType !== VocabPracticeType.Paper && this.articleDictationOptions.checkPunctuation) {
        dictation.options.checkPunctuation = this.articleDictationOptions.checkPunctuation.checked;
      }
      if (this.articleDictationOptions.speakPunctuation) {
        dictation.options.speakPunctuation = this.articleDictationOptions.speakPunctuation.checked;
      }
    }
    if (this.practiceTypeSelector) {
      this.practiceTypeSelector.selectedType = resolvedType;
      this.practiceTypeSelector.applyPaperPlayback(dictation.options);
    }
    return dictation;
  }

  private persistStartOptions(practiceType: VocabPracticeType, keepRememberedPuzzle: boolean) {
    this.uiOptionsService.saveOption(UIOptionsService.keys.ttsVoiceMode, this.selectedVoiceMode);
    if (practiceType && !keepRememberedPuzzle) {
      this.uiOptionsService.saveOption(UIOptionsService.keys.vocabPracticeType, practiceType);
    }
  }

  private resolveVoiceMode(mode: string): string {
    return mode === UIOptionsService.voiceMode.local
      ? UIOptionsService.voiceMode.local
      : UIOptionsService.voiceMode.online;
  }

}
