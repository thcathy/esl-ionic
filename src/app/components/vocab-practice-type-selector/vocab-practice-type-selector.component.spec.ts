import {ComponentFixture, TestBed, waitForAsync} from '@angular/core/testing';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {VocabPracticeTypeSelectorComponent} from './vocab-practice-type-selector.component';

describe('VocabPracticeTypeSelectorComponent', () => {
  let component: VocabPracticeTypeSelectorComponent;
  let fixture: ComponentFixture<VocabPracticeTypeSelectorComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [SharedTestModule.forRoot()],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(VocabPracticeTypeSelectorComponent);
    component = fixture.componentInstance;
  });

  describe('practice type', () => {
    it('keeps Write on paper when the selection changes', () => {
      fixture.detectChanges();
      spyOn(component.selectedTypeChange, 'emit');

      component.onSelectedTypeChange(VocabPracticeType.Paper);

      expect(component.selectedType).toBe(VocabPracticeType.Paper);
      expect(component.selectedTypeChange.emit).toHaveBeenCalledWith(VocabPracticeType.Paper);
    });
  });

  describe('playback', () => {
    it('copies playback settings only while Write on paper is selected', () => {
      const options: { autoPlayNext?: boolean; repeatCount?: number; speakRate?: number; pauseSeconds?: number } = {};
      component.selectedType = VocabPracticeType.Spell;
      component.autoPlayNext = true;
      component.applyPaperPlayback(options);
      expect(options.autoPlayNext).toBeFalse();

      component.selectedType = VocabPracticeType.Paper;
      component.repeatCount = 3;
      component.speed = 0.4;
      component.pauseSeconds = 8;
      component.applyPaperPlayback(options);

      expect(options.autoPlayNext).toBeTrue();
      expect(options.repeatCount).toBe(3);
      expect(options.speakRate).toBe(0.4);
      expect(options.pauseSeconds).toBe(8);
    });

    it('opens with the saved playback values and keeps a later change', () => {
      component.playbackSource = { autoPlayNext: true, repeatCount: 3, speakRate: 0.4, pauseSeconds: 8 };
      expect(component.autoPlayNext).toBeTrue();
      expect(component.repeatCount).toBe(3);
      expect(component.speed).toBe(0.4);
      expect(component.pauseSeconds).toBe(8);

      component.setRepeat(1);
      component.playbackSource = { autoPlayNext: true, repeatCount: 3, speakRate: 0.4, pauseSeconds: 8 };
      expect(component.repeatCount).toBe(1);
    });
  });
});
