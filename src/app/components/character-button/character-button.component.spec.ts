import {ComponentFixture, fakeAsync, TestBed, tick, waitForAsync} from '@angular/core/testing';

import {CharacterButtonComponent} from './character-button.component';
import {SharedTestModule} from '../../../testing/shared-test.module';

describe('CharacterButtonComponent', () => {
  let component: CharacterButtonComponent;
  let fixture: ComponentFixture<CharacterButtonComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ CharacterButtonComponent ],
      imports: [SharedTestModule.forRoot()],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(CharacterButtonComponent);
    component = fixture.componentInstance;
  });

  it('click correct button twice only emit event once', () => {
    const emitSpy = spyOn(component.characterPress, 'emit');
    component.isCorrect = true;
    component.character = 'a';
    component.onClick();
    component.onClick();
    fixture.detectChanges();
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledOnceWith({ character: 'a', correct: true });
  });

  it('click correct button sets state to correct and emits correct press event', () => {
    const emitSpy = spyOn(component.characterPress, 'emit');
    component.isCorrect = true;
    component.character = 'x';
    component.onClick();
    expect(component.state).toEqual('correct');
    expect(emitSpy).toHaveBeenCalledOnceWith({ character: 'x', correct: true });
  });

  it('click wrong button sets state to wrong, emits wrong press event, and guards rapid taps', () => {
    const emitSpy = spyOn(component.characterPress, 'emit');
    component.isCorrect = false;
    component.character = 'z';
    component.onClick();
    component.onClick();
    expect(component.state).toEqual('wrong');
    expect(emitSpy).toHaveBeenCalledOnceWith({ character: 'z', correct: false });
  });

  it('correct state resets so button can be re-clicked for repeated letters', fakeAsync(() => {
    const emitSpy = spyOn(component.characterPress, 'emit');
    component.isCorrect = true;
    component.character = 'e';

    component.onClick();
    expect(component.state).toEqual('correct');

    tick(400);
    expect(component.state).toEqual('');

    component.onClick();
    expect(emitSpy).toHaveBeenCalledTimes(2);
  }));

  it('wrong state resets after timeout so button is clickable again', fakeAsync(() => {
    const emitSpy = spyOn(component.characterPress, 'emit');
    component.isCorrect = false;
    component.character = 'q';

    component.onClick();
    expect(component.state).toEqual('wrong');

    tick(200);
    expect(component.state).toEqual('');

    component.onClick();
    expect(emitSpy).toHaveBeenCalledTimes(2);
  }));
});
