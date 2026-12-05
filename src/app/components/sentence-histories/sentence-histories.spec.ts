import {ComponentFixture, TestBed, waitForAsync} from '@angular/core/testing';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {SentenceHistoriesComponent} from './sentence-histories';

describe('SentenceHistoriesComponent', () => {
  let component: SentenceHistoriesComponent;
  let fixture: ComponentFixture<SentenceHistoriesComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [SharedTestModule.forRoot()],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(SentenceHistoriesComponent);
    component = fixture.componentInstance;
    component.showCard = false;
  });

  describe('typed answer', () => {
    it('hides the typed-answer line when the answer is empty and shows a typed answer', () => {
      component.histories = [
        { question: 'I go.', answer: '', questionSegments: ['I', 'go'], isCorrect: [true, true] },
        { question: 'She runs.', answer: 'She run', questionSegments: ['She', 'runs'], isCorrect: [true, false] },
      ];
      fixture.detectChanges();

      const answers = Array.from(fixture.nativeElement.querySelectorAll('ion-label'))
        .map((label: HTMLElement) => label.querySelectorAll('p').length);

      expect(answers).toEqual([1, 2]);
      expect(fixture.nativeElement.textContent).toContain('She run');
      expect(fixture.nativeElement.textContent).not.toContain('I go.  ');
    });
  });
});
