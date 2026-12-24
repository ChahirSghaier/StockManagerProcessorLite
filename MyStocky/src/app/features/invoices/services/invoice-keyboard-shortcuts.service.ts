import { DestroyRef, Injectable, NgZone, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent, map, tap } from 'rxjs';

export interface KeyboardShortcutActions {
  focusSearch: () => void;
  focusBarcode: () => void;
  focusLineQuantity: () => void;
  focusLinePrice: () => void;
  validatePayment: () => void;
  clearSearch: () => void;
  blurActiveInput: () => void;
  newSale: () => void;
}

@Injectable({ providedIn: 'root' })
export class InvoiceKeyboardShortcutsService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);

  private actions?: KeyboardShortcutActions;

  register(actions: KeyboardShortcutActions): void {
    this.actions = actions;
    this.ngZone.runOutsideAngular(() => {
      fromEvent<KeyboardEvent>(window, 'keydown').pipe(
        tap((event) => this.handle(event)),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe();
    });
  }

  private handle(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    const isInput = target.matches('input, textarea, select, [contenteditable]');

    if (event.key === 'F2' || event.key === 'F4') {
      if (isInput) return;
      event.preventDefault();
      this.ngZone.run(() => {
        if (event.key === 'F2') this.actions?.focusSearch();
        else this.actions?.focusBarcode();
      });
      return;
    }

    if (event.key === 'F8') {
      if (isInput) return;
      event.preventDefault();
      this.ngZone.run(() => this.actions?.validatePayment());
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      this.ngZone.run(() => {
        if (isInput) this.actions?.blurActiveInput();
        else this.actions?.clearSearch();
      });
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === 'n') {
      if (isInput) return;
      event.preventDefault();
      this.ngZone.run(() => this.actions?.newSale());
      return;
    }
  }
}
