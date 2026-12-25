import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { dataTableResultsTranslationKey } from '../i18n/data-table-results-key';
import { SmpPaginationComponent } from '../ui/smp-pagination.component';

@Component({
  selector: 'app-business-search-toolbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, SmpPaginationComponent],
  template: `
    <div class="bst-root">
      <div class="bst-search-row">
        <div class="bst-search-wrap">
          <input
            type="text"
            [(ngModel)]="searchTerm"
            [name]="inputName"
            (input)="onSearchInput()"
            [placeholder]="placeholder || ('shared.data_table_search_ph' | translate)"
            [attr.aria-label]="'shared.data_table_search' | translate"
            class="bst-input"
          />
          <button type="button" class="bst-clear" *ngIf="searchTerm" (click)="clearSearch()">&times;</button>
        </div>
        <span class="bst-count" *ngIf="totalElements >= 0">
          {{ resultsTranslationKey() | translate:{ count: totalElements } }}
        </span>
      </div>
      <app-smp-pagination *ngIf="showPagination"
        [page]="page"
        [totalPages]="totalPages"
        [totalElements]="totalElements"
        [pageSize]="pageSize"
        (pageChange)="onPageChange($event)"
      />
    </div>
  `,
  styles: [`
    .bst-root{display:grid;gap:8px;padding:10px 0}
    .bst-search-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    .bst-search-wrap{position:relative;flex:1;min-width:200px;max-width:380px}
    .bst-input{width:100%;border:1px solid var(--smp-border);background:var(--smp-surface-soft);color:var(--smp-text);border-radius:15px;padding:8px 32px 8px 12px;outline:0;font-weight:700;font-size:.85rem;box-sizing:border-box;transition:border-color .15s,box-shadow .15s}
    .bst-input:focus{border-color:var(--smp-role-accent,var(--smp-primary));box-shadow:0 0 0 3px var(--smp-role-soft,var(--smp-primary-soft))}
    .bst-clear{position:absolute;right:4px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;font-size:1.3rem;color:var(--smp-muted);padding:2px 8px;line-height:1;border-radius:8px}
    .bst-clear:hover{color:var(--smp-text);background:var(--smp-surface)}
    .bst-count{font-size:.8rem;color:var(--smp-muted);white-space:nowrap;font-weight:800}
  `],
})
export class BusinessSearchToolbarComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly translate = inject(TranslateService);
  private readonly search$ = new Subject<string>();

  @Input() searchTerm = '';
  @Input() totalElements = 0;
  @Input() totalPages = 0;
  @Input() page = 0;
  @Input() pageSize = 20;
  @Input() placeholder = '';
  @Input() inputName = 'bstSearch';
  @Input() showPagination = true;

  @Output() readonly searchChange = new EventEmitter<string>();
  @Output() readonly pageChange = new EventEmitter<number>();

  ngOnInit(): void {
    this.search$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((term) => this.searchChange.emit(term));
  }

  onSearchInput(): void {
    this.search$.next(this.searchTerm);
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.search$.next('');
  }

  onPageChange(page: number): void {
    this.pageChange.emit(page);
  }

  resultsTranslationKey(): string {
    return dataTableResultsTranslationKey(this.translate.currentLang, this.totalElements);
  }
}
