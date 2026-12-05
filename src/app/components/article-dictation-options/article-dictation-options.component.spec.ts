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

  it('init will get options from storage', fakeAsync(() => {
    expect(storageSpy.get).toHaveBeenCalledTimes(3);
  }));

  it('hides case and punctuation for Write on paper and keeps speak punctuation', () => {
    const paperFixture = TestBed.createComponent(ArticleDictationOptionsComponent);
    paperFixture.componentInstance.practiceType = VocabPracticeType.Paper;
    paperFixture.detectChanges();

    const text = paperFixture.nativeElement.textContent;
    expect(text).not.toContain('Case Sensitive');
    expect(text).not.toContain('Check Punctuation');
    expect(paperFixture.nativeElement.querySelectorAll('ion-item').length).toBe(1);
    expect(text).toContain('Speak Punctuation');
  });

  it('option change will call storage.set', fakeAsync(() => {
    component.optionChanged({
      'detail': {'checked': true}
    }, component.caseSensitiveKey);
    expect(storageSpy.set).toHaveBeenCalledTimes(1);
  }));
});
