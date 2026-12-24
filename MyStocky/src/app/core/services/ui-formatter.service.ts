import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiFormatterService {

  productSku(ref: string): string {
    return `SKU ${ref}`;
  }

  barcode(code: string): string {
    return `CB ${code}`;
  }

  total(count: number): string {
    return `${count} total`;
  }

  direction(from: string, to: string): string {
    return `${from} → ${to}`;
  }
}
