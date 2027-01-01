import {Component, EventEmitter, Input, Output} from '@angular/core';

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
export class CharacterButtonComponent {
  @Input() character: string;
  @Input() isCorrect: boolean;
  @Output() characterPress = new EventEmitter<CharacterPressEvent>();

  state = '';

  onClick() {
    if (this.state !== '') {
      return;
    }

    this.state = this.isCorrect ? 'correct' : 'wrong';
    this.characterPress.emit({ character: this.character, correct: this.isCorrect });
    setTimeout(() => this.state = '', this.isCorrect ? CORRECT_RESET_MS : WRONG_RESET_MS);
  }
}
