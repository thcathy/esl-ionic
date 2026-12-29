import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, TestBed, waitForAsync} from '@angular/core/testing';

import {SharedTestModule} from '../../../testing/shared-test.module';
import {Dictation} from '../../entity/dictation';
import {PracticeHistory} from '../../entity/practice-models';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {DictationService} from '../../services/dictation/dictation.service';
import {NavigationService} from '../../services/navigation.service';
import {MemberPracticeHistoryListComponent} from './member-practice-history-list';

function buildHistory(
  id: string,
  title: string,
  overrides: Partial<PracticeHistory> = {},
  options: { practiceType?: VocabPracticeType; article?: string; mark?: number } = {},
): PracticeHistory {
  const dictation: Dictation = {
    id: Number(id),
    title,
    article: options.article ?? '',
    options: options.practiceType ? { practiceType: options.practiceType } : {},
  };
  return {
    id,
    createdDate: new Date('2026-12-28T10:35:00Z'),
    member: null,
    correct: overrides.correct ?? 8,
    wrong: overrides.wrong ?? 2,
    eslPracticeType: overrides.eslPracticeType ?? (options.article ? 'SentenceDictation' : 'VocabDictation'),
    dictationId: dictation.id,
    historyJSON: overrides.historyJSON !== undefined
      ? overrides.historyJSON
      : JSON.stringify({ dictation, mark: options.mark ?? 8, histories: [] }),
  };
}

describe('MemberPracticeHistoryListComponent', () => {
  let component: MemberPracticeHistoryListComponent;
  let fixture: ComponentFixture<MemberPracticeHistoryListComponent>;
  let navigationService: jasmine.SpyObj<NavigationService>;
  let dictationService: jasmine.SpyObj<DictationService>;

  beforeEach(waitForAsync(() => {
    dictationService = jasmine.createSpyObj('DictationService', ['isSentenceDictation']);
    dictationService.isSentenceDictation.and.callFake((d: Dictation) => !!d?.article);

    TestBed.configureTestingModule({
      imports: [SharedTestModule.forRoot()],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: DictationService, useValue: dictationService },
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(MemberPracticeHistoryListComponent);
    component = fixture.componentInstance;
    navigationService = TestBed.inject(NavigationService) as jasmine.SpyObj<NavigationService>;
    fixture.detectChanges();
  });

  function setHistories(histories: PracticeHistory[]): void {
    fixture.componentRef.setInput('histories', histories);
    fixture.detectChanges();
  }

  it('parses historyJSON once per input change rather than on every change-detection cycle', () => {
    const parseSpy = spyOn(JSON, 'parse').and.callThrough();
    const histories = [
      buildHistory('1', 'Unit 1'),
      buildHistory('2', 'Unit 2'),
    ];

    setHistories(histories);
    expect(parseSpy).toHaveBeenCalledTimes(2);

    fixture.detectChanges();
    fixture.detectChanges();
    expect(parseSpy).toHaveBeenCalledTimes(2);

    component.openHistory(component.historyItems[0]);
    expect(parseSpy).toHaveBeenCalledTimes(2);
    expect(navigationService.practiceComplete).toHaveBeenCalledWith(jasmine.objectContaining({
      fromHistory: true,
    }));
  });

  it('renders an empty state when not loading and histories is empty', () => {
    component.loading = false;
    setHistories([]);

    const emptyEl = fixture.nativeElement.querySelector('.empty-state');
    expect(emptyEl).not.toBeNull();
    expect(emptyEl.textContent.trim()).toBe('No record');
  });

  it('paginates histories with 10 items per page', () => {
    const histories = Array.from({ length: 12 }, (_, idx) => buildHistory(String(idx + 1), `List ${idx + 1}`));
    setHistories(histories);

    expect(component.visibleHistoryItems.length).toBe(10);
    expect(component.visibleHistoryItems[0].dictationTitle).toBe('List 1');
    expect(component.hasPreviousPage).toBeFalse();
    expect(component.hasNextPage).toBeTrue();

    component.nextPage();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(component.visibleHistoryItems.length).toBe(2);
    expect(component.visibleHistoryItems[0].dictationTitle).toBe('List 11');
    expect(component.hasPreviousPage).toBeTrue();
    expect(component.hasNextPage).toBeFalse();

    component.previousPage();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(component.visibleHistoryItems.length).toBe(10);
    expect(component.visibleHistoryItems[0].dictationTitle).toBe('List 1');
  });

  it('renders full timestamp, type badge, and practice mode badge', () => {
    const localDate = new Date(2026, 11, 28, 10, 35, 0);
    const histories = [
      { ...buildHistory('1', 'Paper Vocab', {}, { practiceType: VocabPracticeType.Paper }), createdDate: localDate },
      { ...buildHistory('2', 'Sentence Passage', {}, { practiceType: VocabPracticeType.Spell, article: 'Hello world.' }), createdDate: localDate },
    ];
    setHistories(histories);

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('2026-12-28 10:35');
    expect(text).toContain('Word');
    expect(text).toContain('Write on paper');
    expect(text).toContain('Sentence');
    expect(text).toContain('Type the answer');
  });

  it('handles corrupt historyJSON gracefully without throwing', () => {
    const histories = [
      buildHistory('1', 'Broken', { historyJSON: '{not-valid-json' }),
    ];

    expect(() => setHistories(histories)).not.toThrow();
    expect(component.historyItems[0].dictationTitle).toBe('');
    expect(component.historyItems[0].historyDetail).toBeNull();

    const detailButton: HTMLButtonElement = fixture.nativeElement.querySelector('ion-item ion-button');
    expect(detailButton.disabled).toBeTrue();

    component.openHistory(component.historyItems[0]);
    expect(navigationService.practiceComplete).not.toHaveBeenCalled();
    expect(navigationService.articleDictationComplete).not.toHaveBeenCalled();
  });
});
