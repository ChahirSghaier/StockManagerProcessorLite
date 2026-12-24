import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { BackendHealthService } from '../../../core/services/backend-health.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { TranslationService } from '../../../core/services/translation.service';
import { SetupRepository } from '../../../core/repositories/setup.repository';
import { SetupWizardPage } from './setup-wizard.page';

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) {
    return of({});
  }
}

describe('SetupWizardPage walkthrough (S24-X.2)', () => {
  let fixture: ComponentFixture<SetupWizardPage>;
  let component: SetupWizardPage;

  beforeEach(async () => {
    localStorage.removeItem('smp.setup.draft.v2');
    const healthState = signal('FAILED');

    await TestBed.configureTestingModule({
      imports: [
        SetupWizardPage,
        NoopAnimationsModule,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [
        { provide: SetupRepository, useValue: { setupCompany: jasmine.createSpy('setupCompany').and.returnValue(of({})) } },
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
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: ActivatedRoute, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SetupWizardPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.companyName = 'Test company';
    component.storeLocationName = 'Main store';
    component.addAisle();
    component.addAisle();
    component.aisles[0].label = 'Produce';
    component.aisles[1].label = 'Tools';
    component.currentStep.set(3);
  });

  it('renders step 3, advances locally while offline, and preserves values when returning', () => {
    expect(() => fixture.detectChanges()).not.toThrow();

    const host = fixture.nativeElement as HTMLElement;
    expect(component.currentStep()).toBe(3);
    expect(component.aisles.length).toBe(2);
    expect(host.querySelectorAll('.aisle-row').length).toBe(2);
    const names = Array.from(host.querySelectorAll<HTMLInputElement>('input')).map(control => control.name);
    expect(names).toEqual(['storeLocationName', 'aisle-0', 'aisle-1']);
    expect(host.querySelector('[name="storeLocationName"]')?.getAttribute('placeholder')).toBe('Test company');
    expect((host.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBeFalse();

    (host.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(component.currentStep()).toBe(4);
    component.prevStep();
    fixture.detectChanges();
    expect(component.currentStep()).toBe(3);
    expect(component.storeLocationName).toBe('Main store');
    expect(component.aisles.map(aisle => aisle.label)).toEqual(['Produce', 'Tools']);
  });
});
