import {ComponentFixture, fakeAsync, TestBed, waitForAsync} from '@angular/core/testing';
import {IonicModule} from '@ionic/angular';

import {ArticleDictationOptionsComponent} from './article-dictation-options.component';
import {SharedTestModule} from "../../../testing/shared-test.module";
import {StorageSpy} from "../../../testing/mocks-ionic";
import {UIOptionsService} from "../../services/ui-options.service";
import {VocabPracticeType} from '../../enum/vocab-practice-type.enum';
import {importProvidersFrom} from "@angular/core";

describe('ArticleDictationOptionsComponent', () => {
  let component: ArticleDictationOptionsComponent;
  let fixture: ComponentFixture<ArticleDictationOptionsComponent>;
  let storageSpy = StorageSpy();

  beforeEach(waitForAsync(() => {
    storageSpy = StorageSpy();

    TestBed.configureTestingModule({
      declarations: [ ArticleDictationOptionsComponent ],
      imports: [
        SharedTestModule.forRoot(),
      ],
      providers: [
        { provide: UIOptionsService, useValue: new UIOptionsService(storageSpy) },
        importProvidersFrom(IonicModule.forRoot({}))
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ArticleDictationOptionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  describe('remembered answer options', () => {
    it('loads the saved options when the list opens', fakeAsync(() => {
      expect(storageSpy.get).toHaveBeenCalledTimes(3);
    }));

    it('saves a changed option', fakeAsync(() => {
      component.optionChanged({
        'detail': {'checked': true}
      }, component.caseSensitiveKey);
      expect(storageSpy.set).toHaveBeenCalledTimes(1);
    }));
  });

  describe('Write on paper hides the answer checks', () => {
    it('hides case and punctuation and keeps speak punctuation', () => {
      const typing = fixture.nativeElement.textContent;
      expect(typing).toContain('Case Sensitive');
      expect(typing).toContain('Check Punctuation');

      const paperFixture = TestBed.createComponent(ArticleDictationOptionsComponent);
      paperFixture.componentInstance.practiceType = VocabPracticeType.Paper;
      paperFixture.detectChanges();

      const paper = paperFixture.nativeElement.textContent;
      expect(paper).not.toContain('Case Sensitive');
      expect(paper).not.toContain('Check Punctuation');
      expect(paperFixture.nativeElement.querySelectorAll('ion-item').length).toBe(1);
      expect(paper).toContain('Speak Punctuation');
    });
  });
});
