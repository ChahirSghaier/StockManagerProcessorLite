import { DestroyRef, Injectable, NgZone, inject } from '@angular/core';
import { Observable, Subject, fromEvent } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProductRepository } from '../../features/products/data/product.repository';
import { ProductSummary } from '../../features/products/models/product.model';

export interface BarcodeScannerConfig {
  maxIntervalMs: number;
  minLength: number;
  terminators: string[];
}

@Injectable({ providedIn: 'root' })
export class BarcodeScannerService {
  private readonly products = inject(ProductRepository);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scanned = new Subject<ProductSummary>();
  private readonly detected = new Subject<string>();

  readonly onProductScanned: Observable<ProductSummary> = this.scanned.asObservable();
  readonly barcodeDetected$: Observable<string> = this.detected.asObservable();

  private initialized = false;
  private active = false;
  private buffer = '';
  private lastCharTime = 0;
  private pendingScan = false;

  private readonly config: BarcodeScannerConfig = {
    maxIntervalMs: 50,
    minLength: 3,
    terminators: ['Enter', 'Tab'],
  };

  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    this.initElectronBridge();
    this.initKeyboardWedgeListener();
  }

  activate(): void {
    this.active = true;
  }

  deactivate(): void {
    this.active = false;
    this.buffer = '';
    this.pendingScan = false;
  }

  private initKeyboardWedgeListener(): void {
    this.ngZone.runOutsideAngular(() => {
      fromEvent<KeyboardEvent>(window, 'keydown', { capture: true })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((event) => this.handleKeydown(event));

      fromEvent<KeyboardEvent>(window, 'keyup', { capture: true })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((event) => this.handleKeyup(event));
    });
  }

  private handleKeydown(event: KeyboardEvent): void {
    if (!this.active) return;

    const now = Date.now();
    const elapsed = now - this.lastCharTime;
    this.lastCharTime = now;

    if (event.key === 'Shift' || event.key === 'Control' || event.key === 'Alt' || event.key === 'Meta') return;

    if (this.config.terminators.includes(event.key)) {
      if (this.buffer.length >= this.config.minLength) {
        const code = this.buffer;
        this.buffer = '';
        this.pendingScan = true;
        event.preventDefault();
        event.stopPropagation();
        this.ngZone.run(() => this.detected.next(code));
      } else {
        this.buffer = '';
      }
      return;
    }

    if (event.key.length !== 1) return;

    if (this.buffer.length > 0 && elapsed > this.config.maxIntervalMs) {
      this.buffer = '';
      return;
    }

    this.buffer += event.key;

    if (this.buffer.length > 1) {
      event.preventDefault();
    }
  }

  private handleKeyup(event: KeyboardEvent): void {
    if (!this.pendingScan) return;
    if (this.config.terminators.includes(event.key)) {
      this.pendingScan = false;
      event.stopPropagation();
    }
  }

  private initElectronBridge(): void {
    if (!window.electronAPI?.onBarcodeScanned) return;

    window.electronAPI.onBarcodeScanned((barcode: string) => {
      this.ngZone.run(() => {
        this.detected.next(barcode.trim());
        this.lookupAndEmit(barcode);
      });
    });
  }

  private lookupAndEmit(barcode: string): void {
    const trimmed = barcode.trim();
    if (!trimmed) return;

    this.products.search(trimmed, 0, 1).subscribe({
      next: (page) => {
        const products = page.content ?? [];
        const exact = this.findExactByBarcode(products, trimmed);
        if (exact) this.scanned.next(exact);
      },
    });
  }

  private findExactByBarcode(products: ProductSummary[], barcode: string): ProductSummary | undefined {
    const normalized = barcode.trim().toLowerCase();
    return products.find(
      (p) => p.barcode?.trim().toLowerCase() === normalized || p.reference?.trim().toLowerCase() === normalized,
    );
  }
}
