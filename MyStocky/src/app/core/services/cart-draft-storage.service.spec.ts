import { CartDraftStorageService } from './cart-draft-storage.service';
import { MoneyDecimal } from '../utils/money-decimal';
import { absentMoney, qualifiedMoney, zeroMoney } from '../models/money.model';

describe('CartDraftStorageService Money v2 recovery', () => {
  let service: CartDraftStorageService;

  beforeEach(() => {
    service = new CartDraftStorageService();
    service.clear();
  });

  afterEach(() => service.clear());

  it('stores and restores exact product and unit prices as decimal text', () => {
    const exact = '9007199254740992.001';
    service.save({
      timestamp: 1,
      lines: [{
        productId: 'p-v2', designation: 'Exact product', unit: 'PIECE', quantity: 1,
        unitPrice: null,
        unitPriceAmount: qualifiedMoney(MoneyDecimal.fromString(exact), 'TND', 'TTC'),
        baseSalePriceAmount: qualifiedMoney(MoneyDecimal.fromString(exact), 'TND', 'TTC'),
        salePriceAmountsByUnit: {
          CARTON: qualifiedMoney(MoneyDecimal.fromString('100.001'), 'TND', 'TTC'),
        },
      }],
      customer: null,
      paymentMode: 'ESPECES',
      receivedAmount: 0,
    });

    const raw = sessionStorage.getItem('SMP_LITE_ACTIVE_CART');
    const restored = service.load();

    expect(raw).toContain('"value":"9007199254740992.001"');
    expect(restored?.lines[0].unitPriceAmount?.value?.toString()).toBe(exact);
    expect(restored?.lines[0].baseSalePriceAmount?.value?.toString()).toBe(exact);
    expect(restored?.lines[0].salePriceAmountsByUnit?.['CARTON'].value?.toString()).toBe('100.001');
  });

  it('reports when session storage refuses a recovery snapshot', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('storage unavailable');

    const saved = service.save({
      timestamp: 3,
      lines: [{ designation: 'Product', unit: 'PIECE', quantity: 1, unitPrice: 2 }],
      customer: null,
      paymentMode: 'ESPECES',
      receivedAmount: 0,
    });

    expect(saved).toBeFalse();
    expect(() => service.load()).not.toThrow();
  });

  it('replaces a stale recovery snapshot with an empty one when removal is blocked', () => {
    service.save({
      timestamp: 1,
      lines: [{ designation: 'Stale product', unit: 'PIECE', quantity: 1, unitPrice: 2 }],
      customer: null,
      paymentMode: 'ESPECES',
      receivedAmount: 0,
    });
    spyOn(Storage.prototype, 'removeItem').and.throwError('storage unavailable');

    expect(service.clear()).toBeTrue();
    expect(service.load()?.lines).toEqual([]);
  });

  it('reports when session storage blocks both stale-cart removal and replacement', () => {
    service.save({
      timestamp: 1,
      lines: [{ designation: 'Stale product', unit: 'PIECE', quantity: 1, unitPrice: 2 }],
      customer: null,
      paymentMode: 'ESPECES',
      receivedAmount: 0,
    });
    spyOn(Storage.prototype, 'removeItem').and.throwError('storage unavailable');
    spyOn(Storage.prototype, 'setItem').and.throwError('storage unavailable');

    expect(service.clear()).toBeFalse();
  });

  it('keeps configured zero distinct from absent money during recovery', () => {
    service.save({
      timestamp: 2,
      lines: [{
        productId: 'p-zero', designation: 'Zero', unit: 'PIECE', quantity: 1,
        unitPrice: null,
        unitPriceAmount: zeroMoney('TND', 'TTC'),
        baseSalePriceAmount: absentMoney('TND', 'TTC'),
      }],
      customer: null,
      paymentMode: 'ESPECES',
      receivedAmount: 0,
    });

    const restored = service.load()?.lines[0];
    expect(restored?.unitPriceAmount?.state).toBe('CONFIGURED_ZERO');
    expect(restored?.unitPriceAmount?.value?.toString()).toBe('0');
    expect(restored?.baseSalePriceAmount?.state).toBe('ABSENT');
    expect(restored?.baseSalePriceAmount?.value).toBeNull();
  });
});
