import { Pipe, PipeTransform, inject, ChangeDetectorRef, OnDestroy } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

@Pipe({
  name: 'smpAudit',
  standalone: true,
  pure: false
})
export class SmpAuditPipe implements PipeTransform, OnDestroy {
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private onLangChange: Subscription;

  private lastValue: string | undefined | null;
  private lastType: 'action' | 'entity' | 'details' = 'details';
  private lastResult: string = '';

  constructor() {
    this.onLangChange = this.translate.onLangChange.subscribe(() => {
      this.lastResult = this.translateAudit(this.lastValue, this.lastType);
      this.cdr.markForCheck();
    });
  }

  transform(value: string | undefined | null, type: 'action' | 'entity' | 'details' = 'details'): string {
    if (value === this.lastValue && type === this.lastType) {
      return this.lastResult;
    }

    this.lastValue = value;
    this.lastType = type;
    this.lastResult = this.translateAudit(value, type);
    return this.lastResult;
  }

  private translateAudit(value: string | undefined | null, type: 'action' | 'entity' | 'details'): string {
    if (!value) {
      return '';
    }

    const key = `audit_events.${value}`;
    const translated = this.translate.instant(key);

    if (translated === key) {
      return value;
    }

    return translated;
  }

  ngOnDestroy(): void {
    if (this.onLangChange) {
      this.onLangChange.unsubscribe();
    }
  }
}
