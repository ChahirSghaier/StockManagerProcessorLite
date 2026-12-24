import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { CompanyService } from '../../../core/services/company.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { ProductSummary } from '../../products/models/product.model';
import { InvoiceLineDraft } from '../models/invoice.model';
import { PricingResolver } from '../services/pricing-resolver.service';
import { ServiceRegistry } from '../services/service-registry.service';
import { LocationSelectorComponent } from '../../../shared/business-selectors/location-selector/location-selector.component';
import { QuantityEditorComponent } from '../../../shared/ui/quantity-editor/quantity-editor.component';
import { InvoiceBusinessItemComponent } from './invoice-business-item.component';

@Component({ selector: 'app-quantity-editor', standalone: true, template: '' })
class QuantityEditorStub {
  @Input() value = 0;
  @Input() min = 0;
  @Input() step = 1;
  @Input() disabled = false;
  @Input() quantityLabel = '';
  @Input() incrementLabel = '';
  @Input() decrementLabel = '';
  @Output() valueChange = new EventEmitter<number>();
  @Output() increment = new EventEmitter<void>();
  @Output() decrement = new EventEmitter<void>();
  @Output() enter = new EventEmitter<void>();
}

@Component({ selector: 'app-location-selector', standalone: true, template: '' })
class LocationSelectorStub {
  @Input() selectedCode: string | null = null;
  @Input() selectedLabel = '';
  @Input() placeholder = '';
  @Input() stockMap: Record<string, number> | null = null;
  @Output() locationSelected = new EventEmitter<{ code: string; label: string }>();
}

describe('InvoiceBusinessItemComponent pricing UX', () => {
  let fixture: ComponentFixture<InvoiceBusinessItemComponent>;

  const translations: Record<string, string> = {
    'invoices.business_item.unit': 'Unité',
    'invoices.business_item.price_label_ttc': 'Prix de vente TTC',
    'invoices.business_item.price_unavailable': 'Tarif indisponible',
    'invoices.business_item.quantity_label': 'Quantité',
    'invoices.business_item.increment_quantity': 'Augmenter la quantité',
    'invoices.business_item.decrement_quantity': 'Diminuer la quantité',
    'invoices.business_item.stock_conversion_unavailable': 'Conversion du stock indisponible',
    'invoices.business_item.stock_unknown': 'Stock inconnu',
    'financial_breakdown.amount_unavailable': 'Indisponible',
    'invoices.business_item.conversion_unavailable': 'Conversion indisponible pour cette unité',
    'invoices.business_item.unit_labels.piece': 'Pièce',
    'invoices.business_item.unit_labels.packet': 'Pack de 6',
    'invoices.business_item.unit_labels.carton': 'Carton',
    'invoices.sale_page.unit_locked_hint': "L'unité est imposée par les règles de vente applicables.",
  };

  const translateText = (key: string, params?: Record<string, unknown>): string => {
    if (key === 'invoices.business_item.unit_price_missing') {
      return `Aucun tarif TTC configuré pour l’unité « ${params?.['unit']} »`;
    }
    if (key === 'invoices.business_item.stock_quantity') return `${params?.['qty']} dispo`;
    return translations[key] ?? key;
  };

  beforeEach(async () => {
    const translate = {
      currentLang: 'fr',
      getCurrentLang: () => 'fr',
      getFallbackLang: () => 'en',
      onLangChange: of({ lang: 'fr' }),
      onTranslationChange: of({}),
      onDefaultLangChange: of({}),
      onFallbackLangChange: of({}),
      instant: translateText,
      get: (key: string, params?: Record<string, unknown>) => of(translateText(key, params)),
      stream: (key: string, params?: Record<string, unknown>) => of(translateText(key, params)),
    };

    await TestBed.configureTestingModule({
      imports: [InvoiceBusinessItemComponent],
      providers: [
        { provide: TranslateService, useValue: translate },
        { provide: CompanyService, useValue: { currency: 'TND', format: (amount: number) => `${amount.toFixed(3)} TND` } },
        { provide: CurrencyService, useValue: {
          symbol: () => 'TND',
          format: (amount: number | MoneyDecimal | null) => amount == null
            ? '—'
            : `${amount instanceof MoneyDecimal ? amount.toString() : amount.toFixed(3)} TND`,
        } },
        { provide: ServiceRegistry, useValue: { getIcon: () => null } },
      ],
    }).overrideComponent(InvoiceBusinessItemComponent, {
      remove: { imports: [QuantityEditorComponent, LocationSelectorComponent] },
      add: { imports: [QuantityEditorStub, LocationSelectorStub] },
    }).compileComponents();
  });

  async function render(line: InvoiceLineDraft, lineSubtotal: number | MoneyDecimal | null = null): Promise<void> {
    fixture = TestBed.createComponent(InvoiceBusinessItemComponent);
    fixture.componentRef.setInput('line', line);
    fixture.componentRef.setInput('lineSubtotal', lineSubtotal);
    fixture.componentRef.setInput('index', 0);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('shows the selected sale unit and its TTC, then refreshes the TTC when the unit changes', async () => {
    const line = {
      productId: 'p-1', designation: 'Boisson', unit: 'PACKET', quantity: 1, unitPrice: 10,
      unitPriceUnavailable: false, baseUnit: 'PIECE', salesAllowedUnits: ['PIECE', 'PACKET'],
      pricingSchemaVersion: 1, unitPricingSchemaVersion: 1, baseSalePriceLegacy: 2,
      salePricesByUnit: { piece: 2, packet: 10 }, unitLabelsByCode: {},
    } as InvoiceLineDraft;
    await render(line);
    const resolver = new PricingResolver();
    fixture.componentInstance.unitChanged.subscribe(() => resolver.applyDraftUnitPricing(line));

    const selector = fixture.nativeElement.querySelector('app-unit-selector select') as HTMLSelectElement;
    const options = Array.from(selector.options).map((option) => option.textContent?.trim());
    expect(selector.value).toBe('PACKET');
    expect(options).toEqual(['Pièce', 'Pack de 6']);
    expect(fixture.nativeElement.querySelector('.price-title').textContent.trim()).toBe('Prix de vente TTC');
    expect(fixture.nativeElement.querySelector('.sale-price-field')).not.toBeNull();
    expect((fixture.nativeElement.querySelector('app-price-cell input') as HTMLInputElement).value).toBe('10');

    selector.value = 'PIECE';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(line.unit).toBe('PIECE');
    expect(line.unitPrice).toBe(2);
    expect((fixture.nativeElement.querySelector('app-price-cell input') as HTMLInputElement).value).toBe('2');
  });

  it('shows the exact line subtotal and keeps an explicit zero distinct from unavailable', async () => {
    await render({ productId: 'p-1', designation: 'Boisson', unit: 'PIECE', quantity: 2, unitPrice: null } as InvoiceLineDraft,
      MoneyDecimal.fromString('20.002'));
    expect(fixture.nativeElement.querySelector('.cart-line-subtotal strong').textContent.trim()).toBe('20.002 TND');

    fixture.componentRef.setInput('lineSubtotal', MoneyDecimal.ZERO);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cart-line-subtotal strong').textContent.trim()).toBe('0 TND');
    expect(fixture.nativeElement.querySelector('.cart-line-subtotal strong').textContent).not.toContain('Indisponible');

    fixture.componentRef.setInput('lineSubtotal', null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cart-line-subtotal strong').textContent.trim()).toBe('Indisponible');
  });

  it('distinguishes stock with no data from a known zero balance', async () => {
    await render({ productId: 'p-1', designation: 'Produit inconnu', unit: 'PIECE', quantity: 1, unitPrice: 2 } as InvoiceLineDraft);
    expect(fixture.componentInstance.stockIsUnknown()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.stock-badge.unknown').textContent.trim()).toBe('Stock inconnu');

    fixture.destroy();
    await render({
      productId: 'p-1', designation: 'Unité sans données', unit: 'PIECE', quantity: 1, unitPrice: 2,
      stockByUnit: { CARTON: [] }, stockAvailabilitySummary: '4',
    } as InvoiceLineDraft);
    expect(fixture.componentInstance.stockIsUnknown()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.stock-badge.unknown').textContent.trim()).toBe('Stock inconnu');

    fixture.destroy();
    await render({
      productId: 'p-1', designation: 'Produit épuisé', unit: 'PIECE', quantity: 1, unitPrice: 2,
      stockByUnit: { PIECE: [] }, stockAvailabilitySummary: '0',
    } as InvoiceLineDraft);
    expect(fixture.componentInstance.stockIsZero()).toBeTrue();
    expect(fixture.componentInstance.stockIsLow()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.stock-badge.zero').textContent.trim()).toBe('0 dispo');
  });

  it('does not render sale-cart subtotals in purchase mode', async () => {
    await render({ productId: 'p-1', designation: 'Produit', unit: 'PIECE', quantity: 1, unitPrice: 2 } as InvoiceLineDraft,
      MoneyDecimal.fromString('2'));
    fixture.componentRef.setInput('mode', 'purchase');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.cart-line-subtotal')).toBeNull();
  });

  it('passes localized accessible quantity labels to the quantity controls', async () => {
    await render({
      productId: 'p-1', designation: 'Boisson', unit: 'PIECE', quantity: 1, unitPrice: 2,
      unitPriceUnavailable: false, salesAllowedUnits: ['PIECE'],
    } as InvoiceLineDraft);

    const quantityEditor = fixture.debugElement.query((node) => node.name === 'app-quantity-editor');
    expect(quantityEditor.componentInstance.quantityLabel).toBe('Quantité');
    expect(quantityEditor.componentInstance.incrementLabel).toBe('Augmenter la quantité');
    expect(quantityEditor.componentInstance.decrementLabel).toBe('Diminuer la quantité');
  });

  it('does not bypass the POS locked-unit policy when multiple units are allowed', async () => {
    const line = {
      productId: 'p-1', designation: 'Boisson', unit: 'PACKET', quantity: 1, unitPrice: 10,
      unitPriceUnavailable: false, baseUnit: 'PIECE', salesAllowedUnits: ['PIECE', 'PACKET'],
      productContext: { unitRules: { lockedUnit: true, defaultUnit: 'PACKET' } },
      salePricesByUnit: { piece: 2, packet: 10 }, unitLabelsByCode: {},
    } as unknown as InvoiceLineDraft;
    await render(line);

    const selector = fixture.nativeElement.querySelector('app-unit-selector select') as HTMLSelectElement;
    expect(selector.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('.unit-locked-hint')?.textContent.trim())
      .toBe("L'unité est imposée par les règles de vente applicables.");
    expect(selector.getAttribute('aria-describedby')).toBe('invoice-unit-locked-hint-0');

    selector.value = 'PIECE';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(line.unit).toBe('PACKET');
    expect(line.unitPrice).toBe(10);
  });

  it('shows a blocking message and no editable price when the selected unit has no TTC tariff', async () => {
    await render({
      productId: 'p-1', designation: 'Boisson', unit: 'CARTON', quantity: 1, unitPrice: null,
      unitPriceUnavailable: true, baseUnit: 'PIECE', salesAllowedUnits: ['PIECE', 'CARTON'],
      salePricesByUnit: { piece: 2 }, unitLabelsByCode: {},
    } as InvoiceLineDraft);

    const selector = fixture.nativeElement.querySelector('app-unit-selector select') as HTMLSelectElement;
    expect(selector.value).toBe('CARTON');
    expect(fixture.nativeElement.querySelector('app-price-cell input')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-price-cell').textContent).toContain('Tarif indisponible');
    const error = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(error.textContent).toContain('Aucun tarif TTC configuré');
    expect(error.textContent).toContain('Carton');
  });

  it('does not repopulate units from the product hierarchy when the POS allow-list is explicitly empty', async () => {
    await render({
      productId: 'p-1', designation: 'Boisson', unit: 'CARTON', quantity: 1, unitPrice: 10,
      unitPriceUnavailable: false, baseUnit: 'PIECE', salesAllowedUnits: [],
      availableUnits: ['PIECE', 'CARTON'],
      productContext: { unitRules: { allowedUnits: [] } } as any,
    } as InvoiceLineDraft);

    const selector = fixture.nativeElement.querySelector('app-unit-selector select') as HTMLSelectElement;
    expect(Array.from(selector.options).filter((option) => option.value)).toEqual([]);
    expect(fixture.componentInstance.unitOptions()).toEqual([]);
    expect(fixture.componentInstance.unitIsNotAllowed()).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('invoices.validation.unit_not_allowed');
  });

  it('shows unavailable conversion instead of implying a factor of one', async () => {
    const line = {
      productId: 'p-1', designation: 'Boisson', unit: 'CARTON', quantity: 1, unitPrice: null,
      unitPriceUnavailable: true, baseUnit: 'PIECE', factorToBaseByUnit: {},
      salesAllowedUnits: ['PIECE', 'CARTON'], salePricesByUnit: {}, unitLabelsByCode: {},
    } as InvoiceLineDraft;
    await render(line);

    expect(fixture.componentInstance.conversionHint()).toBe('Conversion indisponible pour cette unité');
  });

  it('does not compare a unit without a factor against base stock as if the factor were one', async () => {
    const line = {
      productId: 'p-1', designation: 'Boisson', unit: 'CARTON', quantity: 3, unitPrice: 5,
      baseUnit: 'PIECE', baseStockAtLocation: 100, factorToBaseByUnit: {}, locationCode: 'A',
      salesAllowedUnits: ['PIECE', 'CARTON'],
      stockByUnit: { CARTON: [{ code: 'A', label: 'Rayon A', quantity: 2, unit: 'CARTON' }] },
      salePricesByUnit: {}, unitLabelsByCode: {},
    } as InvoiceLineDraft;
    await render(line);

    expect(fixture.componentInstance.stockIsLow()).toBeTrue();
  });

});
