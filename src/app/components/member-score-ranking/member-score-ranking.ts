import {Component, Input} from '@angular/core';
import {MemberScoreRanking} from '../../entity/member-score-ranking';

@Component({
    selector: 'member-score-ranking',
    templateUrl: 'member-score-ranking.html',
    standalone: false
})
export class MemberScoreRankingComponent {
  @Input() ranking: MemberScoreRanking;

  constructor() {
  }

}
