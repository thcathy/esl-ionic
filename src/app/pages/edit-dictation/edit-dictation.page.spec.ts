import {CUSTOM_ELEMENTS_SCHEMA, importProvidersFrom} from '@angular/core';
import {ComponentFixture, fakeAsync, flush, TestBed, tick} from '@angular/core/testing';

import {EditDictationPage} from './edit-dictation.page';
import {SharedTestModule} from '../../../testing/shared-test.module';
import {dictation1} from '../../../testing/test-data';
import {EditDictationRequest, MemberDictationService} from '../../services/dictation/member-dictation.service';
import {FFSAuthServiceSpy, MemberDictationServiceSpy, NavigationServiceSpy} from '../../../testing/mocks-ionic';
import {FFSAuthService} from '../../services/auth.service';
import {of} from 'rxjs';
import {NavigationService} from '../../services/navigation.service';
import {ActivatedRouteStub} from '../../../testing/activated-route-stub';
import {ActivatedRoute} from '@angular/router';
import {Dictation, Dictations} from '../../entity/dictation';
import {DictationType, EditDictationPageMode} from './edit-dictation-page-enum';
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {VocabPracticeTypeSelectorComponent} from '../../components/vocab-practice-type-selector/vocab-practice-type-selector.component';
import {UIOptionsService} from '../../services/ui-options.service';
import {ArticleDictationOptionsComponent} from "../../components/article-dictation-options/article-dictation-options.component";
import {IonicModule, IonToggle} from "@ionic/angular";
import {StorageService} from '../../services/storage.service';
import {DictationUtils} from '../../utils/dictation-utils';
import {AnalyticsService} from '../../services/analytics.service';

describe('EditDictationPage', () => {
  let component: EditDictationPage;
  let fixture: ComponentFixture<EditDictationPage>;
  let memberDictationServiceSpy, authServiceSpy, activateRouteStub, navigationServiceSpy, storageSpy;

  const instantVocabDictation = <Dictation>{
    id: -1,
    showImage: false,
    vocabs: [{word: 'test'}],
    totalRecommended: 0,
    title: new Date().toDateString(),
    suitableStudent: 'Any',
  };

  beforeEach(fakeAsync(() => {
    memberDictationServiceSpy = MemberDictationServiceSpy();
    authServiceSpy = FFSAuthServiceSpy();
    activateRouteStub = new ActivatedRouteStub();
    navigationServiceSpy = NavigationServiceSpy();

    TestBed.configureTestingModule({
      declarations: [ EditDictationPage ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: MemberDictationService, useValue: memberDictationServiceSpy },
        { provide: FFSAuthService, useValue: authServiceSpy },
        { provide: ActivatedRoute, useValue: activateRouteStub },
        { provide: NavigationService, useValue: navigationServiceSpy },
        importProvidersFrom(IonicModule.forRoot({}))
      ]
    })
    .compileComponents();
  }));

  function componentViewWillEnter() {
    component.ionViewWillEnter();
    tick();
    fixture.detectChanges(false);
  }

  beforeEach(fakeAsync(() => {
    fixture = TestBed.createComponent(EditDictationPage);
    component = fixture.componentInstance;
    storageSpy = TestBed.inject(StorageService) as any;
    component.articleDictationOptions = TestBed.createComponent(ArticleDictationOptionsComponent).componentInstance;
    fixture.detectChanges(false);
    flush();
  }));

  describe('logined', () => {
    beforeEach(fakeAsync(() => {
      authServiceSpy.isAuthenticated.and.returnValue(true);
    }));

    describe('edit mode', () => {
      beforeEach(fakeAsync(() => {
        activateRouteStub.setParamMap({mode: EditDictationPageMode.Edit});
        componentViewWillEnter();
      }));

      describe('save dictation', () => {
        it('submit request then open dictation page if dictation is saved', fakeAsync(() => {
          memberDictationServiceSpy.createOrAmendDictation.and.returnValue(of(dictation1));
          componentViewWillEnter();

          component.question.setValue('apple');
          component.includeAIImage.setValue(true);
          component.saveDictation();
          tick();

          expect(component.isSaved).toBeTruthy();
          expect(component.canDeactivate()).toBeTruthy();

          const request = memberDictationServiceSpy.createOrAmendDictation.calls.mostRecent().args[0] as EditDictationRequest;
          expect(request).toBeDefined();
          expect(request.source).toEqual(Dictations.Source.FillIn);
          expect(request.includeAIImage).toBeTrue();
        }));

        it('records a new sentence practice and skips an update', fakeAsync(() => {
          const analytics = TestBed.inject(AnalyticsService);
          const create = spyOn(analytics, 'customPracticeCreate');
          memberDictationServiceSpy.createOrAmendDictation.and.returnValue(of(dictation1));
          component.dictation = null;
          component.type.setValue(DictationType.Sentence);
          component.question.setValue('A short sentence.');
          component.saveDictation();
          tick();
          expect(create).toHaveBeenCalledOnceWith('sentence');

          create.calls.reset();
          component.dictation = {id: 9} as Dictation;
          component.saveDictation();
          tick();
          expect(create).not.toHaveBeenCalled();
        }));
      });

      it('show create dictation in title in edit mode', fakeAsync(() => {
        expect(component.getTitle()).toEqual('Create Dictation');

        navigationServiceSpy.getParam.and.returnValue(dictation1);
        componentViewWillEnter();

        expect(component.getTitle()).toEqual('Create Dictation');
      }));

      it('show some of the elements in Edit mode', fakeAsync(() => {
        expect(component.mode).toBe(EditDictationPageMode.Edit);
        expect(component.title).toBeTruthy();
        expect(component.description).toBeTruthy();
        expect(component.suitableStudent).toBeTruthy();
      }));

      it('prefill title/description/suitableStudent for copied draft id -1 in Edit mode', fakeAsync(() => {
        navigationServiceSpy.getParam.and.returnValue({
          id: -1,
          title: 'Copied Title',
          description: 'Copied Description',
          suitableStudent: 'JuniorPrimary',
          showImage: true,
          includeAIImage: false,
          wordContainSpace: false,
          vocabs: [{word: 'apple'}],
          source: Dictations.Source.FillIn,
        } as Dictation);

        componentViewWillEnter();

        expect(component.title.value).toEqual('Copied Title');
        expect(component.description.value).toEqual('Copied Description');
        expect(component.suitableStudent.value).toEqual('JuniorPrimary');
      }));

      it('create form controls required', fakeAsync(() => {
        expect(component.title).toBeDefined();
        expect(component.description).toBeDefined();
        expect(component.suitableStudent).toBeDefined();
      }));

      it('do not show options for word', fakeAsync(() => {
        component.type.setValue(DictationType.Word);
        expect(fixture.nativeElement.querySelector('.word-options-instant')).toBeNull();
      }));

      it('show ai image toggle for word', fakeAsync(() => {
        component.type.setValue(DictationType.Word);
        expect(fixture.nativeElement.querySelector('.include-ai-image-toggle')).toBeDefined();
      }));

      it('hide ai image toggle for sentence', fakeAsync(() => {
        component.type.setValue(DictationType.Sentence);
        fixture.detectChanges(false);
        expect(fixture.nativeElement.querySelector('.include-ai-image-toggle')).toBeNull();
      }));

      it('defaults show image and include AI image to true for new create dictation', fakeAsync(() => {
        storageSpy.get.and.returnValue(Promise.resolve(null));
        navigationServiceSpy.getParam.and.returnValue(null);

        componentViewWillEnter();

        expect(component.showImage.value).toBeTrue();
        expect(component.includeAIImage.value).toBeTrue();
      }));
    });
  });

  describe('without login', () => {
    beforeEach(fakeAsync(() => {
      authServiceSpy.isAuthenticated.and.returnValue(false);
    }));

    describe('instant dictation without login', () => {
      beforeEach(fakeAsync(() => {
        activateRouteStub.setParamMap({ mode: EditDictationPageMode.Start });
      }));

      it('show start dictation in title', fakeAsync(() => {
        componentViewWillEnter();
        expect(component.getTitle()).toEqual('Start Dictation');
      }));

      it('dont show some of the elements', fakeAsync(() => {
        componentViewWillEnter();

        expect(fixture.nativeElement.querySelector('.input-form .title')).toBeNull();
        expect(fixture.nativeElement.querySelector('.input-form .description')).toBeNull();
        expect(fixture.nativeElement.querySelector('.input-form .suitableAge')).toBeNull();
      }));

      it('dont not create form controls not required', fakeAsync(() => {
        componentViewWillEnter();

        expect(component.title).toBeNull();
        expect(component.description).toBeNull();
        expect(component.suitableStudent).toBeNull();
      }));

      it('setupForm will init form value from instant dictation', fakeAsync(() => {
        navigationServiceSpy.getParam.and.returnValue(instantVocabDictation);
        componentViewWillEnter();

        expect(component.showImage.value).toBeFalse();
        expect(component.question.value).toEqual('test');
        expect(component.type.value).toEqual(DictationType.Word);
      }));

      it('click preview will set the questions array and preview flag', fakeAsync(() => {
        activateRouteStub.setParamMap({ mode: EditDictationPageMode.Start });
        componentViewWillEnter();
        component.question.setValue(`apple banana cup`);
        component.type.setValue(DictationType.Word);
        component.preview();

        expect(component.isPreview).toBeTrue();
        expect(component.questions.length).toEqual(3);

        component.question.setValue(`i go to school`);
        component.type.setValue(DictationType.Sentence);
        component.sentenceLength.setValue('Long');
        component.preview();

        expect(component.isPreview).toBeTrue();
        expect(component.questions.length).toEqual(1);
      }));

      describe('start instant dictation', () => {
        beforeEach(fakeAsync(() => {
          componentViewWillEnter();
          component.articleDictationOptions = TestBed.createComponent(ArticleDictationOptionsComponent).componentInstance;
          component.articleDictationOptions.caseSensitive = TestBed.createComponent(IonToggle).componentInstance;
          component.articleDictationOptions.checkPunctuation = TestBed.createComponent(IonToggle).componentInstance;
          component.articleDictationOptions.speakPunctuation = TestBed.createComponent(IonToggle).componentInstance;
          fixture.detectChanges(false);
          flush();
        }));

        it('start by article will navigate to start dictation page', fakeAsync(() => {
          component.question.setValue(`This is a article.`);
          component.sentenceLength.setValue('Short');
          component.type.setValue(DictationType.Sentence);
          component.startDictationNow();

          const dictation = navigationServiceSpy.startDictation.calls.mostRecent().args[0] as Dictation;
          expect(dictation.sentenceLength).toEqual('Short');
          expect(dictation.article).toEqual('This is a article.');
          expect(dictation.source).toEqual(Dictations.Source.FillIn);
          expect(dictation.options.practiceType).toEqual(VocabPracticeType.Spell);
        }));

        it('starts a sentence dictation with the chosen practice method, and copies playback', fakeAsync(() => {
          component.question.setValue('I go to school.');
          component.sentenceLength.setValue('Long');
          component.type.setValue(DictationType.Sentence);
          component.wordPracticeType.setValue(VocabPracticeType.Puzzle);
          component.startDictationNow();

          let dictation = navigationServiceSpy.startDictation.calls.mostRecent().args[0] as Dictation;
          expect(dictation.options.practiceType).toEqual(VocabPracticeType.Puzzle);
          expect(dictation.sentenceLength).toEqual('Long');
          let saved = new Map<string, any>(storageSpy.set.calls.allArgs().map((args: any[]) => [args[0], args[1]]));
          expect(saved.get(UIOptionsService.keys.vocabPracticeType)).toEqual(VocabPracticeType.Puzzle);
          expect(saved.get(UIOptionsService.keys.editDictationWordPracticeType)).toEqual(VocabPracticeType.Puzzle);

          const selector = new VocabPracticeTypeSelectorComponent({
            loadOption: () => Promise.resolve(null),
            saveOption: () => Promise.resolve(null),
          } as any);
          selector.repeatCount = 3;
          selector.pauseSeconds = 4;
          selector.speed = 0.5;
          selector.autoPlayNext = true;
          component.practiceTypeSelector = selector;
          component.wordPracticeType.setValue(VocabPracticeType.Paper);
          component.startDictationNow();

          dictation = navigationServiceSpy.startDictation.calls.mostRecent().args[0] as Dictation;
          expect(dictation.options.practiceType).toEqual(VocabPracticeType.Paper);
          expect(dictation.options.repeatCount).toBe(3);
          expect(dictation.options.pauseSeconds).toBe(4);
          expect(dictation.options.speakRate).toBe(0.5);
          expect(dictation.options.autoPlayNext).toBeTrue();
          expect(dictation.sentenceLength).toEqual('Long');
          saved = new Map<string, any>(storageSpy.set.calls.allArgs().map((args: any[]) => [args[0], args[1]]));
          expect(saved.get(UIOptionsService.keys.vocabPracticeType)).toEqual(VocabPracticeType.Paper);
          expect(saved.get(UIOptionsService.keys.editDictationWordPracticeType)).toEqual(VocabPracticeType.Paper);
        }));

        it('start instant dictation by single word will navigate to start dictation page', fakeAsync(() => {
          component.question.setValue(`
            apple
                 banana
                     cup
          `);
          component.showImage.setValue(true);
          component.wordContainSpace.setValue(true);
          component.includeAIImage.setValue(true);
          component.type.setValue(DictationType.Word);
          component.wordPracticeType.setValue(VocabPracticeType.Puzzle);
          component.startDictationNow();

          const call = navigationServiceSpy.startDictation.calls.mostRecent();
          const dictation = call.args[0] as Dictation;
          expect(dictation.showImage).toBeTrue();
          expect(dictation.includeAIImage).toBeTrue();
          expect(dictation.wordContainSpace).toBeTrue();
          expect(dictation.vocabs.length).toEqual(3);
          expect(dictation.vocabs[0].word).toEqual('apple');
          expect(dictation.vocabs[1].word).toEqual('banana');
          expect(dictation.vocabs[2].word).toEqual('cup');
          expect(dictation.options.practiceType).toEqual(VocabPracticeType.Puzzle);
          expect(dictation.source).toEqual(Dictations.Source.FillIn);

          component.question.setValue(` apple , banana,cup`);
          component.wordContainSpace.setValue(false);
          component.startDictationNow();
          const dictation2 = navigationServiceSpy.startDictation.calls.mostRecent().args[0] as Dictation;
          expect(dictation2.vocabs.length).toEqual(3);
          expect(dictation2.vocabs[0].word).toEqual('apple');
          expect(dictation2.vocabs[1].word).toEqual('banana');
          expect(dictation2.vocabs[2].word).toEqual('cup');
        }));

        it('select dictation by word will show options for word', fakeAsync(() => {
          component.type.setValue(DictationType.Word);
          expect(fixture.nativeElement.querySelector('.word-options-instant')).toBeDefined();
          expect(fixture.nativeElement.querySelector('.word-options-all')).toBeDefined();
        }));

        it('include AI image is disabled when show image is off and enabled when on', fakeAsync(() => {
          component.showImage.setValue(false);
          fixture.detectChanges(false);
          expect(component.includeAIImage.disabled).toBeTrue();

          component.showImage.setValue(true);
          fixture.detectChanges(false);
          expect(component.includeAIImage.enabled).toBeTrue();
        }));

        describe('saved options', () => {
          it('defaults show image and include AI image to true when no saved options', fakeAsync(() => {
            storageSpy.get.and.returnValue(Promise.resolve(null));

            componentViewWillEnter();

            expect(component.showImage.value).toBeTrue();
            expect(component.includeAIImage.value).toBeTrue();
            expect(component.includeAIImage.enabled).toBeTrue();
          }));

          it('restores the saved options on enter', fakeAsync(() => {
            storageSpy.get.and.callFake((key: string) => Promise.resolve({
              'UIOptionsService.keys.ttsVoiceMode': 'local',
              'UIOptionsService.keys.editDictationType': 'sentence',
              'UIOptionsService.keys.editDictationSentenceLength': 'Long',
              'UIOptionsService.keys.editDictationShowImage': false,
              'UIOptionsService.keys.editDictationIncludeAIImage': true,
              'UIOptionsService.keys.editDictationWordContainSpace': true,
              'UIOptionsService.keys.editDictationWordPracticeType': 'Puzzle',
            }[key]));

            componentViewWillEnter();

            expect(component.voiceMode.value).toEqual('local');
            expect(component.type.value).toEqual(DictationType.Sentence);
            expect(component.sentenceLength.value).toEqual('Long');
            expect(component.showImage.value).toBeFalse();
            expect(component.includeAIImage.value).toBeFalse();
            expect(component.includeAIImage.disabled).toBeTrue();
            expect(component.wordContainSpace.value).toBeTrue();
            expect(component.wordPracticeType.value).toEqual(VocabPracticeType.Puzzle);
          }));

          it('uses the shared Write on paper type over the editor practice type', fakeAsync(() => {
            storageSpy.get.and.callFake((key: string) => Promise.resolve({
              'UIOptionsService.keys.vocabPracticeType': VocabPracticeType.Paper,
              'UIOptionsService.keys.editDictationWordPracticeType': VocabPracticeType.Puzzle,
            }[key]));

            componentViewWillEnter();

            expect(component.wordPracticeType.value).toEqual(VocabPracticeType.Paper);
          }));

          it('stores the options when the dictation starts', fakeAsync(() => {
            component.voiceMode.setValue('local');
            component.type.setValue(DictationType.Word);
            component.sentenceLength.setValue('Short');
            component.showImage.setValue(true);
            component.includeAIImage.setValue(true);
            component.wordContainSpace.setValue(true);
            component.wordPracticeType.setValue(VocabPracticeType.Puzzle);
            component.question.setValue('apple');

            component.startDictationNow();

            const setCalls = storageSpy.set.calls.allArgs();
            const saved = new Map<string, any>(setCalls.map((args: any[]) => [args[0], args[1]]));
            expect(saved.get('UIOptionsService.keys.ttsVoiceMode')).toEqual('local');
            expect(saved.get('UIOptionsService.keys.editDictationType')).toEqual('word');
            expect(saved.get('UIOptionsService.keys.editDictationSentenceLength')).toEqual('Short');
            expect(saved.get('UIOptionsService.keys.editDictationShowImage')).toBeTrue();
            expect(saved.get('UIOptionsService.keys.editDictationIncludeAIImage')).toBeTrue();
            expect(saved.get('UIOptionsService.keys.editDictationWordContainSpace')).toBeTrue();
            expect(saved.get('UIOptionsService.keys.editDictationWordPracticeType')).toEqual(VocabPracticeType.Puzzle);
            expect(saved.get('UIOptionsService.keys.vocabPracticeType')).toEqual(VocabPracticeType.Puzzle);
          }));
        });
      });

      describe('form validation', () => {
        beforeEach(fakeAsync(() => { componentViewWillEnter(); }));

        it('question is required', fakeAsync(() => {
          component.type.setValue(DictationType.Word);
          expect(component.question.errors.required).toBeDefined();
          component.type.setValue(DictationType.Sentence);
          expect(component.question.errors.required).toBeDefined();

          component.type.setValue(DictationType.Word);
          component.question.setValue('some english text');
          expect(component.question.errors).toBeNull();
          component.type.setValue(DictationType.Sentence);
          expect(component.question.errors).toBeNull();
        }));

        it('validate vocabulary pattern for word dictation', fakeAsync(() => {
          component.type.setValue(DictationType.Word);

          component.question.setValue('');
          expect(component.inputForm.errors).toBeNull();

          component.question.setValue('中文');
          expect(component.inputForm.errors.invalidVocabularyPattern).toBeDefined();

          component.question.setValue('without invalid text');
          expect(component.inputForm.errors).toBeNull();
        }));

        it('use wordContainSpace boolean (not question text) for vocabulary parsing', fakeAsync(() => {
          component.type.setValue(DictationType.Word);
          component.wordContainSpace.setValue(false);
          const question = 'new york';
          const parseSpy = spyOn(DictationUtils, 'vocabularyValueToArray').and.returnValue(['new', 'york']);

          component.question.setValue(question);

          const calls = parseSpy.calls.allArgs();
          const hasQuestionAsFlag = calls.some(args => args[0] === question && typeof args[1] === 'string' && args[1] === question);
          const hasBooleanFlag = calls.some(args => args[0] === question && args[1] === false);

          expect(hasQuestionAsFlag).toBeFalse();
          expect(hasBooleanFlag).toBeTrue();
        }));

        it('dont validate vocabulary pattern for sentence dictation', fakeAsync(() => {
          component.type.setValue(DictationType.Sentence);
          component.question.setValue('with invalid text !@#$$%^^');
          expect(component.question.errors).toBeDefined();
        }));

        it('article dictation cannot exceed max article length', fakeAsync(() => {
          component.type.setValue(DictationType.Sentence);

          component.question.setValue('a short article.');
          expect(component.inputForm.errors).toBeNull();

          const atLimit = 'a'.repeat(EditDictationPage.MAX_ARTICLE_LENGTH);
          component.question.setValue(atLimit);
          expect(component.inputForm.errors).toBeNull();

          const overLimit = 'a'.repeat(EditDictationPage.MAX_ARTICLE_LENGTH + 1);
          component.question.setValue(overLimit);
          expect(component.inputForm.errors.maxArticleLength).toBeDefined();
        }));

        it('word dictation is not affected by article length limit', fakeAsync(() => {
          component.type.setValue(DictationType.Word);
          const longWordList = 'a '.repeat(EditDictationPage.MAX_ARTICLE_LENGTH);
          component.question.setValue(longWordList);
          expect(component.inputForm.errors?.maxArticleLength).toBeUndefined();
        }));

        it('word dictation cannot start with over 50 words', fakeAsync(() => {
          component.type.setValue(DictationType.Word);

          component.question.setValue('apple');
          expect(component.inputForm.errors).toBeNull();

          const apples50String = Array.from(Array(50)).map((_) => 'apple').join(' ');
          component.question.setValue(apples50String);
          expect(component.inputForm.errors).toBeNull();

          const apples51String = Array.from(Array(51)).map((_) => 'apple').join(' ');
          component.question.setValue(apples51String);
          expect(component.inputForm.errors.maxVocabulary).toBeDefined();
        }));
      });
    });
  });

});
