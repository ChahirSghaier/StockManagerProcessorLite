import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PriceDisplayComponent } from './price-display.component';
import { CurrencyService } from '../../core/services/currency.service';
import { LocalConfigService } from '../../core/services/local-config.service';
import { MoneyDecimal } from '../../core/utils/money-decimal';
import {
  absentMoney,
  zeroMoney,
  qualifiedMoney,
  legacyUnknownMoney,
} from '../../core/models/money.model';

describe('PriceDisplayComponent (FE-2.1)', () => {
  let fixture: ComponentFixture<PriceDisplayComponent>;
  let component: PriceDisplayComponent;
  let activeConfig: { currency?: string } | null;

  beforeEach(async () => {
    activeConfig = { currency: 'TND' };
    await TestBed.configureTestingModule({
      imports: [PriceDisplayComponent],
      providers: [
        CurrencyService,
        { provide: LocalConfigService, useValue: { config: () => activeConfig } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PriceDisplayComponent);
    component = fixture.componentInstance;
  });

  describe('Tri-state: ABSENT vs CONFIGURED_ZERO vs QUALIFIED vs LEGACY_UNKNOWN', () => {
    it('renders absent placeholder when value is null or undefined (never flattens to 0)', () => {
      component.value = null;
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-absent')?.textContent?.trim()).toBe('—');
      expect(el.querySelector('.badge-legacy')).toBeNull();
      expect(el.querySelector('.badge-basis')).toBeNull();
    });

    it('renders absent placeholder when value is an ABSENT MoneyAmount', () => {
      component.value = absentMoney('TND', 'HT');
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-absent')?.textContent?.trim()).toBe('—');
    });

    it('renders custom emptyLabel when configured', () => {
      component.value = null;
      component.emptyLabel = 'Non renseigné';
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-absent')?.textContent?.trim()).toBe('Non renseigné');
    });

    it('renders configured zero with currency and is-zero class', () => {
      component.value = zeroMoney('TND', 'HT');
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const valEl = el.querySelector('.price-value');
      expect(valEl?.textContent?.trim()).toBe('0,000 DT');
      expect(valEl?.classList.contains('is-zero')).toBeTrue();
      expect(el.querySelector('.price-absent')).toBeNull();
    });

    it('renders qualified money with currency and optional tax basis', () => {
      component.value = qualifiedMoney(MoneyDecimal.fromString('49.900'), 'TND', 'TTC');
      component.showTaxBasis = true;
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-value')?.textContent?.trim()).toBe('49,900 DT');
      const basisBadge = el.querySelector('.badge-basis');
      expect(basisBadge?.textContent?.trim()).toBe('TTC');
      expect(basisBadge?.classList.contains('basis-ttc')).toBeTrue();
      expect(el.querySelector('.badge-legacy')).toBeNull();
    });

    it('renders qualified HT basis correctly', () => {
      component.value = qualifiedMoney(MoneyDecimal.fromString('100.000'), 'TND', 'HT');
      component.showTaxBasis = true;
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-value')?.textContent?.trim()).toBe('100,000 DT');
      const basisBadge = el.querySelector('.badge-basis');
      expect(basisBadge?.textContent?.trim()).toBe('HT');
      expect(basisBadge?.classList.contains('basis-ht')).toBeTrue();
    });

    it('renders legacy unknown money with a warning badge', () => {
      component.value = legacyUnknownMoney(MoneyDecimal.fromString('29.99'), 'EUR');
      component.showTaxBasis = true;
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-value')?.textContent?.trim()).toBe('29,99 €');
      const legacyBadge = el.querySelector('.badge-legacy');
      expect(legacyBadge).not.toBeNull();
      expect(legacyBadge?.textContent?.trim()).toBe('Non qualifié');
      // LEGACY_UNKNOWN does not render a tax basis badge
      expect(el.querySelector('.badge-basis')).toBeNull();
    });

    it('preserves negative large values and TND precision without rounding', () => {
      component.value = legacyUnknownMoney(
        MoneyDecimal.fromString('-12345678901234567890.125'),
        'TND',
      );
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const formatted = el.querySelector('.price-value')?.textContent?.trim() ?? '';
      expect(formatted.startsWith('-')).toBeTrue();
      expect(formatted).toContain(',125 DT');
      expect(el.querySelector('.badge-legacy')).not.toBeNull();
    });

    it('renders a large qualified TND reference exactly to three decimals with its basis', () => {
      component.value = qualifiedMoney(
        MoneyDecimal.fromString('9007199254740.993'),
        'TND',
        'HT',
      );
      component.showTaxBasis = true;
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const formatted = el.querySelector('.price-value')?.textContent?.trim() ?? '';
      expect(formatted.replace(/\s/g, '')).toBe('9007199254740,993DT');
      expect(el.querySelector('.badge-basis')?.textContent?.trim()).toBe('HT');
    });

    it('renders legacy unknown money without currency without arbitrarily assigning company currency', () => {
      component.value = legacyUnknownMoney(MoneyDecimal.fromString('29.99'), null);
      component.showTaxBasis = true;
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      // Active config is TND, but this amount has null currency: MUST NOT invent DT or $!
      expect(el.querySelector('.price-value')?.textContent?.trim()).toBe('29,99');
      const legacyBadge = el.querySelector('.badge-legacy');
      expect(legacyBadge).not.toBeNull();
      expect(legacyBadge?.textContent?.trim()).toBe('Non qualifié');
      expect(el.querySelector('.badge-basis')).toBeNull();
    });
  });

  describe('Backward compatibility with primitive inputs', () => {
    it('formats a primitive number with active company currency', () => {
      component.value = 15.25;
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-value')?.textContent?.trim()).toBe('15,250 DT');
    });

    it('formats a primitive number with explicit currency override', () => {
      component.value = 15.25;
      component.currency = 'EUR';
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-value')?.textContent?.trim()).toBe('15,25 €');
    });

    it('formats a numeric string correctly', () => {
      component.value = '2500';
      component.currency = 'XOF';
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.price-value')?.textContent?.trim()).toBe('2 500 CFA');
    });

    it('supports explicit taxBasis input on primitive values', () => {
      component.value = 100;
      component.taxBasis = 'HT';
      component.showTaxBasis = true;
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.badge-basis')?.textContent?.trim()).toBe('HT');
    });
  });
});
