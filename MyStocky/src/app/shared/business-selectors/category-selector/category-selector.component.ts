import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ApiUrlService } from '../../../core/services/api-url.service';

export interface CategoryOption {
  id: string;
  name: string;
}

@Component({
  selector: 'app-category-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <div class="cat-root">
      <div class="cat-pill" (click)="showDropdown = !showDropdown" [class.active]="!!selected">
        <span>{{ selected?.name || placeholder || ('products.category.select' | translate) }}</span>
        <span *ngIf="selected" class="cat-clear" (click)="$event.stopPropagation(); clearSelection()">&times;</span>
      </div>
      <div *ngIf="showDropdown" class="cat-dropdown">
        <input
          type="text"
          [(ngModel)]="searchTerm"
          name="catSearch"
          [placeholder]="'products.category.search' | translate"
          (click)="$event.stopPropagation()"
          (input)="onSearchInput()"
        />
        <div *ngIf="loading" class="cat-loading">{{ 'common.loading' | translate }}</div>
        <div
          *ngFor="let cat of results(); trackBy: trackById"
          class="cat-option"
          [class.selected]="selected?.id === cat.id"
          (click)="selectCategory(cat)"
        >
          <span>{{ cat.name }}</span>
        </div>
        <div *ngIf="!loading && results().length === 0 && searchTerm.length > 0" class="cat-empty">
          {{ 'products.category.no_results' | translate }}
        </div>
      </div>
    </div>
  `,
  styles: [`
    .cat-root{position:relative;min-width:150px}
    .cat-pill{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;border:1px solid var(--smp-border);background:var(--smp-surface);cursor:pointer;font-size:.9rem;min-height:34px}
    .cat-pill.active{border-color:var(--smp-primary);background:var(--smp-primary-soft)}
    .cat-clear{cursor:pointer;color:var(--smp-muted);font-size:1.2rem;line-height:1;padding:0 4px}
    .cat-clear:hover{color:var(--smp-danger)}
    .cat-dropdown{position:absolute;top:100%;left:0;right:0;z-index:100;background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:12px;padding:6px;display:grid;gap:3px;box-shadow:0 8px 24px rgba(0,0,0,.1);max-height:240px;overflow-y:auto;margin-top:4px}
    .cat-dropdown input{width:100%;padding:7px 9px;border:1px solid var(--smp-border);border-radius:8px;font-size:.85rem;box-sizing:border-box}
    .cat-loading,.cat-empty{padding:8px 9px;font-size:.8rem;color:var(--smp-muted)}
    .cat-option{padding:7px 9px;border-radius:8px;cursor:pointer;transition:background .12s}
    .cat-option:hover,.cat-option.selected{background:var(--smp-surface-soft)}
  `],
})
export class CategorySelectorComponent {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly search$ = new Subject<string>();

  @Input() selected: CategoryOption | null = null;
  @Input() placeholder = '';
  @Output() categorySelected = new EventEmitter<CategoryOption | null>();

  readonly results = signal<CategoryOption[]>([]);
  readonly loading = signal(false);

  showDropdown = false;
  searchTerm = '';

  readonly trackById = (_index: number, item: CategoryOption) => item.id;

  ngOnInit(): void {
    this.search$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((term) => this.doSearch(term));
    this.loadInitial();
  }

  onSearchInput(): void {
    this.search$.next(this.searchTerm);
  }

  selectCategory(cat: CategoryOption): void {
    this.selected = cat;
    this.showDropdown = false;
    this.searchTerm = '';
    this.categorySelected.emit(cat);
  }

  clearSelection(): void {
    this.selected = null;
    this.categorySelected.emit(null);
  }

  private loadInitial(): void {
    this.loading.set(true);
    const params = new HttpParams().set('page', '0').set('pageSize', '50');
    this.http.get<{ content: CategoryOption[] }>(this.api.url('/categories'), { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => { this.results.set(res.content ?? []); this.loading.set(false); },
        error: () => this.loading.set(false),
      });
  }

  private doSearch(term: string): void {
    this.loading.set(true);
    const params = new HttpParams().set('q', term);
    this.http.get<{ content: CategoryOption[] }>(this.api.url('/categories'), { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => { this.results.set(res.content ?? []); this.loading.set(false); },
        error: () => this.loading.set(false),
      });
  }
}
