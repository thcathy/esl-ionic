import {CUSTOM_ELEMENTS_SCHEMA, SimpleChange} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick, waitForAsync} from '@angular/core/testing';

import {PuzzleResult, VocabPuzzleComponent} from './vocab-puzzle.component';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {VocabPracticeServiceSpy} from '../../../testing/mocks-ionic';
import {VocabPracticeService} from '../../services/practice/vocab-practice.service';

describe('VocabPuzzleComponent', () => {
  let component: VocabPuzzleComponent;
  let fixture: ComponentFixture<VocabPuzzleComponent>;
  let vocabPractice: jasmine.SpyObj<VocabPracticeService>;

  function buildControls(word: string, filled = 0) {
    const chars = word.split('');
    const answers = chars.map((c, idx) => (idx < filled ? c : '?'));
    return {
      word,
      answers,
      buttons: chars,
      buttonCorrects: chars.map((_, idx) => idx === filled),
      counter: filled,
      answerState: '',
      isComplete() { return this.counter >= this.word.length; },
    };
  }

  beforeEach(waitForAsync(() => {
    vocabPractice = VocabPracticeServiceSpy();
    vocabPractice.createPuzzleControls = jasmine.createSpy('createPuzzleControls')
      .and.callFake((word: string) => buildControls(word, 0) as any);
    vocabPractice.receiveAnswer = jasmine.createSpy('receiveAnswer')
      .and.callFake((controls: any, answer: string) => {
        if (controls.isComplete()) { return; }
        controls.answers[controls.counter] = answer;
        controls.counter++;
      });

    TestBed.configureTestingModule({
      declarations: [VocabPuzzleComponent],
      imports: [SharedTestModule.forRoot()],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: VocabPracticeService, useValue: vocabPractice },
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(VocabPuzzleComponent);
    component = fixture.componentInstance;
    component.word = 'cat';
    component.questionIndex = 0;
    component.ngOnChanges({
      word: new SimpleChange(undefined, 'cat', true),
      questionIndex: new SimpleChange(undefined, 0, true),
    });
  });

  it('emits solved immediately and completed after 3000ms when solved with fewer than 5 wrong taps', fakeAsync(() => {
    const solvedSpy = spyOn(component.solved, 'emit');
    const completedSpy = spyOn(component.completed, 'emit');

    for (let i = 0; i < 4; i++) {
      component.onCharacterPress({ character: 'x', correct: false });
    }
    expect(component.wrongCount).toBe(4);
    expect(component.chancesRemaining).toBe(1);
    expect(solvedSpy).not.toHaveBeenCalled();
    expect(completedSpy).not.toHaveBeenCalled();

    component.onCharacterPress({ character: 'c', correct: true });
    component.onCharacterPress({ character: 'a', correct: true });
    component.onCharacterPress({ character: 't', correct: true });

    expect(component.controls?.answerState).toBe('correct');
    expect(solvedSpy).toHaveBeenCalledTimes(1);
    expect(completedSpy).not.toHaveBeenCalled();

    tick(2999);
    expect(completedSpy).not.toHaveBeenCalled();

    tick(1);
    expect(completedSpy).toHaveBeenCalledOnceWith({ correct: true, answer: '' } as PuzzleResult);
  }));

  it('emits completed with partial answer immediately on the 5th wrong tap and guards duplicate emits', () => {
    const completedSpy = spyOn(component.completed, 'emit');

    component.onCharacterPress({ character: 'c', correct: true });
    for (let i = 0; i < 4; i++) {
      component.onCharacterPress({ character: 'x', correct: false });
    }
    expect(component.chancesRemaining).toBe(1);
    expect(completedSpy).not.toHaveBeenCalled();

    component.onCharacterPress({ character: 'z', correct: false });
    component.onCharacterPress({ character: 'q', correct: false });

    expect(completedSpy).toHaveBeenCalledOnceWith({ correct: false, answer: 'c' } as PuzzleResult);
  });

  it('ignores wrong taps during the 3000ms post-complete delay', fakeAsync(() => {
    const completedSpy = spyOn(component.completed, 'emit');

    component.onCharacterPress({ character: 'c', correct: true });
    component.onCharacterPress({ character: 'a', correct: true });
    component.onCharacterPress({ character: 't', correct: true });

    for (let i = 0; i < 6; i++) {
      component.onCharacterPress({ character: 'x', correct: false });
    }
    expect(component.wrongCount).toBe(0);
    expect(completedSpy).not.toHaveBeenCalled();

    tick(3000);
    expect(completedSpy).toHaveBeenCalledOnceWith({ correct: true, answer: '' } as PuzzleResult);
  }));

  it('cancels the pending post-complete timer on cancel() and ngOnDestroy()', fakeAsync(() => {
    const completedSpy = spyOn(component.completed, 'emit');

    component.onCharacterPress({ character: 'c', correct: true });
    component.onCharacterPress({ character: 'a', correct: true });
    component.onCharacterPress({ character: 't', correct: true });
    component.cancel();
    tick(3000);
    expect(completedSpy).not.toHaveBeenCalled();

    component.ngOnChanges({ word: new SimpleChange('cat', 'dog', false) });
    component.onCharacterPress({ character: 'd', correct: true });
    component.onCharacterPress({ character: 'o', correct: true });
    component.onCharacterPress({ character: 'g', correct: true });
    component.ngOnDestroy();
    tick(3000);
    expect(completedSpy).not.toHaveBeenCalled();
  }));

  it('resets wrongCount, finished flag, and controls when word or questionIndex changes', () => {
    const completedSpy = spyOn(component.completed, 'emit');
    for (let i = 0; i < 5; i++) {
      component.onCharacterPress({ character: 'x', correct: false });
    }
    expect(component.wrongCount).toBe(5);
    expect(completedSpy).toHaveBeenCalledTimes(1);

    component.questionIndex = 1;
    component.ngOnChanges({
      questionIndex: new SimpleChange(0, 1, false),
    });

    expect(component.wrongCount).toBe(0);
    expect(component.chancesRemaining).toBe(5);
    expect(vocabPractice.createPuzzleControls).toHaveBeenCalledTimes(2);

    component.onCharacterPress({ character: 'x', correct: false });
    expect(component.wrongCount).toBe(1);
    expect(completedSpy).toHaveBeenCalledTimes(1);
  });
});
