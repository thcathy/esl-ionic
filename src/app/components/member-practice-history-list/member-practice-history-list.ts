import {Component, Input, OnChanges, SimpleChanges} from '@angular/core';
import {PracticeHistory} from '../../entity/practice-models';
import {resolveVocabPracticeType, VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {ValidationUtils} from '../../utils/validation-utils';
import {NavigationService} from '../../services/navigation.service';
import {DictationService} from '../../services/dictation/dictation.service';
import {Router} from '@angular/router';

export interface PracticeHistoryItem {
  id: string;
  dictationTitle: string;
  createdDate: Date;
  correct: number;
  wrong: number;
  correctPercent: number;
  wrongPercent: number;
  practiceMode: VocabPracticeType;
  exerciseType: 'Vocab' | 'Sentence';
  historyDetail: any | null;
}

@Component({
    selector: 'member-practice-history-list',
    templateUrl: 'member-practice-history-list.html',
    styleUrls: ['member-practice-history-list.scss'],
    standalone: false
})
export class MemberPracticeHistoryListComponent implements OnChanges {
  @Input() histories: PracticeHistory[] = [];
  @Input() loading: boolean;

  readonly pageSize = 10;
  page = 0;
  historyItems: PracticeHistoryItem[] = [];
  visibleHistoryItems: PracticeHistoryItem[] = [];

  constructor(
    public router: Router,
    public navService: NavigationService,
    public dictationService: DictationService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['histories']) {
      return;
    }
    this.historyItems = (this.histories ?? []).map(h => this.toHistoryItem(h));
    this.page = 0;
    this.updateVisibleItems();
  }

  get hasPreviousPage(): boolean {
    return this.page > 0;
  }

  get hasNextPage(): boolean {
    return (this.page + 1) * this.pageSize < this.historyItems.length;
  }

  previousPage(): void {
    if (!this.hasPreviousPage) {
      return;
    }
    this.page--;
    this.updateVisibleItems();
  }

  nextPage(): void {
    if (!this.hasNextPage) {
      return;
    }
    this.page++;
    this.updateVisibleItems();
  }

  practiceModeLabelKey(mode: VocabPracticeType): string {
    if (mode === VocabPracticeType.Paper) {
      return 'Write on paper';
    }
    if (mode === VocabPracticeType.Puzzle) {
      return 'Puzzle';
    }
    return 'Type the answer';
  }

  openHistory(item: PracticeHistoryItem): void {
    const historyDetail = item.historyDetail;
    if (!historyDetail?.dictation) {
      return;
    }
    if (this.dictationService.isSentenceDictation(historyDetail.dictation)) {
      this.navService.articleDictationComplete(historyDetail.dictation, historyDetail.histories, true);
    } else {
      this.navService.practiceComplete({
        dictation: historyDetail.dictation,
        mark: historyDetail.mark,
        histories: historyDetail.histories,
        fromHistory: true,
      });
    }
  }

  private toHistoryItem(history: PracticeHistory): PracticeHistoryItem {
    const historyDetail = this.safeParseHistoryJSON(history.historyJSON);
    const total = history.correct + history.wrong;
    const exerciseType: 'Vocab' | 'Sentence' = historyDetail?.dictation
      ? (this.dictationService.isSentenceDictation(historyDetail.dictation) ? 'Sentence' : 'Vocab')
      : (history.eslPracticeType === 'SentenceDictation' ? 'Sentence' : 'Vocab');
    const practiceMode = resolveVocabPracticeType(
      historyDetail?.dictation?.options?.practiceType,
      exerciseType === 'Sentence',
    );

    return {
      id: history.id,
      dictationTitle: historyDetail?.dictation?.title ?? '',
      createdDate: history.createdDate,
      correct: history.correct,
      wrong: history.wrong,
      correctPercent: Math.round((history.correct / total) * 100),
      wrongPercent: Math.round((history.wrong / total) * 100),
      practiceMode,
      exerciseType,
      historyDetail,
    };
  }

  private safeParseHistoryJSON(historyJSON: string): any | null {
    if (ValidationUtils.isBlankString(historyJSON)) {
      return null;
    }
    try {
      return JSON.parse(historyJSON);
    } catch {
      return null;
    }
  }

  private updateVisibleItems(): void {
    const start = this.page * this.pageSize;
    this.visibleHistoryItems = this.historyItems.slice(start, start + this.pageSize);
  }
}
