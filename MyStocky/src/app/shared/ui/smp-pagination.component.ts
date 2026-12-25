import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { dataTableResultsTranslationKey } from '../i18n/data-table-results-key';

@Component({
  selector: 'app-smp-pagination',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="smp-pag-root" *ngIf="totalPages > 1">
      <button type="button" class="smp-pag-btn" [attr.aria-label]="'shared.data_table_prev' | translate" [disabled]="page <= 0" (click)="goTo(page - 1)">
        <span class="smp-pag-arrow" aria-hidden="true">&#x2039;</span>
        <span>{{ 'shared.data_table_prev' | translate }}</span>
      </button>
      <div class="smp-pag-info" aria-live="polite">
        <span class="smp-pag-range">{{ resultsTranslationKey() | translate:{ count: totalElements } }}</span>
        <span class="smp-pag-pages">{{ 'shared.data_table_page' | translate:{ page: page + 1, total: totalPages } }}</span>
      </div>
      <button type="button" class="smp-pag-btn" [attr.aria-label]="'shared.data_table_next' | translate" [disabled]="page + 1 >= totalPages" (click)="goTo(page + 1)">
        <span>{{ 'shared.data_table_next' | translate }}</span>
        <span class="smp-pag-arrow" aria-hidden="true">&#x203A;</span>
      </button>
    </div>
  `,
  styles: [`
    :host{display:block;min-width:0}
    .smp-pag-root{display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid var(--smp-border);margin-top:8px;flex-shrink:0;gap:8px}
    .smp-pag-info{text-align:center;display:grid;gap:2px;min-width:0}
    .smp-pag-range,.smp-pag-pages{font-size:.875rem;line-height:1.25;color:var(--smp-muted)}
    .smp-pag-pages{font-weight:700}
    .smp-pag-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:44px;min-height:44px;border:1px solid var(--smp-border);border-radius:10px;padding:7px 12px;background:var(--smp-surface);color:var(--smp-text);font-size:.875rem;line-height:1.25;font-weight:700;cursor:pointer;transition:background .15s,border-color .15s;white-space:nowrap}
    .smp-pag-arrow{display:inline-block;line-height:1}
    :host-context(html[dir="rtl"]) .smp-pag-arrow{transform:scaleX(-1)}
    .smp-pag-btn:hover:not(:disabled){background:var(--smp-surface-soft);border-color:var(--smp-primary)}
    .smp-pag-btn:disabled{opacity:.4;cursor:not-allowed}
    .smp-pag-btn:focus-visible{outline:2px solid var(--smp-focus-ring,var(--smp-primary));outline-offset:2px}
    @media(max-width:480px){.smp-pag-root{flex-wrap:wrap;justify-content:center}.smp-pag-info{order:-1;flex:1 0 100%}.smp-pag-btn{flex:1 1 0;min-width:44px;white-space:normal;text-align:center}}
  `],
})
export class SmpPaginationComponent {
  private readonly translate = inject(TranslateService);

  @Input() page = 0;
  @Input() totalPages = 0;
  @Input() totalElements = 0;
  @Input() pageSize = 20;
  @Output() pageChange = new EventEmitter<number>();

  resultsTranslationKey(): string {
    return dataTableResultsTranslationKey(this.translate.currentLang, this.totalElements);
  }

  get pageEnd(): number {
    return Math.min((this.page + 1) * this.pageSize, this.totalElements);
  }

  goTo(p: number): void {
    const safe = Math.max(0, Math.min(p, this.totalPages - 1));
    if (safe !== this.page) {
      this.pageChange.emit(safe);
    }
  }
}
