import {Component, EventEmitter, Input, OnDestroy, Output} from '@angular/core';

const WRONG_RESET_MS = 200;
const CORRECT_RESET_MS = 400;

export interface CharacterPressEvent {
  character: string;
  correct: boolean;
}

@Component({
    selector: 'app-character-button',
    templateUrl: './character-button.component.html',
    styleUrls: ['./character-button.component.scss'],
    standalone: false
})
export class CharacterButtonComponent implements OnDestroy {
  @Input() character: string;
  @Input() isCorrect: boolean;
  @Output() characterPress = new EventEmitter<CharacterPressEvent>();

  state = '';
  private resetTimer?: ReturnType<typeof setTimeout>;

  onClick() {
    if (this.state !== '') {
      return;
    }

    const correct = this.isCorrect;
    this.state = correct ? 'correct' : 'wrong';
    this.characterPress.emit({ character: this.character, correct });
    this.resetTimer = setTimeout(() => {
      this.state = '';
      this.resetTimer = undefined;
    }, correct ? CORRECT_RESET_MS : WRONG_RESET_MS);
  }

  ngOnDestroy() {
    if (this.resetTimer != null) {
      clearTimeout(this.resetTimer);
      this.resetTimer = undefined;
    }
  }
}
