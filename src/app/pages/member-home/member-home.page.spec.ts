import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick, waitForAsync} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap} from '@angular/router';
import {of} from 'rxjs';

import {MemberHomePage} from './member-home.page';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {FFSAuthService} from '../../services/auth.service';
import {MemberDictationService} from '../../services/dictation/member-dictation.service';
import {PracticeHistoryService} from '../../services/dictation/practice-history.service';
import {RankingService} from '../../services/ranking/ranking.service';
import {StorageService} from '../../services/storage.service';
import {UIOptionsService} from '../../services/ui-options.service';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {Dictation} from '../../entity/dictation';

describe('MemberHomePage', () => {
  let component: MemberHomePage;
  let fixture: ComponentFixture<MemberHomePage>;
  let authService: jasmine.SpyObj<FFSAuthService>;
  let rankingServiceSpy: jasmine.SpyObj<RankingService>;
  let practiceHistoryServiceSpy: jasmine.SpyObj<PracticeHistoryService>;
  let memberDictationServiceSpy: jasmine.SpyObj<MemberDictationService>;
  let activatedRouteStub: { snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> } };

  beforeEach(waitForAsync(() => {
    rankingServiceSpy = jasmine.createSpyObj('RankingService', ['allTimesAndLast6Score']);
    rankingServiceSpy.allTimesAndLast6Score.and.returnValue(of([]));

    practiceHistoryServiceSpy = jasmine.createSpyObj('PracticeHistoryService', ['getAll']);
    practiceHistoryServiceSpy.getAll.and.returnValue(of([]));

    memberDictationServiceSpy = jasmine.createSpyObj('MemberDictationService', ['getAllDictation']);
    memberDictationServiceSpy.getAllDictation.and.returnValue(of([]));

    activatedRouteStub = {
      snapshot: {
        queryParamMap: convertToParamMap({}),
      },
    };

    TestBed.configureTestingModule({
      declarations: [ MemberHomePage ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: RankingService, useValue: rankingServiceSpy },
        { provide: PracticeHistoryService, useValue: practiceHistoryServiceSpy },
        { provide: MemberDictationService, useValue: memberDictationServiceSpy },
        { provide: ActivatedRoute, useValue: activatedRouteStub },
      ],
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(MemberHomePage);
    component = fixture.componentInstance;
    authService = TestBed.inject(FFSAuthService) as jasmine.SpyObj<FFSAuthService>;
    authService.requireAuthenticationWithRedirect.and.returnValue(true);
    spyOn(window.history, 'replaceState');
    fixture.detectChanges();
  });

  describe('Lazy segment loading', () => {
    it('loads only scores, practice histories, and dictations on dictation segment', fakeAsync(() => {
      const vocabSpy = spyOn(component.manageVocabHistoryService, 'loadFromServer').and.returnValue(Promise.resolve());
      activatedRouteStub.snapshot.queryParamMap = convertToParamMap({ segment: 'dictation' });

      component.init();
      tick();

      expect(rankingServiceSpy.allTimesAndLast6Score).toHaveBeenCalledTimes(1);
      expect(practiceHistoryServiceSpy.getAll).toHaveBeenCalledTimes(1);
      expect(memberDictationServiceSpy.getAllDictation).toHaveBeenCalledTimes(1);
      expect(vocabSpy).not.toHaveBeenCalled();

      // Switching to vocabulary lazily loads vocab history once without reloading dictations
      component.segmentChanged({ detail: { value: 'vocabulary' } });
      tick();
      expect(vocabSpy).toHaveBeenCalledTimes(1);
      expect(memberDictationServiceSpy.getAllDictation).toHaveBeenCalledTimes(1);

      // Switching back and forth does not re-fetch already loaded segments
      component.segmentChanged({ detail: { value: 'dictation' } });
      component.segmentChanged({ detail: { value: 'vocabulary' } });
      tick();
      expect(practiceHistoryServiceSpy.getAll).toHaveBeenCalledTimes(1);
      expect(vocabSpy).toHaveBeenCalledTimes(1);
    }));

    it('does not load practice histories when entering directly on vocabulary segment', fakeAsync(() => {
      const vocabSpy = spyOn(component.manageVocabHistoryService, 'loadFromServer').and.returnValue(Promise.resolve());
      activatedRouteStub.snapshot.queryParamMap = convertToParamMap({ segment: 'vocabulary' });

      component.init();
      tick();

      expect(rankingServiceSpy.allTimesAndLast6Score).toHaveBeenCalledTimes(1);
      expect(memberDictationServiceSpy.getAllDictation).toHaveBeenCalledTimes(1);
      expect(vocabSpy).toHaveBeenCalledTimes(1);
      expect(practiceHistoryServiceSpy.getAll).not.toHaveBeenCalled();
    }));

    it('retries loading vocabulary history after a failed attempt when switching back', fakeAsync(() => {
      let attempt = 0;
      const vocabSpy = spyOn(component.manageVocabHistoryService, 'loadFromServer').and.callFake(() => {
        attempt++;
        return attempt === 1 ? Promise.reject(new Error('network error')) : Promise.resolve();
      });
      activatedRouteStub.snapshot.queryParamMap = convertToParamMap({ segment: 'dictation' });

      component.init();
      tick();

      component.segmentChanged({ detail: { value: 'vocabulary' } });
      tick();
      expect(vocabSpy).toHaveBeenCalledTimes(1);
      expect(component.loadingVocabHistory).toBeFalse();

      component.segmentChanged({ detail: { value: 'dictation' } });
      component.segmentChanged({ detail: { value: 'vocabulary' } });
      tick();
      expect(vocabSpy).toHaveBeenCalledTimes(2);
    }));
  });

  describe('Start Review', () => {
    it('uses the remembered practice type, or Type the answer when nothing is remembered', fakeAsync(() => {
      const storage = TestBed.inject(StorageService) as jasmine.SpyObj<StorageService>;
      const dictation = { id: -1, vocabs: [{ word: 'apple' }] } as Dictation;
      spyOn(component.manageVocabHistoryService, 'generatePracticeFromAnsweredBefore').and.returnValue(dictation);

      storage.get.and.callFake((key: string) => {
        if (key === UIOptionsService.keys.vocabPracticeType) {
          return Promise.resolve(VocabPracticeType.Paper);
        }
        return Promise.resolve(null);
      });
      component.onVocabHistoryList('reviewAll');
      tick();
      expect(dictation.options.practiceType).toBe(VocabPracticeType.Paper);

      storage.get.and.returnValue(Promise.resolve(null));
      component.onVocabHistoryList('reviewAll');
      tick();
      expect(dictation.options.practiceType).toBe(VocabPracticeType.Spell);
    }));
  });
});
