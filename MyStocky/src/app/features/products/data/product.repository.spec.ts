import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { VatService } from '../../../core/services/pricing/vat.service';
import { ProductRepository } from './product.repository';

describe('ProductRepository unit hierarchy mapping', () => {
  let repository: ProductRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ProductRepository,
        { provide: ApiUrlService, useValue: { url: (path: string) => path } },
        { provide: VatService, useValue: { toHT: (value: number) => value, toTTC: (value: number) => value } },
      ],
    });
    repository = TestBed.inject(ProductRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('preserves configured zero prices while omitting absent and invalid tariffs', () => {
    let result: any;
    repository.getUnitHierarchy('product-1').subscribe((hierarchy) => result = hierarchy);
    http.expectOne('/produits/product-1/unit-hierarchy').flush({
      baseUnit: 'piece',
      rules: [{ fromUnit: 'carton', toUnit: 'piece', factor: 24 }],
      availableUnits: ['piece', 'carton'],
      salePrices: { piece: 0, carton: null, invalid: 'not-a-price', negative: -1 },
      purchasePrices: { piece: null, carton: '0', empty: '' },
    });

    expect(result.salePrices).toEqual({ piece: 0 });
    expect(result.purchasePrices).toEqual({ carton: 0 });
    expect(result.rules[0].factorToBase).toBeUndefined();
  });

  it('does not publish legacy default ratios when the product has no configured hierarchy', () => {
    let result: any;
    repository.getById('product-2').subscribe((product) => result = product);
    http.expectOne('/produits/product-2').flush({
      id: 'product-2', nom: 'Simple product', sku: 'SIMPLE', prixVente: 2,
    });

    expect(result.pricing.ratios).toEqual({});
    expect(result.salePrice).toBeUndefined();
    expect(result.salePriceAmount.state).toBe('LEGACY_UNKNOWN');
  });

  it('preserves zero prixVente and keeps a missing base price absent', () => {
    let zeroProduct: any;
    repository.getById('product-zero').subscribe((product) => zeroProduct = product);
    http.expectOne('/produits/product-zero').flush({
      id: 'product-zero', nom: 'Zero', prixVente: 0,
      pricing: { prixVente: 0, prixVenteTaxe: 0, prixAchatHt: 0, devise: 'TND' },
    });
    expect(zeroProduct.pricing.saleTtc).toBe(0);
    expect(zeroProduct.salePrice).toBe(0);
    expect(zeroProduct.salePriceAmount.state).toBe('CONFIGURED_ZERO');

    let absentProduct: any;
    repository.getById('product-absent').subscribe((product) => absentProduct = product);
    http.expectOne('/produits/product-absent').flush({
      id: 'product-absent', nom: 'Absent', unitHierarchy: { baseUnit: 'piece', salePrices: { piece: 99 } },
    });
    expect(absentProduct.pricing.saleTtc).toBeUndefined();
    expect(absentProduct.salePrice).toBeUndefined();
  });

  it('preserves absent purchase prices and explicit zero prices without assigning a company currency', () => {
    let absentProduct: any;
    repository.getById('product-null-money').subscribe((product) => absentProduct = product);
    http.expectOne('/produits/product-null-money').flush({
      id: 'product-null-money',
      nom: 'Legacy price absent',
      prixVente: 0,
      pricing: { prixAchat: null, prixAchatHt: null, prixVente: null, prixVenteTaxe: null, devise: null },
    });
    expect(absentProduct.purchasePrice).toBeUndefined();
    expect(absentProduct.pricing.purchaseTtc).toBeUndefined();
    expect(absentProduct.salePrice).toBeUndefined();
    expect(absentProduct.pricing.currency).toBeNull();

    let zeroProduct: any;
    repository.getById('product-zero-pricing').subscribe((product) => zeroProduct = product);
    http.expectOne('/produits/product-zero-pricing').flush({
      id: 'product-zero-pricing',
      nom: 'Zero is configured',
      pricing: {
        prixAchat: 0,
        prixAchatHt: 0,
        prixVente: 0,
        prixVenteTaxe: 0,
        tvaInclusePrixAchat: true,
        devise: 'DZD',
      },
    });
    expect(zeroProduct.purchasePrice).toBeUndefined();
    expect(zeroProduct.pricing.purchaseTtc).toBeUndefined();
    expect(zeroProduct.purchasePriceAmount.state).toBe('LEGACY_UNKNOWN');
    expect(zeroProduct.salePrice).toBe(0);
    expect(zeroProduct.pricing.currency).toBe('DZD');
  });

  describe('FE-2.2.2 qualified pricing and legacy amounts', () => {
    it('keeps purchase basis unqualified when the backend projection uses a hard-coded VAT flag and maps sale TTC', () => {
      let product: any;
      repository.getById('p-qualified').subscribe((p) => product = p);
      http.expectOne('/produits/p-qualified').flush({
        id: 'p-qualified',
        nom: 'Produit Qualifié',
        pricing: {
          prixAchat: 10,
          prixAchatHt: 10,
          prixVente: 20,
          prixVenteTaxe: 23.8,
          tauxTva: 19,
          tvaApplicable: true,
          tvaInclusePrixAchat: false,
          devise: 'TND',
        },
      });

      // Backend currently hard-codes the purchase VAT flag during response mapping.
      expect(product.purchasePrice).toBeUndefined();
      expect(product.pricing.purchaseHt).toBeUndefined();
      expect(product.purchasePriceAmount.state).toBe('LEGACY_UNKNOWN');
      expect(product.purchasePriceAmount.basis).toBe('LEGACY_UNKNOWN');
      expect(product.purchasePriceAmount.value.toString()).toBe('10');
      expect(product.purchasePriceAmount.currency).toBe('TND');

      // Reference sale is TTC
      expect(product.salePrice).toBe(23.8);
      expect(product.pricing.saleTtc).toBe(23.8);
      expect(product.pricing.saleHt).toBe(20);
      expect(product.salePriceAmount.state).toBe('QUALIFIED');
      expect(product.salePriceAmount.basis).toBe('TTC');
      expect(product.salePriceAmount.currency).toBe('TND');
    });

    it('marks raw legacy prices as LEGACY_UNKNOWN without assuming HT or TTC', () => {
      let product: any;
      repository.getById('p-legacy').subscribe((p) => product = p);
      http.expectOne('/produits/p-legacy').flush({
        id: 'p-legacy',
        nom: 'Produit Ancien',
        prixVente: 50,
      });

      expect(product.purchasePrice).toBeUndefined();
      expect(product.salePrice).toBeUndefined();
      expect(product.pricing.saleHt).toBeUndefined();
      expect(product.pricing.saleTtc).toBeUndefined();
      expect(product.salePriceAmount.state).toBe('LEGACY_UNKNOWN');
      expect(product.salePriceAmount.basis).toBe('LEGACY_UNKNOWN');
      expect(product.salePriceAmount.value.toString()).toBe('50');
  });

  it('does not derive qualified references from raw historical amounts or VAT calculations', () => {
      let product: any;
      repository.getById('p-no-projections').subscribe((p) => product = p);
      http.expectOne('/produits/p-no-projections').flush({
        id: 'p-no-projections',
        nom: 'Legacy amounts',
        pricing: {
          prixAchat: 100,
          prixVente: 200,
          tvaApplicable: true,
          tauxTva: 19,
          tvaInclusePrixAchat: false,
          devise: 'TND',
        },
      });

      expect(product.purchasePrice).toBeUndefined();
      expect(product.pricing.purchaseHt).toBeUndefined();
      expect(product.purchasePriceAmount.state).toBe('LEGACY_UNKNOWN');
      expect(product.purchasePriceAmount.value.toString()).toBe('100');
      expect(product.salePrice).toBeUndefined();
      expect(product.pricing.saleHt).toBe(200);
      expect(product.pricing.saleTtc).toBeUndefined();
      expect(product.salePriceAmount.state).toBe('LEGACY_UNKNOWN');
      expect(product.salePriceAmount.value.toString()).toBe('200');
  });

  it('preserves historical unitPricing attributes without treating them as qualified product references', () => {
      let product: any;
      repository.getById('p-legacy-unit-prices').subscribe((p) => product = p);
      http.expectOne('/produits/p-legacy-unit-prices').flush({
        id: 'p-legacy-unit-prices',
        nom: 'Historical unit prices',
        attributs: { unitPricing: { piece: { purchase: '2.500', sale: '4.000' } } },
      });

      expect(product.attributs.unitPricing.piece).toEqual({ purchase: '2.500', sale: '4.000' });
      expect(product.purchasePrice).toBeUndefined();
      expect(product.salePrice).toBeUndefined();
      expect(product.purchasePriceAmount.state).toBe('ABSENT');
      expect(product.salePriceAmount.state).toBe('ABSENT');
  });

  it('preserves large negative TTC values and their exact decimal scale', () => {
      let product: any;
      repository.getById('p-exact-amount').subscribe((p) => product = p);
      http.expectOne('/produits/p-exact-amount').flush({
        id: 'p-exact-amount',
        nom: 'Credit',
        pricing: {
          prixVenteTaxe: '-12345678901234567890.125',
          devise: 'TND',
        },
      });

      expect(product.salePriceAmount.state).toBe('QUALIFIED');
      expect(product.salePriceAmount.value.toString()).toBe('-12345678901234567890.125');
      expect(product.salePriceAmount.currency).toBe('TND');
      expect(product.salePriceAmount.basis).toBe('TTC');
    });

    it('preserves an explicit product currency different from the default', () => {
      let product: any;
      repository.getById('p-eur').subscribe((p) => product = p);
      http.expectOne('/produits/p-eur').flush({
        id: 'p-eur',
        nom: 'Produit Importé',
        pricing: {
          prixAchat: 15,
          prixAchatHt: 15,
          prixVente: 30,
          prixVenteTaxe: 36,
          tauxTva: 20,
          tvaApplicable: true,
          devise: 'EUR',
        },
      });

      expect(product.pricing.currency).toBe('EUR');
      expect(product.purchasePriceAmount.currency).toBe('EUR');
      expect(product.salePriceAmount.currency).toBe('EUR');
    });

    it('preserves backend product valuation strings without aggregating or rounding them', () => {
      let product: any;
      repository.getById('p-valuations').subscribe((p) => product = p);
      http.expectOne('/produits/p-valuations').flush({
        id: 'p-valuations',
        nom: 'Valuation',
        valeurStock: '-12345678901234567890.125',
        valeurCommerciale: '0.001',
        pricing: { devise: 'EUR' },
      });

      expect(product.valeurStock).toBe('-12345678901234567890.125');
      expect(product.valeurCommerciale).toBe('0.001');
      expect(product.pricing.currency).toBe('EUR');
    });
  });

  describe('Money v2 pricing contract', () => {
    const validV2 = {
      schemaVersion: 2,
      purchaseReferenceHt: {
        amountMinor: '9007199254740993',
        currencyCode: 'TND',
        currencyScale: 3,
        priceBasis: 'HT',
        scalePolicyVersion: 'money-scale-v1',
      },
      saleReferenceTtc: {
        amountMinor: '0',
        currencyCode: 'TND',
        currencyScale: 3,
        priceBasis: 'TTC',
        scalePolicyVersion: 'money-scale-v1',
      },
      historicalLegacy: {
        purchaseAmount: '10.000',
        purchaseBasis: 'LEGACY_UNKNOWN',
        saleAmount: '20.000',
        saleBasis: 'HT',
        currencyCode: 'TND',
      },
      saleHtProjection: {
        saleHt: {
          amountMinor: '0',
          currencyCode: 'TND',
          currencyScale: 3,
          priceBasis: 'HT',
          scalePolicyVersion: 'money-scale-v1',
        },
        appliedTaxRate: '0.19',
        roundingMode: 'HALF_UP',
        recalculatedTtcAmount: '0.000',
        reproducesReferenceTtc: true,
      },
    } as const;

    it('maps exact unit TTC amounts beyond JavaScript safe integers and rejects values outside int64', () => {
      let product: any;
      repository.getById('unit-money-v2').subscribe((value) => product = value);
      http.expectOne('/produits/unit-money-v2').flush({
        id: 'unit-money-v2',
        nom: 'Exact unit prices',
        pricing: { devise: 'TND', pricingSchemaVersion: 2 },
        unitHierarchy: {
          baseUnit: 'piece',
          availableUnits: ['piece', 'carton'],
          salesAllowedUnits: ['piece', 'carton'],
          salePriceMoneyByUnit: {
            piece: {
              amountMinor: '9007199254740992001',
              currencyCode: 'TND',
              currencyScale: 3,
              priceBasis: 'TTC',
              scalePolicyVersion: 'money-scale-v1',
            },
            carton: {
              amountMinor: '9223372036854775808',
              currencyCode: 'TND',
              currencyScale: 3,
              priceBasis: 'TTC',
              scalePolicyVersion: 'money-scale-v1',
            },
          },
        },
      });

      expect(product.unitHierarchy.salePriceAmountsByUnit.piece.value.toString()).toBe('9007199254740992.001');
      expect(product.unitHierarchy.salePriceAmountsByUnit.piece.currency).toBe('TND');
      expect(product.unitHierarchy.salePriceAmountsByUnit.carton).toBeUndefined();
    });

    it('maps a V1 standard product response when historicalLegacy is null and waits for the dedicated pricing response', () => {
      let result: any;
      repository.getById('p-v1-standard').subscribe((product) => result = product);
      http.expectOne('/produits/p-v1-standard').flush({
        id: 'p-v1-standard',
        nom: 'Legacy product',
        pricing: {
          prixAchat: 12.345,
          prixAchatHt: 12.345,
          prixVente: 20,
          prixVenteTaxe: 23.8,
          devise: 'TND',
          pricingSchemaVersion: 1,
          purchaseReferenceHt: null,
          saleReferenceTtc: null,
          historicalLegacy: null,
        },
      });

      expect(result.pricingSchemaVersion).toBe(1);
      expect(result.pricing.pricingSchemaVersion).toBe(1);
      expect(result.pricing.purchaseReferenceHt).toBeUndefined();
      expect(result.pricing.saleReferenceTtc).toBeUndefined();
      expect(result.purchasePriceAmount.state).toBe('LEGACY_UNKNOWN');
      expect(result.purchasePriceAmount.basis).toBe('LEGACY_UNKNOWN');
    });

    it('reads exact string minor units through the dedicated V2 endpoint', () => {
      let result: any;
      repository.getPricingV2('large/1').subscribe((pricing) => result = pricing);
      const request = http.expectOne('/produits/large%2F1/pricing-v2');
      expect(request.request.method).toBe('GET');
      request.flush(validV2);

      expect(result.purchaseReferenceHt.amountMinor).toBe('9007199254740993');
      expect(typeof result.purchaseReferenceHt.amountMinor).toBe('string');
      expect(result.saleReferenceTtc.priceBasis).toBe('TTC');
      expect(result.purchaseReferenceHt.currencyScale).toBe(3);
    });

    it('replaces both references atomically with exact HT/TTC strings using the V2 endpoint', () => {
      let result: any;
      const requestBody = {
        purchaseReferenceHt: validV2.purchaseReferenceHt,
        saleReferenceTtc: validV2.saleReferenceTtc,
      } as const;
      repository.replacePricingV2('p-1', requestBody).subscribe((pricing) => result = pricing);
      const request = http.expectOne('/produits/p-1/pricing-v2');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual(requestBody);
      expect(typeof request.request.body.purchaseReferenceHt.amountMinor).toBe('string');
      request.flush(validV2);
      expect(result.purchaseReferenceHt.amountMinor).toBe('9007199254740993');
    });

    it('maps V2 references exactly without reading legacy scalar prices as fallback', () => {
      let result: any;
      repository.getById('p-v2').subscribe((product) => result = product);
      http.expectOne('/produits/p-v2').flush({
        id: 'p-v2',
        prixVente: 999,
        pricing: {
          prixAchat: 777,
          prixVente: 888,
          prixVenteTaxe: 999,
          devise: 'TND',
          pricingSchemaVersion: 2,
          purchaseReferenceHt: validV2.purchaseReferenceHt,
          saleReferenceTtc: validV2.saleReferenceTtc,
          historicalLegacy: validV2.historicalLegacy,
        },
      });

      expect(result.pricingSchemaVersion).toBe(2);
      expect(result.purchasePrice).toBeUndefined();
      expect(result.salePrice).toBeUndefined();
      expect(result.purchasePriceAmount.value.toString()).toBe('9007199254740.993');
      expect(result.purchasePriceAmount.basis).toBe('HT');
      expect(result.salePriceAmount.state).toBe('CONFIGURED_ZERO');
      expect(result.salePriceAmount.basis).toBe('TTC');
    });

    it('maps the agent-only purchase TTC without accepting any purchase HT value', () => {
      let result: any;
      repository.getById('p-agent-v2').subscribe((product) => result = product);
      http.expectOne('/produits/p-agent-v2').flush({
        id: 'p-agent-v2',
        pricing: {
          devise: 'TND',
          pricingSchemaVersion: 2,
          purchaseAgentTtc: {
            amountMinor: '119000',
            currencyCode: 'TND',
            currencyScale: 3,
            priceBasis: 'TTC',
            scalePolicyVersion: 'money-scale-v1',
          },
          purchaseAgentTtcStatus: 'AVAILABLE',
          purchaseTaxProjection: {
            taxCode: 'TVA_19',
            appliedTaxRate: '0.190',
            fiscalProfileId: 'TN_STANDARD',
            effectiveFrom: null,
            effectiveTo: null,
            roundingMode: 'EXACT',
          },
          purchaseReferenceHt: null,
          saleReferenceTtc: validV2.saleReferenceTtc,
          historicalLegacy: null,
          saleHtProjection: null,
        },
      });

      expect(result.purchasePriceAmount.value.toString()).toBe('119.000');
      expect(result.purchasePriceAmount.basis).toBe('TTC');
      expect(result.purchasePriceDisplayStatus).toBe('AVAILABLE');
      expect(result.moneyV2Pricing.purchaseReferenceHt).toBeNull();
      expect(result.moneyV2Pricing.historicalLegacy).toBeNull();
    });

    it('shows no historical purchase amount when its tax basis is unknown to an agent', () => {
      let result: any;
      repository.getById('p-agent-legacy').subscribe((product) => result = product);
      http.expectOne('/produits/p-agent-legacy').flush({
        id: 'p-agent-legacy',
        pricing: {
          devise: 'TND',
          pricingSchemaVersion: 1,
          purchaseAgentTtcStatus: 'LEGACY_BASIS_UNKNOWN',
          historicalLegacy: null,
        },
      });

      expect(result.purchasePriceAmount.value).toBeNull();
      expect(result.purchasePriceAmount.basis).toBe('LEGACY_UNKNOWN');
      expect(result.purchasePriceDisplayStatus).toBe('LEGACY_BASIS_UNKNOWN');
    });

    it('keeps absent V2 references absent rather than promoting the historical snapshot', () => {
      const historicalV2 = {
        ...validV2,
        purchaseReferenceHt: null,
        saleReferenceTtc: null,
        saleHtProjection: null,
      };
      let result: any;
      repository.getPricingV2('p-v2-absent').subscribe((pricing) => result = pricing);
      http.expectOne('/produits/p-v2-absent/pricing-v2').flush(historicalV2);
      const mapped = repository.applyPricingV2({
        id: 'p-v2-absent',
        purchasePrice: 10,
        salePrice: 20,
      } as any, result);

      expect(mapped.purchasePrice).toBeUndefined();
      expect(mapped.salePrice).toBeUndefined();
      expect(mapped.purchasePriceAmount?.state).toBe('ABSENT');
      expect(mapped.salePriceAmount?.state).toBe('ABSENT');
      expect(mapped.moneyV2Pricing?.historicalLegacy?.purchaseBasis).toBe('LEGACY_UNKNOWN');
      expect(mapped.moneyV2Pricing?.historicalLegacy?.purchaseAmount).toBe('10.000');
    });

    it('retains legacy values only as LEGACY_UNKNOWN and does not qualify them as references', () => {
      let pricing: any;
      repository.getPricingV2('legacy').subscribe((value) => pricing = value);
      http.expectOne('/produits/legacy/pricing-v2').flush({
        schemaVersion: 1,
        purchaseReferenceHt: null,
        saleReferenceTtc: null,
        historicalLegacy: {
          purchaseAmount: '12.345',
          purchaseBasis: 'LEGACY_UNKNOWN',
          saleAmount: '20.000',
          saleBasis: 'HT',
          currencyCode: 'TND',
        },
        saleHtProjection: null,
      });
      const mapped = repository.applyPricingV2({ id: 'legacy' } as any, pricing);
      expect(mapped.purchasePriceAmount?.state).toBe('LEGACY_UNKNOWN');
      expect(mapped.purchasePriceAmount?.basis).toBe('LEGACY_UNKNOWN');
      expect(mapped.salePriceAmount?.state).toBe('LEGACY_UNKNOWN');
      expect(mapped.salePriceAmount?.basis).toBe('LEGACY_UNKNOWN');
      expect(mapped.purchasePrice).toBeUndefined();
      expect(mapped.salePrice).toBeUndefined();
    });

    it('rejects malformed scale, basis, numeric minor units, and invalid nullable fields', () => {
      const invalidResponses = [
        { ...validV2, purchaseReferenceHt: { ...validV2.purchaseReferenceHt, currencyScale: 2 } },
        { ...validV2, purchaseReferenceHt: { ...validV2.purchaseReferenceHt, priceBasis: 'TTC' } },
        { ...validV2, purchaseReferenceHt: { ...validV2.purchaseReferenceHt, amountMinor: 9007199254740993 } },
        { ...validV2, saleReferenceTtc: null, saleHtProjection: validV2.saleHtProjection },
      ];
      for (const invalid of invalidResponses) {
        let receivedError: Error | null = null;
        repository.getPricingV2('invalid').subscribe({ error: (error: Error) => receivedError = error });
        http.expectOne('/produits/invalid/pricing-v2').flush(invalid);
        expect(receivedError).toEqual(jasmine.any(Error));
      }
    });
  });
});
