import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { NEVER, of } from 'rxjs';
import { BackendHealthService } from '../../../core/services/backend-health.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { TranslationService } from '../../../core/services/translation.service';
import { SetupRepository } from '../../../core/repositories/setup.repository';
import { vatForCountry } from '../../../core/config/geo-currency.registry';
import { SetupWizardPage } from './setup-wizard.page';

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) {
    return of({});
  }
}

describe('SetupWizardPage step 1', () => {
  let fixture: ComponentFixture<SetupWizardPage>;
  let component: SetupWizardPage;
  let setupCompany: jasmine.Spy;
  let routerNavigate: jasmine.Spy;

  beforeEach(async () => {
    localStorage.removeItem('smp.setup.draft.v2');
    setupCompany = jasmine.createSpy('setupCompany').and.returnValue(of({}));
    routerNavigate = jasmine.createSpy('navigate');
    const healthState = signal('READY');

    await TestBed.configureTestingModule({
      imports: [
        SetupWizardPage,
        NoopAnimationsModule,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [
        { provide: SetupRepository, useValue: { setupCompany } },
        {
          provide: BackendHealthService,
          useValue: {
            state: healthState,
            isConnected: computed(() => healthState() === 'READY'),
            isOffline: computed(() => healthState() === 'FAILED'),
          },
        },
        { provide: LocalConfigService, useValue: {} },
        { provide: TranslationService, useValue: { setLanguage: jasmine.createSpy('setLanguage') } },
        { provide: Router, useValue: { navigate: routerNavigate } },
        { provide: ActivatedRoute, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SetupWizardPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function submitForm(detectChanges = true): void {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    if (detectChanges) fixture.detectChanges();
  }

  function enterCompanyName(value: string): void {
    const input = fixture.nativeElement.querySelector('[name="companyName"]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  it('renders the first step', () => {
    expect(component.currentStep()).toBe(1);
    expect(fixture.nativeElement.querySelector('.panel')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('setup_wizard.step_1_title');
  });

  it('does not expose a commercial license step during setup', () => {
    expect(fixture.nativeElement.querySelector('.setup-license-link')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('license');
  });

  it('renders the seven step-one controls', () => {
    expect(fixture.nativeElement.querySelectorAll('app-smp-field').length).toBe(7);
    expect(fixture.nativeElement.querySelectorAll('input, select').length).toBe(7);
  });

  it('assigns stable names to every control', () => {
    const host = fixture.nativeElement as HTMLElement;
    const names = Array.from(host.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]'))
      .map((control) => control.name);

    expect(names).toEqual(['companyName', 'country', 'language', 'displayName', 'address', 'phone', 'vatRate']);
  });

  it('marks company, country, and language as required', () => {
    for (const name of ['companyName', 'country', 'language']) {
      expect(fixture.nativeElement.querySelector(`[name="${name}"]`).required).toBeTrue();
    }
  });

  it('blocks submission when the company name is empty', () => {
    submitForm();

    expect(setupCompany).not.toHaveBeenCalled();
    expect(component.currentStep()).toBe(1);
  });

  it('blocks submission when VAT is outside its declared range', () => {
    enterCompanyName('Test company');
    const vat = fixture.nativeElement.querySelector('[name="vatRate"]') as HTMLInputElement;
    vat.value = '101';
    vat.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    submitForm();

    expect(setupCompany).not.toHaveBeenCalled();
    expect(vat.getAttribute('aria-invalid')).toBe('true');
    expect(vat.getAttribute('aria-describedby')).toBe('setup-vat-rate-error');
  });

  it('advances after a valid form submission', () => {
    enterCompanyName('Test company');

    submitForm(false);

    expect(setupCompany).toHaveBeenCalled();
    expect(component.currentStep()).toBe(2);
  });

  it('disables the next button while setup is loading', () => {
    setupCompany.and.returnValue(NEVER);
    enterCompanyName('Test company');

    submitForm();

    expect(component.loading()).toBeTrue();
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBeTrue();
  });

  it('updates the default VAT rate when the country changes', () => {
    const country = fixture.nativeElement.querySelector('[name="country"]') as HTMLSelectElement;
    country.value = 'FR';
    country.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(component.vatRate).toBe(vatForCountry('FR'));
  });

  it('shows the company error and associates it with the control', () => {
    submitForm();

    const company = fixture.nativeElement.querySelector('[name="companyName"]') as HTMLInputElement;
    const error = fixture.nativeElement.querySelector('#setup-company-error') as HTMLElement;
    expect(error).toBeTruthy();
    expect(error.textContent).toContain('setup_wizard.error_company');
    expect(company.getAttribute('aria-invalid')).toBe('true');
    expect(company.getAttribute('aria-describedby')).toBe(error.id);
  });

  describe('Draft restoration and currency resolution (FE-2.2.1)', () => {
    afterEach(() => {
      localStorage.removeItem('smp.setup.draft.v2');
    });

    it('resolves TND when country is TN and draft has no currency', () => {
      localStorage.setItem('smp.setup.draft.v2', JSON.stringify({
        step: 1,
        companyName: 'Boutique Tunis',
        country: 'TN',
      }));
      const newFixture = TestBed.createComponent(SetupWizardPage);
      const comp = newFixture.componentInstance;
      expect(comp.country).toBe('TN');
      expect(comp.currency).toBe('TND');
    });

    it('resolves EUR when country is FR and draft has no currency', () => {
      localStorage.setItem('smp.setup.draft.v2', JSON.stringify({
        step: 1,
        companyName: 'Boutique Paris',
        country: 'FR',
      }));
      const newFixture = TestBed.createComponent(SetupWizardPage);
      const comp = newFixture.componentInstance;
      expect(comp.country).toBe('FR');
      expect(comp.currency).toBe('EUR');
    });

    it('does not select a currency when country is unknown and draft has no currency (no fallback to TND)', () => {
      localStorage.setItem('smp.setup.draft.v2', JSON.stringify({
        step: 1,
        companyName: 'Boutique Inconnue',
        country: 'XX',
      }));
      const newFixture = TestBed.createComponent(SetupWizardPage);
      const comp = newFixture.componentInstance;
      expect(comp.country).toBe('XX');
      expect(comp.currency).toBe('');
    });

    it('preserves an explicit valid currency from draft even if country differs', () => {
      localStorage.setItem('smp.setup.draft.v2', JSON.stringify({
        step: 1,
        companyName: 'Boutique Export',
        country: 'TN',
        currency: 'CAD',
      }));
      const newFixture = TestBed.createComponent(SetupWizardPage);
      const comp = newFixture.componentInstance;
      expect(comp.country).toBe('TN');
      expect(comp.currency).toBe('CAD');
    });

    it('blocks submission when country is unknown and currency is empty', () => {
      localStorage.setItem('smp.setup.draft.v2', JSON.stringify({
        step: 1,
        companyName: 'Boutique Inconnue',
        country: 'XX',
      }));
      const newFixture = TestBed.createComponent(SetupWizardPage);
      const comp = newFixture.componentInstance;
      newFixture.detectChanges();

      comp.submitStep1();

      expect(setupCompany).not.toHaveBeenCalled();
      expect(comp.error()).toBeTruthy();
    });

    it('updates currency to EUR when country changes to FR, and to empty when country changes to unknown', () => {
      component.onCountryChange('FR');
      expect(component.currency).toBe('EUR');

      component.onCountryChange('XX');
      expect(component.currency).toBe('');
    });

    it('rejects and blocks step 1 submission when draft contains an invalid currency (XYZ)', () => {
      localStorage.setItem('smp.setup.draft.v2', JSON.stringify({
        step: 1,
        companyName: 'Boutique Invalide',
        country: 'TN',
        currency: 'XYZ',
      }));
      const newFixture = TestBed.createComponent(SetupWizardPage);
      const comp = newFixture.componentInstance;
      newFixture.detectChanges();

      expect(comp.currency).toBe('XYZ');

      comp.submitStep1();

      expect(setupCompany).not.toHaveBeenCalled();
      expect(comp.error()).toBeTruthy();
    });

    it('rejects and blocks final validation (step 4) even if state contains a non-empty but invalid currency', () => {
      component.currency = 'XYZ';
      component.submitStep4();

      expect(component.error()).toBeTruthy();
    });
  });
});
