import {Injectable} from '@angular/core';

import {Dictation} from '../entity/dictation';
import {DictationService} from './dictation/dictation.service';
import {NavigationExtras, Router} from '@angular/router';
import {SentenceHistory} from '../entity/sentence-history';
import {Location} from '@angular/common';
import {TranslateService} from '@ngx-translate/core';
import {PracticeCompletePageInput} from '../pages/practice-complete/practice-complete.page';
import {StorageService} from './storage.service';
import {DictationHelper} from './dictation/dictation-helper.service';
import {AnalyticsService} from './analytics.service';
import {dictationMode, practiceSourceFromUrl} from './analytics-events';

export interface NavigationRequest {
  destination: any;
  params: { [key: string]: any; };
}

@Injectable({ providedIn: 'root' })
export class NavigationService {
  public static storageKeys = {
    dictation: 'dictation',
    dictationId: 'dictationId',
    editDictation: 'editDictation',
    histories: 'histories',
    fromHistory: 'fromHistory',
    historySaved: 'historySaved',
    historyStored: 'historyStored',
    mark: 'mark',
    toastMessage: 'toastMessage',
    showBackButton: 'showBackButton',
    memberHomeSegment: 'memberHomeSegment',
    language: 'language',
    practiceCompletePageInput: 'practiceCompletePageInput',
  };

  params = {};

  constructor(private router: Router,
              private location: Location,
              private storage: StorageService,
              private dictationService: DictationService,
              private dictationHelper: DictationHelper,
              private translate: TranslateService,
              private analytics: AnalyticsService) {}


  getParam(key: string) {
    return this.params[key];
  }

  setParam(key: string, object: any) {
    this.params[key] = object;
  }

  openHomePage() { this.navigate('/home') ; }
  openAccountPage() { this.navigate('/account'); }
  openSearchDictation() { this.navigate('/search-dictation'); }
  openVocabularyStarter() { this.navigate('/vocabulary-starter'); }

  navigate(path: string, queryParams = {}) {
    this.router.navigate([path], { queryParams: queryParams });
  }

  goTo(request: NavigationRequest) {
    this.router.navigate([request.destination]);
  }

  goBack() {
    this.location.back();
  }

  async startDictation(dictation: Dictation) {
    await this.storage.set(NavigationService.storageKeys.dictation, dictation);

    if (this.dictationService.isSentenceDictation(dictation)) {
      this.analytics.dictationDidStart(dictationMode(dictation.sentenceLength));
      this.router.navigate(['/article-dictation']);
    } else {
      this.analytics.practiceDidStart(practiceSourceFromUrl(this.router.url));
      this.router.navigate(['/dictation-practice']);
    }
  }

  /**
   * Opens the member home page with a specific segment tab.
   * @param segment - The segment to display ('dictation' or 'vocabulary')
   * @param refresh - @deprecated This parameter is not used effectively. Data is always refreshed on every navigation.
   */
  openMemberHome(segment: String = 'dictation', refresh: boolean = true) {
    this.navigate('/member-home', {
      segment: segment,
      refresh: refresh ? 'refresh' : ''
    });
  }

  retryDictation(dictation: Dictation) {
    return this.startDictation(dictation);
  }

  openDictation(dictation: Dictation, toastMessage: string = null, showBackButton: boolean = false) {
    const navigationExtras: NavigationExtras = {
      state: {
        dictation: JSON.stringify(dictation),
        toastMessage: toastMessage,
        showBackButton: showBackButton
      }
    };
    return this.router.navigate(['/dictation-view'], navigationExtras);
  }

  pushOpenDictation(dictation: Dictation, toastMessage: string = null) {
    this.openDictation(dictation, toastMessage, true);
  }

  openDictationById(dictationId: number, showBackButton: boolean = false) {
    const navigationExtras: NavigationExtras = {
      state: {
        showBackButton: showBackButton
      }
    };
    return this.router.navigate(['/dictation-view', dictationId], navigationExtras);
  }

  editDictation(dictation: Dictation = null, mode: string = 'Edit') {
    this.setParam(NavigationService.storageKeys.editDictation, dictation);
    return this.router.navigate(['/edit-dictation/' + mode]);
  }

  copyDictation(dictation: Dictation, mode: string = 'Edit') {
    return this.editDictation(dictation ? this.dictationHelper.toCopyDraft(dictation) : null, mode);
  }

  async practiceComplete(input: PracticeCompletePageInput) {
    const normalizedInput: PracticeCompletePageInput = {
      ...input,
      fromHistory: input.fromHistory ?? input.historyStored ?? false,
      historySaved: input.historySaved ?? false,
    };
    await this.storage.set(NavigationService.storageKeys.practiceCompletePageInput, normalizedInput);
    return await this.router.navigate(['/practice-complete']);
  }

  openFunFunSpell() {
    window.open('https://www.funfunspell.com/', '_system');
  }

  async articleDictationComplete(dictation: Dictation, histories: SentenceHistory[], fromHistory: boolean = false) {
    await this.storage.set(NavigationService.storageKeys.dictation, dictation);
    await this.storage.set(NavigationService.storageKeys.histories, histories);
    await this.storage.set(NavigationService.storageKeys.fromHistory, fromHistory);
    await this.storage.set(NavigationService.storageKeys.historySaved, false);
    await this.storage.set(NavigationService.storageKeys.historyStored, fromHistory);
    return await this.router.navigate(['/article-dictation-complete']);
  }

  openContactUs() {
    this.navigate('/contact-us');
  }

  changeLanguage(lang: string) {
    this.translate.use(lang);
    this.storage.set(NavigationService.storageKeys.language, lang);
  }
}
