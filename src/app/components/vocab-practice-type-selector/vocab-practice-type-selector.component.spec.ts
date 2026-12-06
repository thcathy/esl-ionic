import {ComponentFixture, TestBed, waitForAsync} from '@angular/core/testing';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {UIOptionsService} from '../../services/ui-options.service';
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
    it('names the keyboard choice Type the answer on a word dictation and a sentence dictation', () => {
      fixture.detectChanges();
      const names = Array.from(fixture.nativeElement.querySelectorAll('.type-name'))
        .map((node: HTMLElement) => node.textContent.trim());

      expect(names).toContain('Type the answer');
      expect(names).not.toContain('Spelling');
      expect(names).toContain('Write on paper');
    });

    it('hides Puzzle on a sentence dictation and keeps it on a single word dictation', () => {
      fixture.detectChanges();
      const wordNames = Array.from(fixture.nativeElement.querySelectorAll('.type-name'))
        .map((node: HTMLElement) => node.textContent.trim());
      expect(wordNames).toContain('Puzzle');

      const sentenceFixture = TestBed.createComponent(VocabPracticeTypeSelectorComponent);
      sentenceFixture.componentInstance.isSentenceDictation = true;
      sentenceFixture.detectChanges();
      const sentenceNames = Array.from(sentenceFixture.nativeElement.querySelectorAll('.type-name'))
        .map((node: HTMLElement) => node.textContent.trim());
      expect(sentenceNames).toEqual(['Type the answer', 'Write on paper']);
    });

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

    it('remembers a playback change and restores it next time', async () => {
      const uiOptions = TestBed.inject(UIOptionsService);
      spyOn(uiOptions, 'saveOption').and.resolveTo(null);
      spyOn(uiOptions, 'loadOption').and.callFake((key: string) => Promise.resolve({
        [UIOptionsService.keys.vocabPlaybackAutoPlayNext]: true,
        [UIOptionsService.keys.vocabPlaybackRepeatCount]: 2,
        [UIOptionsService.keys.vocabPlaybackSpeakRate]: 0.5,
        [UIOptionsService.keys.vocabPlaybackPauseSeconds]: 6,
      }[key] ?? null));

      component.setRepeat(2);
      component.changePause(1);

      expect(uiOptions.saveOption).toHaveBeenCalledWith(UIOptionsService.keys.vocabPlaybackRepeatCount, 2);
      expect(uiOptions.saveOption).toHaveBeenCalledWith(UIOptionsService.keys.vocabPlaybackPauseSeconds, 4);

      const next = TestBed.createComponent(VocabPracticeTypeSelectorComponent).componentInstance;
      await next.ngOnInit();
      expect(next.autoPlayNext).toBeTrue();
      expect(next.repeatCount).toBe(2);
      expect(next.speed).toBe(0.5);
      expect(next.pauseSeconds).toBe(6);
    });
  });
});
