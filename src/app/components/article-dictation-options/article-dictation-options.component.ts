import {AfterViewChecked, AfterViewInit, Component, Input, OnChanges, SimpleChanges, ViewChild} from '@angular/core';
import {IonToggle} from '@ionic/angular';
import {UIOptionsService} from '../../services/ui-options.service';

@Component({
    selector: 'app-article-dictation-options',
    templateUrl: './article-dictation-options.component.html',
    styleUrls: ['./article-dictation-options.component.scss'],
    standalone: false
})
export class ArticleDictationOptionsComponent implements AfterViewInit, AfterViewChecked, OnChanges {
  @Input() hideAnswerChecks = false;
  @ViewChild('caseSensitive') caseSensitive: IonToggle;
  @ViewChild('checkPunctuation') checkPunctuation: IonToggle;
  @ViewChild('speakPunctuation') speakPunctuation: IonToggle;

  caseSensitiveKey = 'ArticleDictationOptionsComponent.caseSensitive';
  checkPunctuationKey = 'ArticleDictationOptionsComponent.checkPunctuationKey';
  speakPunctuationKey = 'ArticleDictationOptionsComponent.speakPunctuationKey';
  private answerChecksLoaded = false;
  private answerChecksApplied = false;
  private caseSensitiveChecked = false;
  private checkPunctuationChecked = false;

  constructor(public uiOptionsService: UIOptionsService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['hideAnswerChecks']?.currentValue === true) {
      this.answerChecksApplied = false;
    }
  }

  async ngAfterViewInit(): Promise<void> {
    const [caseSensitive, checkPunctuation, speakPunctuation] = await Promise.all([
      this.uiOptionsService.loadOption(this.caseSensitiveKey),
      this.uiOptionsService.loadOption(this.checkPunctuationKey),
      this.uiOptionsService.loadOption(this.speakPunctuationKey),
    ]);
    this.caseSensitiveChecked = this.toBoolean(caseSensitive);
    this.checkPunctuationChecked = this.toBoolean(checkPunctuation);
    this.answerChecksLoaded = true;
    if (this.speakPunctuation) {
      this.speakPunctuation.checked = this.toBoolean(speakPunctuation);
    }
    this.applyAnswerChecks();
  }

  ngAfterViewChecked(): void {
    this.applyAnswerChecks();
  }

  private applyAnswerChecks(): void {
    if (!this.answerChecksLoaded || this.hideAnswerChecks || this.answerChecksApplied) {
      return;
    }
    if (!this.caseSensitive || !this.checkPunctuation) {
      return;
    }
    this.caseSensitive.checked = this.caseSensitiveChecked;
    this.checkPunctuation.checked = this.checkPunctuationChecked;
    this.answerChecksApplied = true;
  }

  optionChanged(event: { detail?: { checked?: boolean } }, key: string): void {
    if (event?.detail?.checked !== undefined) {
      void this.uiOptionsService.saveOption(key, event.detail.checked === true);
    }
  }

  private toBoolean(value: unknown): boolean {
    return value === true || value === 'true' || value === 1 || value === '1';
  }
}
