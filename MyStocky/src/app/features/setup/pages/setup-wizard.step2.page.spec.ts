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

describe('SetupWizardPage step 2 (S24-X.1ter)', () => {
  let fixture: ComponentFixture<SetupWizardPage>;
  let component: SetupWizardPage;

  beforeEach(async () => {
    localStorage.removeItem('smp.setup.draft.v2');
    const healthState = signal('READY');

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
    component.currentStep.set(2);
  });

  it('renders without NG01352 and registers the three admin controls by name', () => {
    expect(() => fixture.detectChanges()).not.toThrow();

    const host = fixture.nativeElement as HTMLElement;
    const names = Array.from(host.querySelectorAll<HTMLInputElement>('[name]'))
      .map((control) => control.name);
    expect(names).toEqual(['adminName', 'adminUsername', 'adminPassword']);
  });
});
