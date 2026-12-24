import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { NEVER, of } from 'rxjs';
import { AuthSessionService } from '../../../../../core/services/auth-session.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { ProductSummary } from '../../../../products/models/product.model';
import { ReturnDirection } from '../../../models/return.model';
import { ReturnStore } from '../../../stores/return.store';
import { ReturnCreatePage } from './return-create.page';

describe('ReturnCreatePage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ReturnStore, useValue: { loadLocations: () => undefined } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        {
          provide: TranslateService,
          useValue: {
            currentLang: 'fr',
            onLangChange: NEVER,
            instant: (key: string) => key,
          },
        },
        { provide: ToastService, useValue: { success: jasmine.createSpy('success'), error: jasmine.createSpy('error') } },
        { provide: AuthSessionService, useValue: { user: () => null } },
      ],
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('initializes the draft unit from the only available product unit', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnCreatePage());
    const product: ProductSummary = {
      id: 'product-1',
      designation: 'Produit',
      unit: 'CARTON',
      unitHierarchy: {
        baseUnit: 'CARTON',
        rules: [],
        availableUnits: ['CARTON'],
        salePrices: {},
        purchasePrices: {},
      },
    };

    page.onProductSelected(0, product);

    expect(page.lines()[0].unit).toBe('CARTON');
    expect(page.isValid()).toBe(false, 'the warehouse remains a required independent field');
  });

  it('chooses the base unit when multiple units are available', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnCreatePage());
    const product: ProductSummary = {
      id: 'product-2',
      designation: 'Produit',
      unit: 'PIECE',
      unitHierarchy: {
        baseUnit: 'PIECE',
        rules: [],
        availableUnits: ['CARTON', 'PIECE'],
        salePrices: {},
        purchasePrices: {},
      },
    };

    page.onProductSelected(0, product);

    expect(page.lines()[0].unit).toBe('PIECE');
  });

  it('shows the stock duplication notice only for customer stock returns', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnCreatePage());

    expect(page.invoiceReturnStockWarning()).toBe(true);

    page.direction.set(ReturnDirection.VENDOR_RETURN);
    expect(page.invoiceReturnStockWarning()).toBe(false);

    page.direction.set(ReturnDirection.CUSTOMER_RETURN);
    expect(page.invoiceReturnStockWarning()).toBe(true);
  });

  it('requires a linked invoice return for customer stock receipt but not vendor returns', () => {
    const page = TestBed.runInInjectionContext(() => new ReturnCreatePage());
    page.locationCode.set('STORE-1');
    page.lines.set([{
      productId: 'product-1',
      product: null,
      unit: 'PIECE',
      quantity: 2,
      originalMovementId: '',
      sourceInvoiceReturnId: '',
      reason: '',
    }]);

    expect(page.isValid()).toBe(false);

    page.lines.update(lines => lines.map(line => ({ ...line, sourceInvoiceReturnId: 'invoice-return-1' })));
    expect(page.isValid()).toBe(true);

    page.direction.set(ReturnDirection.VENDOR_RETURN);
    expect(page.isValid()).toBe(true);
  });
});
