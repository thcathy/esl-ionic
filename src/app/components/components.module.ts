import {NgModule} from '@angular/core';
import {MemberScoreRankingComponent} from './member-score-ranking/member-score-ranking';
import {DictationStatisticsComponent} from './dictation-statistics/dictation-statistics';
import {TranslateModule} from '@ngx-translate/core';
import {VocabImageComponent} from './vocab-image/vocab-image';
import {PracticeHistoryListComponent} from './practice-history-list/practice-history-list';
import {ScoreComponent} from './score/score';
import {DictationCardComponent} from './dictation-card/dictation-card';
import {FooterComponent} from './app-footer/footer';
import {DictationListComponent} from './dictation-list/dictation-list';
import {PipesModule} from '../pipes/pipes.module';
import {SentenceHistoriesComponent} from './sentence-histories/sentence-histories';
import {MemberScoreListComponent} from './member-score-list/member-score-list';
import {MemberPracticeHistoryListComponent} from './member-practice-history-list/member-practice-history-list';
import {FontAwesomeModule} from '@fortawesome/angular-fontawesome';
import {IonicModule} from '@ionic/angular';
import {CommonModule} from '@angular/common';
import {VocabHistoryListComponent} from './vocab-history-list/vocab-history-list';
import {VirtualKeyboardComponent} from './virtual-keyboard/virtual-keyboard';
import {provideHttpClient, withInterceptorsFromDi} from '@angular/common/http';
import {CharacterButtonComponent} from './character-button/character-button.component';
import {CharacterComponent} from './character/character.component';
import {VocabPuzzleComponent} from './vocab-puzzle/vocab-puzzle.component';
import {VocabSelectionComponent} from './vocab-selection/vocab-selection.component';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {ArticleDictationOptionsComponent} from "./article-dictation-options/article-dictation-options.component";
import {TextInterpretationComponent} from "./text-interpretation/text-interpretation.component";
import {AppHeaderComponent} from "./app-header/app-header.component";
import {SectionCardComponent} from './section-card/section-card.component';
import {VocabPracticeTypeModalComponent} from './vocab-practice-type-modal/vocab-practice-type-modal.component';
import {VocabPracticeTypeSelectorComponent} from './vocab-practice-type-selector/vocab-practice-type-selector.component';
import {VoiceModeSelectorComponent} from './voice-mode-selector/voice-mode-selector.component';
import {DictationPreloadComponent} from './dictation-preload/dictation-preload.component';
import {PreloadRowComponent} from './dictation-preload/preload-row/preload-row.component';
import {ShareDictationModalComponent} from './share-dictation-modal/share-dictation-modal.component';
import {ShareInstallBannerComponent} from './share-install-banner/share-install-banner.component';

@NgModule({ declarations: [MemberScoreRankingComponent,
        DictationStatisticsComponent,
        VocabImageComponent,
        PracticeHistoryListComponent,
        ScoreComponent,
        DictationCardComponent,
        FooterComponent,
        DictationListComponent,
        SentenceHistoriesComponent,
        MemberScoreListComponent,
        MemberPracticeHistoryListComponent,
        VocabHistoryListComponent,
        TextInterpretationComponent,
        VirtualKeyboardComponent, CharacterButtonComponent, CharacterComponent, VocabPuzzleComponent, VocabSelectionComponent, ArticleDictationOptionsComponent, AppHeaderComponent, SectionCardComponent, VocabPracticeTypeModalComponent, VocabPracticeTypeSelectorComponent, VoiceModeSelectorComponent, DictationPreloadComponent, PreloadRowComponent, ShareDictationModalComponent, ShareInstallBannerComponent
    ],
    exports: [MemberScoreRankingComponent,
        DictationStatisticsComponent,
        VocabImageComponent,
        PracticeHistoryListComponent,
        ScoreComponent,
        DictationCardComponent,
        FooterComponent,
        DictationListComponent,
        SentenceHistoriesComponent,
        MemberScoreListComponent,
        MemberPracticeHistoryListComponent,
        VocabHistoryListComponent,
        TextInterpretationComponent,
        VirtualKeyboardComponent, CharacterButtonComponent, CharacterComponent, VocabPuzzleComponent, VocabSelectionComponent, ArticleDictationOptionsComponent, AppHeaderComponent, SectionCardComponent, VocabPracticeTypeModalComponent, VocabPracticeTypeSelectorComponent, VoiceModeSelectorComponent, DictationPreloadComponent, ShareDictationModalComponent, ShareInstallBannerComponent
    ], imports: [IonicModule,
        TranslateModule,
        PipesModule,
        FontAwesomeModule,
        CommonModule,
        ReactiveFormsModule, FormsModule], providers: [provideHttpClient(withInterceptorsFromDi())] })
export class ComponentsModule {}
