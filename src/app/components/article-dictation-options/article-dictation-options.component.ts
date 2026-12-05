import {AfterViewInit, Component, Input, ViewChild} from '@angular/core';
import {IonToggle} from '@ionic/angular';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {UIOptionsService} from '../../services/ui-options.service';

@Component({
    selector: 'app-article-dictation-options',
    templateUrl: './article-dictation-options.component.html',
    styleUrls: ['./article-dictation-options.component.scss'],
    standalone: false
})
export class ArticleDictationOptionsComponent implements AfterViewInit {
  @Input() practiceType: VocabPracticeType = VocabPracticeType.Spell;
  @ViewChild('caseSensitive') caseSensitive: IonToggle;
  @ViewChild('checkPunctuation') checkPunctuation: IonToggle;
  @ViewChild('speakPunctuation') speakPunctuation: IonToggle;

  caseSensitiveKey = 'ArticleDictationOptionsComponent.caseSensitive';
  checkPunctuationKey = 'ArticleDictationOptionsComponent.checkPunctuationKey';
  speakPunctuationKey = 'ArticleDictationOptionsComponent.speakPunctuationKey';
  caseSensitiveChecked = false;
  checkPunctuationChecked = false;

  constructor(public uiOptionsService: UIOptionsService) {}

  get hideCheckAnswerOptions(): boolean {
    return this.practiceType === VocabPracticeType.Paper;
  }

  async ngAfterViewInit(): Promise<void> {
    const [caseSensitive, checkPunctuation, speakPunctuation] = await Promise.all([
      this.uiOptionsService.loadOption(this.caseSensitiveKey),
      this.uiOptionsService.loadOption(this.checkPunctuationKey),
      this.uiOptionsService.loadOption(this.speakPunctuationKey),
    ]);
    this.caseSensitiveChecked = this.toBoolean(caseSensitive);
    this.checkPunctuationChecked = this.toBoolean(checkPunctuation);
    if (this.speakPunctuation) {
      this.speakPunctuation.checked = this.toBoolean(speakPunctuation);
    }
  }

  optionChanged(event: { detail?: { checked?: boolean } }, key: string): void {
    if (event?.detail?.checked === undefined) {
      return;
    }
    const checked = event.detail.checked === true;
    if (key === this.caseSensitiveKey) {
      if (checked === this.caseSensitiveChecked) {
        return;
      }
      this.caseSensitiveChecked = checked;
    } else if (key === this.checkPunctuationKey) {
      if (checked === this.checkPunctuationChecked) {
        return;
      }
      this.checkPunctuationChecked = checked;
    }
    void this.uiOptionsService.saveOption(key, checked);
  }

  private toBoolean(value: unknown): boolean {
    return value === true || value === 'true' || value === 1 || value === '1';
  }
}
