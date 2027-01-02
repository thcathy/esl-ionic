import {Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges} from '@angular/core';
import {CharacterPressEvent} from '../character-button/character-button.component';
import {PuzzleControls} from '../../entity/dictation';
import {VocabPracticeService} from '../../services/practice/vocab-practice.service';

export interface PuzzleResult {
  correct: boolean;
  answer: string;
}

@Component({
  selector: 'app-vocab-puzzle',
  templateUrl: './vocab-puzzle.component.html',
  styleUrls: ['./vocab-puzzle.component.scss'],
  standalone: false
})
export class VocabPuzzleComponent implements OnChanges, OnDestroy {
  @Input() word = '';
  @Input() questionIndex = 0;
  @Output() solved = new EventEmitter<void>();
  @Output() completed = new EventEmitter<PuzzleResult>();

  readonly maxChances = 5;
  readonly chanceSlots = Array.from({ length: this.maxChances }, (_, i) => i);
  controls: PuzzleControls | null = null;
  wrongCount = 0;

  private finished = false;
  private completeTimer?: ReturnType<typeof setTimeout>;

  constructor(private vocabPracticeService: VocabPracticeService) { }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['word'] || changes['questionIndex']) {
      this.reset();
    }
  }

  ngOnDestroy(): void {
    this.cancel();
  }

  cancel(): void {
    if (this.completeTimer != null) {
      clearTimeout(this.completeTimer);
      this.completeTimer = undefined;
    }
  }

  get chancesRemaining(): number {
    return Math.max(0, this.maxChances - this.wrongCount);
  }

  get cols(): number {
    const n = this.controls?.buttons?.length ?? 1;
    const maxPerRow = 6;
    if (n <= maxPerRow) { return n; }
    const rows = Math.ceil(n / maxPerRow);
    return Math.ceil(n / rows);
  }

  onCharacterPress(event: CharacterPressEvent): void {
    if (!this.controls || this.finished || this.controls.isComplete()) {
      return;
    }
    if (!event.correct) {
      this.wrongCount++;
      if (this.wrongCount >= this.maxChances) {
        this.finished = true;
        const answer = this.controls.answers.slice(0, this.controls.counter).join('');
        this.completed.emit({ correct: false, answer });
      }
      return;
    }

    this.vocabPracticeService.receiveAnswer(this.controls, event.character);
    if (this.controls.isComplete()) {
      this.controls.answerState = 'correct';
      this.solved.emit();
      this.cancel();
      this.completeTimer = setTimeout(() => {
        this.completeTimer = undefined;
        this.finished = true;
        this.completed.emit({ correct: true, answer: '' });
      }, 3000);
    }
  }

  private reset(): void {
    this.cancel();
    this.wrongCount = 0;
    this.finished = false;
    this.controls = this.word ? this.vocabPracticeService.createPuzzleControls(this.word) : null;
  }
}
