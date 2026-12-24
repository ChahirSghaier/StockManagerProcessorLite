import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { PaymentStatusTrackerComponent } from './payment-status-tracker.component';

function createComponent() {
  const onLangChange = new Subject<{ lang: string }>();
  let currentLang = 'fr';
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LocalConfigService,
        useValue: { config: () => ({ currency: 'TND' }) },
      },
      CurrencyService,
      {
        provide: TranslateService,
        useValue: {
          instant: (key: string) => `${currentLang}:${key}`,
          onLangChange,
          setLang: (lang: string) => {
            currentLang = lang;
            onLangChange.next({ lang });
          },
        },
      },
    ],
  });

  return {
    component: TestBed.runInInjectionContext(() => new PaymentStatusTrackerComponent()),
    translate: TestBed.inject(TranslateService) as TranslateService & { setLang: (lang: string) => void },
  };
}

describe('PaymentStatusTrackerComponent', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('renders canonical PAID status as settled', () => {
    const { component } = createComponent();
    component.total = 11.9;
    component.paid = 11.9;
    component.remaining = 0;
    component.status = 'PAID';

    expect(component.statusLabel()).toBe('fr:invoices.payment_tracker.status_paid');
    expect(component.statusDescription()).toBe('fr:invoices.payment_tracker.desc_paid');
    expect(component.isPaid()).toBeTrue();
  });

  it('renders canonical PARTIALLY_PAID status as an in-progress payment', () => {
    const { component } = createComponent();
    component.total = 11.9;
    component.paid = 5;
    component.remaining = 6.9;
    component.status = 'PARTIALLY_PAID';

    expect(component.statusLabel()).toBe('fr:invoices.payment_tracker.status_partial');
    expect(component.statusDescription()).toBe('fr:invoices.payment_tracker.desc_partial');
    expect(component.isPartiallyPaid()).toBeTrue();
    expect(component.isPaid()).toBeFalse();
  });

  it('continues to support legacy French payment statuses', () => {
    const { component } = createComponent();
    component.total = 11.9;
    component.paid = 11.9;
    component.remaining = 0;
    component.status = 'PAYE';

    expect(component.statusLabel()).toBe('fr:invoices.payment_tracker.status_paid');
    expect(component.statusDescription()).toBe('fr:invoices.payment_tracker.desc_paid');
  });

  it('updates status and timeline translations when the language changes', () => {
    const { component, translate } = createComponent();
    component.total = 11.9;
    component.paid = 11.9;
    component.remaining = 0;
    component.status = 'PAID';

    expect(component.statusLabel()).toBe('fr:invoices.payment_tracker.status_paid');
    expect(component.timelineSteps()[0].title).toBe('fr:invoices.payment_tracker.step1_title');

    translate.setLang('ar');

    expect(component.statusLabel()).toBe('ar:invoices.payment_tracker.status_paid');
    expect(component.statusDescription()).toBe('ar:invoices.payment_tracker.desc_paid');
    expect(component.timelineSteps()[0].title).toBe('ar:invoices.payment_tracker.step1_title');
  });

  it('recognizes canonical payment statuses even when the amounts are unavailable', () => {
    const { component } = createComponent();
    component.total = 0;
    component.paid = 0;
    component.status = 'PAID';

    expect(component.isPaid()).toBeTrue();

    component.status = 'PARTIALLY_PAID';

    expect(component.isPartiallyPaid()).toBeTrue();
  });
});
