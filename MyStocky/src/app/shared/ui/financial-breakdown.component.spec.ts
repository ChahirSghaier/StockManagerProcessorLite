import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { firstValueFrom, of } from 'rxjs';
import { CurrencyService } from '../../core/services/currency.service';
import { MoneyDecimal } from '../../core/utils/money-decimal';
import { FinancialBreakdownComponent, FinancialBreakdownData } from './financial-breakdown.component';

class FakeLoader implements TranslateLoader {
  getTranslation(lang: string) {
    return of({
      'financial_breakdown': {
        'tax_codes': {
          'TVA_19': lang === 'ar' ? 'الأداء العادي 19٪' : lang === 'en' ? 'Standard VAT 19%' : 'TVA normale 19 %',
          'EXO_0': lang === 'ar' ? 'معفى 0٪' : lang === 'en' ? 'Exempt 0%' : 'Exonéré 0 %',
        },
        'unit_price_ht': 'Prix unitaire HT',
        'total_ht': 'Total HT',
        'quantity': 'Quantité',
        'gross_ht': 'Brut HT',
        'discount': 'Remise',
        'net_ht': 'Net HT',
        'vat': 'TVA',
        'total_vat': 'Total TVA',
        'tax_breakdown': 'Ventilation fiscale',
        'tax_base': 'Base HT',
        'tax_amount': 'Montant TVA',
        'line_count': 'Lignes',
        'tax_detail_unavailable': 'Ventilation fiscale historique indisponible',
        'treatment': {
          'taxable': 'Taxable',
          'exempt': 'Exonérée',
          'zero_rated': 'Taux zéro',
          'not_applicable': 'Non applicable',
          'unknown': 'Traitement historique non renseigné',
        },
        'total_ttc': 'Total TTC',
        'no_vat': 'Sans TVA',
        'cost_ht': 'Coût historique HT',
        'profit_ht': 'Profit HT',
        'margin': 'Marge',
        'amount_unavailable': lang === 'ar' ? 'المبلغ التاريخي غير متاح' : lang === 'en' ? 'Historical amount unavailable' : 'Montant historique indisponible',
        'margin_unavailable': lang === 'ar' ? 'هامش الربح غير متوفر — لم يتم تسجيل التكلفة التاريخية' : lang === 'en' ? 'Margin unavailable — historical cost not recorded' : 'Marge indisponible — coût historique non enregistré',
      },
    });
  }
}

describe('FinancialBreakdownComponent', () => {
  let fixture: ComponentFixture<FinancialBreakdownComponent>;
  let component: FinancialBreakdownComponent;
  let translate: TranslateService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        FinancialBreakdownComponent,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [
        { provide: CurrencyService, useValue: { formatInCurrency: (amount: number | string | MoneyDecimal | null | undefined, code?: string | null) => {
          if (amount == null) return '—';
          const exact = amount instanceof MoneyDecimal ? amount.toString() : String(amount);
          return `${exact}${code ? ` ${code}` : ''}`;
        } } },
      ],
    }).compileComponents();

    translate = TestBed.inject(TranslateService);
    translate.use('fr');

    fixture = TestBed.createComponent(FinancialBreakdownComponent);
    component = fixture.componentInstance;
  });

  it('renders correctly with null data without throwing', () => {
    component.data = null;
    expect(() => fixture.detectChanges()).not.toThrow();
  });

  it('renders complete financial cascade accurately', () => {
    const data: FinancialBreakdownData = {
      unitPriceHT: 100,
      quantity: 10,
      grossHT: 1000,
      discountType: 'PERCENT',
      discountValue: 10,
      discountAmount: 100,
      netHT: 900,
      vatApplicable: true,
      vatRate: 19,
      vatAmount: 171,
      totalTTC: 1071,
      currency: 'EUR',
    };
    component.data = data;
    component.title = 'Récapitulatif Financier';
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Récapitulatif Financier');
    expect(text).toContain('Brut HT');
    expect(text).toContain('Remise');
    expect(text).toContain('Net HT');
    expect(text).toContain('TVA');
    expect(text).toContain('Total TTC');
  });

  it('does not infer an exemption from a legacy not-applicable flag', () => {
    const data: FinancialBreakdownData = {
      unitPriceHT: 50,
      quantity: 2,
      grossHT: 100,
      discountAmount: 0,
      netHT: 100,
      vatApplicable: false,
      vatAmount: 0,
      totalTTC: 100,
      taxSummary: [],
    };
    component.data = data;
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Ventilation fiscale historique indisponible');
    expect(text).not.toContain('Sans TVA');
  });

  it('renders single and multiple tax groups from the backend without deriving total VAT', () => {
    const data: FinancialBreakdownData = {
      totalHT: 100,
      vatAmount: 19,
      totalTTC: 119,
      currency: 'TND',
      taxSummary: [
        { taxCode: 'TVA_19', taxName: 'TVA standard', taxRate: 0.19, taxableBase: 50, taxAmount: 9.5, lineCount: 2, taxTreatment: 'TAXABLE' },
        { taxCode: 'EXO_0', taxName: 'Exonérée', taxRate: 0, taxableBase: 25, taxAmount: 0, lineCount: 1, taxTreatment: 'EXEMPT' },
        { taxCode: 'NA_0', taxName: 'Non applicable', taxRate: 0, taxableBase: 25, taxAmount: 0, lineCount: 3, taxTreatment: 'NOT_APPLICABLE' },
      ],
    };
    component.data = data;
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Total HT');
    expect(text).toContain('TVA normale 19 %');
    expect(text).toContain('TVA_19');
    expect(text).toContain('Exonérée');
    expect(text).toContain('Non applicable');
    expect(text).toContain('Lignes');
    expect(text).toContain('19 TND');
    expect(component.totalTaxAmount()).toBe(19);
  });

  it('localizes backend fiscal group names when the selected language changes', async () => {
    component.data = {
      totalHT: 15,
      vatAmount: 1.9,
      totalTTC: 16.9,
      taxSummary: [
        { taxCode: 'TVA_19', taxName: 'TVA Normale 19%', taxRate: 0.19, taxableBase: 10, taxAmount: 1.9, lineCount: 1, taxTreatment: 'TAXABLE' },
        { taxCode: 'EXO_0', taxName: 'Exonéré 0%', taxRate: 0, taxableBase: 5, taxAmount: 0, lineCount: 1, taxTreatment: 'EXEMPT' },
      ],
    };
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('TVA normale 19 %');
    expect(fixture.nativeElement.textContent).toContain('Exonéré 0 %');
    expect(fixture.nativeElement.textContent).not.toContain('TVA Normale 19%');

    await firstValueFrom(translate.use('ar'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('الأداء العادي 19٪');
    expect(fixture.nativeElement.textContent).toContain('معفى 0٪');
    expect(fixture.nativeElement.textContent).not.toContain('Exonéré 0%');
  });

  it('preserves an unknown backend tax name and code instead of inferring a label from its rate', () => {
    component.data = {
      totalHT: 10,
      totalTTC: 10,
      taxSummary: [
        { taxCode: 'CUSTOM_ZERO', taxName: 'Custom historical tax', taxRate: 0, taxableBase: 10, taxAmount: 0, lineCount: 1, taxTreatment: 'NOT_APPLICABLE' },
      ],
    };
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Custom historical tax');
    expect(fixture.nativeElement.textContent).toContain('CUSTOM_ZERO');
    expect(fixture.nativeElement.textContent).toContain('Non applicable');
    expect(fixture.nativeElement.textContent).not.toContain('Exonérée');
  });

  it('renders historical cost, profit, and margin when provided', () => {
    const data: FinancialBreakdownData = {
      netHT: 1000,
      totalTTC: 1190,
      costHT: 750,
      profitHT: 250,
      marginPct: 25.0,
      currency: 'TND',
    };
    component.data = data;
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Coût historique HT');
    expect(text).toContain('Profit HT');
    expect(text).toContain('Marge');
    expect(text).toContain('25.0%');
  });

  it('renders unavailable placeholder when costHT is null', () => {
    const data: FinancialBreakdownData = {
      netHT: 1000,
      totalTTC: 1190,
      costHT: null,
      profitHT: null,
      marginPct: null,
    };
    component.data = data;
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Montant historique indisponible');
    expect(text).toContain('Marge indisponible — coût historique non enregistré');
    expect(fixture.nativeElement.querySelector('.fb-row.cost .fb-value')?.textContent).toContain('Montant historique indisponible');
  });

  it('keeps missing money distinct from an explicitly configured zero', () => {
    expect(component.formatMoney(null)).toBe('—');
    expect(component.formatMoney(0)).toBe('0');
    expect(component.formatMoney('0')).toBe('0');
    expect(component.formatMoney('10.001')).toBe('10.001');
  });

  it('renders backend decimal strings exactly and preserves zero in the financial summary', () => {
    component.data = {
      totalHT: '10.001',
      vatAmount: '0.001',
      totalTTC: '10.002',
      costHT: '0',
      profitHT: '10.001',
      marginPct: 100,
      currency: 'TND',
    };
    fixture.detectChanges();

    expect(component.totalTaxAmount()).toBe('0.001');
    expect(fixture.nativeElement.querySelector('.fb-row.cost .fb-value')?.textContent.trim()).toBe('0 TND');
    expect(fixture.nativeElement.querySelector('.fb-total-amount')?.textContent.trim()).toBe('10.002 TND');
    expect(fixture.nativeElement.textContent).toContain('10.001 TND');
  });

  it('localizes unavailable amounts for English and Arabic layouts', async () => {
    component.data = { costHT: null, profitHT: null, marginPct: null, totalTTC: null };
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Montant historique indisponible');
    await firstValueFrom(translate.use('en'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Historical amount unavailable');
    await firstValueFrom(translate.use('ar'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('المبلغ التاريخي غير متاح');
  });

  it('does not aggregate tax groups when the backend total VAT is missing', () => {
    component.data = {
      totalTTC: 10,
      taxSummary: [
        { taxCode: 'A', taxName: 'A', taxRate: 0.1, taxableBase: 100, taxAmount: 10, lineCount: 1, taxTreatment: 'TAXABLE' },
      ],
    };
    expect(component.totalTaxAmount()).toBeNull();
  });

  it('keeps long fiscal group details within a narrow container', () => {
    component.data = {
      totalHT: 123456789.123,
      vatAmount: 9876543.21,
      totalTTC: 133333332.333,
      taxSummary: [
        {
          taxCode: 'HISTORICAL_TAX_CODE_WITH_LONG_IDENTIFIER',
          taxName: 'Historical tax treatment with a long descriptive name',
          taxRate: 0.19,
          taxableBase: 123456789.123,
          taxAmount: 9876543.21,
          lineCount: 1234,
          taxTreatment: 'TAXABLE',
        },
      ],
    };
    fixture.detectChanges();
    const breakdown = fixture.nativeElement.querySelector('.financial-breakdown') as HTMLElement;
    const taxRow = fixture.nativeElement.querySelector('.fb-tax-row') as HTMLElement;
    breakdown.style.width = '280px';

    expect(taxRow.scrollWidth).toBeLessThanOrEqual(taxRow.clientWidth);
  });
});
