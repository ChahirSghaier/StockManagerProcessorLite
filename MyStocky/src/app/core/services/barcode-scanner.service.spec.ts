import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BarcodeScannerService } from './barcode-scanner.service';
import { ProductRepository } from '../../features/products/data/product.repository';
import { ProductSummary } from '../../features/products/models/product.model';

/**
 * Tests for BarcodeScannerService keyboard-wedge detection.
 *
 * Access internal handlers via type assertion to avoid
 * DOM event-dispatch flakiness in test environments.
 */
describe('BarcodeScannerService', () => {
  let service: BarcodeScannerService;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let svc: any;
  let searchSpy: jasmine.Spy;

  beforeEach(() => {
    jasmine.clock().install();
  });

  const MOCK_PRODUCT: ProductSummary = {
    id: 'p1',
    designation: 'Coca-Cola 33cl',
    barcode: '5449000000996',
    reference: 'COLA-33',
    category: 'Boissons',
    unit: 'PIECE',
    salePrice: 2.50,
    stockTotal: 100,
    active: true,
  };

  function configureTest(): void {
    searchSpy = jasmine.createSpy('search').and.returnValue(
      of({
        content: [MOCK_PRODUCT],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 1,
        first: true,
        last: true,
        empty: false,
        numberOfElements: 1,
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        BarcodeScannerService,
        { provide: ProductRepository, useValue: { search: searchSpy } },
      ],
    });
    service = TestBed.inject(BarcodeScannerService);
    svc = service as any;
    service.init();
    service.activate();
  }

  let simTime = 0;

  function fireKeydown(key: string, expectedElapsed: number): void {
    simTime += expectedElapsed;
    // Set lastCharTime so that Date.now() - lastCharTime = expectedElapsed
    svc.lastCharTime = Date.now() - expectedElapsed;
    svc.handleKeydown(new KeyboardEvent('keydown', { key, bubbles: true }));
  }

  function fireKeyup(key: string): void {
    svc.handleKeyup(new KeyboardEvent('keyup', { key, bubbles: true }));
  }

  function simulateScan(keys: string[], intervalMs = 12): void {
    for (const k of keys) fireKeydown(k, intervalMs);
    fireKeydown('Enter', intervalMs);
    fireKeyup('Enter');
  }

  function simulateManualTyping(text: string): void {
    for (const ch of text) fireKeydown(ch, 300);
    fireKeydown('Enter', 300);
  }

  afterEach(() => {
    jasmine.clock().uninstall();
    try { service?.deactivate(); } catch { /* ok */ }
    try { TestBed.resetTestingModule(); } catch { /* ok */ }
  });

  describe('Test A — Scanner USB', () => {
    it('reçoit le code complet sans caractère manquant', () => {
      configureTest();
      const codes: string[] = [];
      service.barcodeDetected$.subscribe((c: string) => codes.push(c));

      simulateScan(['1', '2', '3', '4', '5', '6', '7', '8']);

      expect(codes).toEqual(['12345678']);
    });

    it('émet le code uniquement via barcodeDetected$ (pas de lookup direct)', () => {
      configureTest();
      const codes: string[] = [];
      service.barcodeDetected$.subscribe((c: string) => codes.push(c));
      simulateScan(['1', '2', '3', '4', '5', '6']);

      // Keyboard-wedge émet barcodeDetected$ mais ne fait pas lookupAndEmit
      expect(codes).toEqual(['123456']);
      expect(searchSpy).not.toHaveBeenCalled();
    });
  });

  describe("Test B — Recherche clavier normale", () => {
    it("ne déclenche pas d'événement scanner pour 'coca' tapé lentement", () => {
      configureTest();
      const codes: string[] = [];
      service.barcodeDetected$.subscribe((c: string) => codes.push(c));

      simulateManualTyping('coca');

      expect(codes.length).toBe(0);
    });

    it('ne recherche pas de produit pour la saisie manuelle', () => {
      configureTest();
      simulateManualTyping('coca');

      expect(searchSpy).not.toHaveBeenCalled();
    });
  });

  describe('Test C — Scanner plusieurs fois', () => {
    it('émet 3 codes distincts pour 3 scans consécutifs', () => {
      configureTest();
      const codes: string[] = [];
      service.barcodeDetected$.subscribe((c: string) => codes.push(c));

      simulateScan(['1', '2', '3', '4', '5', '6', '7', '8']);
      simulateScan(['8', '7', '6', '5', '4', '3', '2', '1']);
      simulateScan(['1', '1', '1', '1', '1', '1', '1', '1']);

      expect(codes).toEqual(['12345678', '87654321', '11111111']);
    });
  });

  describe('Test D — Sortie de page', () => {
    it("n'émet pas de code après désactivation", () => {
      configureTest();
      service.deactivate();
      const codes: string[] = [];
      service.barcodeDetected$.subscribe((c: string) => codes.push(c));

      simulateScan(['1', '2', '3', '4', '5', '6', '7', '8']);

      expect(codes.length).toBe(0);
    });

    it('émet à nouveau après réactivation', () => {
      configureTest();
      service.deactivate();
      service.activate();
      const codes: string[] = [];
      service.barcodeDetected$.subscribe((c: string) => codes.push(c));

      simulateScan(['1', '2', '3', '4', '5', '6', '7', '8']);

      expect(codes.length).toBe(1);
      expect(codes[0]).toBe('12345678');
    });

    it('ne conserve pas le buffer après désactivation', () => {
      configureTest();
      fireKeydown('1', 10);
      service.deactivate();
      service.activate();
      const codes: string[] = [];
      service.barcodeDetected$.subscribe((c: string) => codes.push(c));
      fireKeydown('9', 10);
      fireKeydown('Enter', 10);
      fireKeyup('Enter');

      // '9' seul < minLength → pas d'émission
      expect(codes.length).toBe(0);
    });
  });
});
