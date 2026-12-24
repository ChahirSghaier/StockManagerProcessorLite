import { Pipe, PipeTransform, inject, ChangeDetectorRef, OnDestroy } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

// Impure by necessity — translations change at runtime on language switch
@Pipe({
  name: 'smpEnum',
  standalone: true,
  pure: false
})
export class SmpEnumPipe implements PipeTransform, OnDestroy {
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private onLangChange: Subscription;

  private lastValue: string | undefined | null;
  private lastCategory: string | undefined;
  private lastResult: string = '';

  constructor() {
    this.onLangChange = this.translate.onLangChange.subscribe(() => {
      this.lastResult = this.translateEnum(this.lastValue, this.lastCategory);
      this.cdr.markForCheck();
    });
  }

  transform(value: string | undefined | null, category?: string): string {
    if (value === this.lastValue && category === this.lastCategory) {
      return this.lastResult;
    }
    
    this.lastValue = value;
    this.lastCategory = category;
    this.lastResult = this.translateEnum(value, category);
    return this.lastResult;
  }

  private translateEnum(value: string | undefined | null, category?: string): string {
    if (!value) {
      return '';
    }

    const valStr = value.toString().toUpperCase();
    
    if (category) {
      const key = `enums.${category}.${valStr}`;
      const translated = this.translate.instant(key);
      if (translated !== key) {
        return translated;
      }
    }
    
    // Fallback: search in common namespaces if no category is provided or translation failed
    const fallbackKey = `enums.common.${valStr}`;
    const fallbackTranslated = this.translate.instant(fallbackKey);
    if (fallbackTranslated !== fallbackKey) {
      return fallbackTranslated;
    }

    return value;
  }

  ngOnDestroy(): void {
    if (this.onLangChange) {
      this.onLangChange.unsubscribe();
    }
  }
}
