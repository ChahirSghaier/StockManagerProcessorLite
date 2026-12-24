import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import { NEVER, of } from 'rxjs';
import { MoneyDecimal } from '../../core/utils/money-decimal';
import { NumericPadComponent } from './numeric-pad.component';
import { PaymentSummaryComponent } from './payment-summary.component';

describe('PaymentSummaryComponent numeric pad integration', () => {
  let fixture: ComponentFixture<PaymentSummaryComponent>;
  let component: PaymentSummaryComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaymentSummaryComponent],
      providers: [{
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: NEVER,
          onTranslationChange: NEVER,
          onFallbackLangChange: NEVER,
          get: (key: string) => of(key),
          instant: (key: string) => key,
        },
      }],
    }).compileComponents();
    fixture = TestBed.createComponent(PaymentSummaryComponent);
    component = fixture.componentInstance;
    component.currencySvc = {
      format: (value) => value == null ? '—' : `${value} DT`,
      formatRaw: (value) => new Intl.NumberFormat('fr-TN-u-nu-latn', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value),
      locale: () => 'fr-TN-u-nu-latn',
      decimals: () => 3,
      symbol: () => 'DT',
    };
    component.receivedAmount = 18.2;
    fixture.detectChanges();
  });

  it('configures a MONEY pad from the existing currency formatter and precision', () => {
    const pad = fixture.debugElement.query(By.directive(NumericPadComponent))?.componentInstance as NumericPadComponent;

    expect(pad).toBeTruthy();
    expect(pad.mode).toBe('MONEY');
    expect(pad.value).toBe(18.2);
    expect(pad.displayValue).toBe('18,200');
    expect(pad.unit).toBe('DT');
    expect(pad.maxFractionDigits).toBe(3);
    expect(pad.max).withContext('le paiement espèces autorise un montant reçu supérieur pour rendre la monnaie').toBeNull();
  });

  it('emits a numeric amount to the parent and keeps payment totals outside the pad', () => {
    const amountChange = spyOn(component.receivedAmountChange, 'emit');
    const digitThree = fixture.nativeElement.querySelector('.pad-key') as HTMLButtonElement;
    digitThree.click();

    expect(amountChange).toHaveBeenCalledWith(1);
    expect(component.receivedAmount).toBe(18.2, 'le pavé émet la saisie et le parent reste propriétaire de sa valeur');
  });

  it('shows backend-confirmed total, paid amount, and outstanding balance before accepting payment', () => {
    fixture.componentRef.setInput('totalAmount', 100);
    fixture.componentRef.setInput('paidAmount', 40);
    fixture.componentRef.setInput('balanceBeforePayment', 60);
    fixture.detectChanges();

    const overview = fixture.nativeElement.querySelector('.ps-balance-overview') as HTMLElement;
    expect(overview.textContent).toContain('100 DT');
    expect(overview.textContent).toContain('40 DT');
    expect(overview.textContent).toContain('60 DT');
  });

  it('displays an exact received MoneyDecimal and disables the numeric pad until manual editing', () => {
    const exact = MoneyDecimal.fromString('9007199254740993.001');
    fixture.componentRef.setInput('receivedAmount', 1);
    fixture.componentRef.setInput('exactReceivedAmount', exact);
    fixture.componentRef.setInput('exactReceivedCurrency', 'TND');
    fixture.detectChanges();

    const pad = fixture.debugElement.query(By.directive(NumericPadComponent))?.componentInstance as NumericPadComponent;
    expect(component.formatReceivedAmount()).toBe('9007199254740993.001 TND');
    expect(pad.displayValue).toBe('9007199254740993.001 TND');
    expect(pad.disabled).toBeTrue();
  });

  it('disables exact payment for zero and unavailable totals', () => {
    const exactButton = (): HTMLButtonElement => fixture.nativeElement.querySelector('.ps-actions button');

    fixture.componentRef.setInput('totalAmount', 0);
    fixture.detectChanges();
    expect(exactButton().disabled).toBeTrue();

    fixture.componentRef.setInput('totalAmount', null as never);
    fixture.detectChanges();
    expect(exactButton().disabled).toBeTrue();
  });

  it('keeps the invoice consultation action available after a failed payment', () => {
    fixture.componentRef.setInput('transactionState', 'failed');
    fixture.detectChanges();
    const viewInvoice = spyOn(component.viewInvoice, 'emit');
    const actions = fixture.nativeElement.querySelectorAll('.ps-state-failed .ps-state-action') as NodeListOf<HTMLButtonElement>;

    expect(actions.length).toBe(2);
    actions[1].click();
    expect(viewInvoice).toHaveBeenCalledTimes(1);
  });

  it('shows paid totals and explicit zero balance from the returned invoice', () => {
    fixture.componentRef.setInput('transactionState', 'paid');
    fixture.componentRef.setInput('totalAmount', MoneyDecimal.fromString('10.001'));
    fixture.componentRef.setInput('paidAmount', MoneyDecimal.fromString('10.001'));
    fixture.componentRef.setInput('remaining', MoneyDecimal.ZERO);
    fixture.detectChanges();

    const grid = fixture.nativeElement.querySelector('.ps-state-paid .ps-state-grid') as HTMLElement;
    expect(grid.textContent).toContain('10.001 DT');
    expect(grid.textContent).toContain('0 DT');
  });

  it('shows the exact backend-confirmed total, paid amount, and remainder for a partial payment', () => {
    fixture.componentRef.setInput('transactionState', 'partial');
    fixture.componentRef.setInput('totalAmount', MoneyDecimal.fromString('30.004'));
    fixture.componentRef.setInput('paidAmount', MoneyDecimal.fromString('10.001'));
    fixture.componentRef.setInput('remaining', MoneyDecimal.fromString('20.003'));
    fixture.detectChanges();

    const grid = fixture.nativeElement.querySelector('.ps-state-partial .ps-state-grid') as HTMLElement;
    expect(grid.textContent).toContain('30.004 DT');
    expect(grid.textContent).toContain('10.001 DT');
    expect(grid.textContent).toContain('20.003 DT');
  });

  it('shows unavailable values for an incomplete pending invoice response instead of zero', () => {
    fixture.componentRef.setInput('transactionState', 'pending');
    fixture.componentRef.setInput('totalAmount', null);
    fixture.componentRef.setInput('paidAmount', null);
    fixture.componentRef.setInput('remaining', null);
    fixture.componentRef.setInput('totalAfterRemise', null);
    fixture.componentRef.setInput('remiseAmount', null);
    fixture.detectChanges();

    const grid = fixture.nativeElement.querySelector('.ps-state-pending .ps-state-grid') as HTMLElement;
    expect(grid.textContent).toContain('—');
    expect(grid.textContent).not.toContain('0 DT');
  });
});
