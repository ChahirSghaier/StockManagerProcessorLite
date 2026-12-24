import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppFormActionsComponent } from './app-form-actions.component';

describe('AppFormActionsComponent', () => {
  let fixture: ComponentFixture<AppFormActionsComponent>;
  let component: AppFormActionsComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppFormActionsComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AppFormActionsComponent);
    component = fixture.componentInstance;
  });

  it('renders cancel and submit buttons', () => {
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button');
    expect(buttons.length).toBe(2);
    expect(buttons[0].textContent).toContain('Annuler');
    expect(buttons[1].textContent).toContain('Enregistrer');
  });

  it('disables submit when disabled=true', () => {
    component.disabled = true;
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelectorAll('button')[1];
    expect(submitBtn.disabled).toBeTrue();
  });

  it('disables both buttons when loading=true', () => {
    component.loading = true;
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button');
    expect(buttons[0].disabled).toBeTrue();
    expect(buttons[1].disabled).toBeTrue();
  });

  it('emits cancel on cancel button click', () => {
    spyOn(component.cancel, 'emit');
    fixture.detectChanges();

    const cancelBtn = fixture.nativeElement.querySelectorAll('button')[0];
    cancelBtn.click();

    expect(component.cancel.emit).toHaveBeenCalled();
  });

  it('uses custom labels', () => {
    component.cancelLabel = 'Fermer';
    component.submitLabel = 'Créer';
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button');
    expect(buttons[0].textContent).toContain('Fermer');
    expect(buttons[1].textContent).toContain('Créer');
  });

  it('uses danger variant for submit', () => {
    component.submitVariant = 'danger';
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelectorAll('button')[1];
    expect(submitBtn.getAttribute('ng-reflect-variant')).toBe('danger');
  });
});
