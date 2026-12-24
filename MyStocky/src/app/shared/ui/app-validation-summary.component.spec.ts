import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { AppValidationSummaryComponent } from './app-validation-summary.component';

describe('AppValidationSummaryComponent', () => {
  let fixture: ComponentFixture<AppValidationSummaryComponent>;
  let component: AppValidationSummaryComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppValidationSummaryComponent],
      providers: [
        {
          provide: TranslateService,
          useValue: {
            currentLang: 'fr',
            instant: (key: string) => {
              if (key === 'form.validation.errors_present') {
                return "Corrigez les erreurs ci-dessous avant l'enregistrement.";
              }
              return key;
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppValidationSummaryComponent);
    component = fixture.componentInstance;
  });

  it('renders nothing when errors is empty', () => {
    component.errors = [];
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.validation-summary')).toBeNull();
  });

  it('renders summary with single error', () => {
    component.errors = ['Le champ nom est requis'];
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.validation-summary');
    expect(summary).toBeTruthy();
    expect(summary.textContent).toContain('Corrigez les erreurs ci-dessous');
    expect(summary.textContent).toContain('Le champ nom est requis');
  });

  it('renders summary with multiple errors', () => {
    component.errors = ['Erreur 1', 'Erreur 2', 'Erreur 3'];
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.validation-summary');
    expect(summary.textContent).toContain('Corrigez les erreurs ci-dessous');
    const items = fixture.nativeElement.querySelectorAll('li');
    expect(items.length).toBe(3);
  });

  it('has role="alert" and aria-live="assertive" for accessibility', () => {
    component.errors = ['Erreur'];
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.validation-summary');
    expect(summary.getAttribute('role')).toBe('alert');
    expect(summary.getAttribute('aria-live')).toBe('assertive');
  });

  it('sets aria-labelledby to header id', () => {
    component.errors = ['Erreur'];
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.validation-summary');
    const headerId = summary.getAttribute('aria-labelledby');
    expect(headerId).toBeTruthy();
    const header = document.getElementById(headerId);
    expect(header).toBeTruthy();
  });
});
