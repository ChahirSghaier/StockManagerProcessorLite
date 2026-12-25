import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, EventEmitter, Input, Output, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import { CustomerRepository } from '../../../features/invoices/data/customer.repository';
import { Customer } from '../../../features/invoices/models/customer.model';

@Component({
  selector: 'app-customer-search-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <div class="cs-root">
      <div class="cs-control">
        <button
          #trigger
          class="cs-pill"
          type="button"
          (click)="toggleDropdown()"
          [class.active]="!!selected"
          [attr.aria-label]="selected?.fullName || displayLabel || placeholder"
          [attr.aria-expanded]="showDropdown"
          [attr.aria-controls]="listboxId"
          aria-haspopup="listbox"
        >
          <span>{{ displayLabel || selected?.fullName || placeholder }}</span>
          <span class="cs-chevron" aria-hidden="true">⌄</span>
        </button>
        <button
          *ngIf="selected"
          class="cs-clear"
          type="button"
          (click)="clearSelection()"
          [attr.aria-label]="'invoices.sale_page.customer_selection_clear' | translate"
          [title]="'invoices.sale_page.customer_selection_clear' | translate"
        >&times;</button>
      </div>
      <div *ngIf="showDropdown" class="cs-dropdown">
        <input
          #searchInput
          type="text"
          [(ngModel)]="searchTerm"
          name="csSearch"
          [placeholder]="placeholder || ('invoices.sale_page.customer_search_ph' | translate)"
          [attr.aria-label]="placeholder || ('invoices.sale_page.customer_search_ph' | translate)"
          [attr.aria-expanded]="showDropdown"
          [attr.aria-controls]="listboxId"
          [attr.aria-activedescendant]="activeOptionId()"
          role="combobox"
          aria-autocomplete="list"
          (click)="$event.stopPropagation()"
          (input)="onSearchInput()"
          (keydown)="onKeydown($event)"
          (blur)="onBlur()"
        />
        <div *ngIf="loading()" class="cs-loading" role="status" aria-live="polite">{{ 'invoices.sale_page.customer_searching' | translate }}</div>
        <div *ngIf="searchFailed()" class="cs-empty cs-error" role="alert">
          <span>{{ 'invoices.sale_page.customer_search_error' | translate }}</span>
          <button type="button" (click)="retrySearch()">{{ 'error.retry_btn' | translate }}</button>
        </div>
        <div *ngIf="!loading() && !searchFailed() && results().length === 0 && searchTerm.length > 0" class="cs-empty" role="status" aria-live="polite">
          {{ 'invoices.sale_page.customer_no_results' | translate }}
        </div>
        <div [id]="listboxId" class="cs-options" role="listbox" [attr.aria-label]="'invoices.sale_page.customer_search_ph' | translate">
          <div
            *ngFor="let c of results(); let i = index; trackBy: trackByCustomerId"
            [id]="optionId(i)"
            class="cs-option"
            [class.highlighted]="highlightedIndex === i"
            role="option"
            [attr.aria-selected]="selected && selected.id != null && selected.id === c.id"
            (click)="selectCustomer(c)"
            (mouseenter)="highlightedIndex = i"
          >
            <span>{{ c.fullName }}</span>
            <span *ngIf="c.code" class="cs-code">{{ c.code }}</span>
            <span *ngIf="c.loyaltyLevel || c.segment" class="cs-tags">
              <span *ngIf="c.loyaltyLevel && c.loyaltyLevel !== 'BRONZE'" class="cs-tag cs-loyalty">{{ c.loyaltyLevel }}</span>
              <span *ngIf="c.segment" class="cs-tag cs-segment">{{ c.segment }}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .cs-root{position:relative}.cs-control{display:flex;align-items:center;gap:4px}.cs-pill{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:1;min-width:0;padding:7px 10px;border-radius:10px;border:1px solid var(--smp-border);background:var(--smp-surface);color:var(--smp-text);cursor:pointer;font:inherit;font-size:.9rem;min-height:34px;text-align:start;transition:border-color .2s}.cs-pill.active{border-color:var(--smp-primary);background:var(--smp-primary-soft)}.cs-pill:focus-visible,.cs-clear:focus-visible,.cs-dropdown button:focus-visible{outline:2px solid var(--smp-primary);outline-offset:2px}.cs-chevron{color:var(--smp-muted);font-size:1rem}.cs-clear{flex:0 0 30px;height:30px;border:1px solid transparent;border-radius:8px;background:transparent;cursor:pointer;color:var(--smp-muted);font-size:1.2rem;line-height:1;padding:0 4px}.cs-clear:hover{color:var(--smp-danger);background:var(--smp-danger-soft)}.cs-dropdown{position:absolute;top:100%;inset-inline:0;z-index:100;background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:12px;padding:6px;display:grid;gap:3px;box-shadow:0 8px 24px rgba(0,0,0,.1);max-height:260px;overflow-y:auto;margin-top:4px}.cs-dropdown input{width:100%;padding:7px 9px;border:1px solid var(--smp-border);border-radius:8px;font-size:.85rem;box-sizing:border-box}.cs-loading,.cs-empty{padding:8px 9px;font-size:.8rem;color:var(--smp-muted)}.cs-empty{display:grid;gap:8px}.cs-error{color:var(--smp-danger)}.cs-empty button{justify-self:start;border:0;background:transparent;color:var(--smp-primary);font:inherit;font-weight:800;text-decoration:underline;cursor:pointer;padding:0}.cs-options{display:grid;gap:3px}.cs-option{display:flex;align-items:center;justify-content:space-between;padding:7px 9px;border-radius:8px;cursor:pointer;transition:background .12s;gap:6px}.cs-option:hover{background:var(--smp-surface-soft)}.cs-option.highlighted{background:var(--smp-primary-soft);outline:2px solid var(--smp-primary)}.cs-code{font-size:.72rem;color:var(--smp-muted)}.cs-tags{display:flex;gap:3px;flex-wrap:wrap}.cs-tag{font-size:.68rem;font-weight:700;padding:2px 6px;border-radius:999px;letter-spacing:.02em}.cs-loyalty{background:var(--smp-warning-soft);color:var(--smp-warning)}.cs-segment{background:var(--smp-primary-soft);color:var(--smp-primary)}
  `],
})
export class CustomerSearchSelectorComponent {
  private static nextInstanceId = 0;
  private readonly destroyRef = inject(DestroyRef);
  private readonly repository = inject(CustomerRepository);
  readonly listboxId = `customer-options-${CustomerSearchSelectorComponent.nextInstanceId++}`;

  @Input() selected: Customer | null = null;
  @Input() placeholder = '';
  @Input() displayLabel = '';
  @Output() select = new EventEmitter<Customer | null>();

  @ViewChild('searchInput') private readonly searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('trigger') private readonly trigger?: ElementRef<HTMLButtonElement>;

  readonly results = signal<Customer[]>([]);
  readonly loading = signal(false);
  readonly searchFailed = signal(false);

  showDropdown = false;
  searchTerm = '';
  highlightedIndex = -1;
  private readonly search$ = new Subject<string>();

  readonly trackByCustomerId = (_index: number, c: Customer) => c.id ?? c.code;

  optionId(index: number): string {
    return `${this.listboxId}-option-${index}`;
  }

  activeOptionId(): string | null {
    return this.highlightedIndex >= 0 && this.highlightedIndex < this.results().length
      ? this.optionId(this.highlightedIndex)
      : null;
  }

  ngOnInit(): void {
    this.search$.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((term) => this.doSearch(term));
  }

  toggleDropdown(): void {
    this.showDropdown = !this.showDropdown;
    if (this.showDropdown) {
      setTimeout(() => this.searchInput?.nativeElement.focus(), 0);
      if (!this.searchTerm) {
        this.loadInitial();
      }
    }
  }

  onSearchInput(): void {
    this.search$.next(this.searchTerm);
    this.highlightedIndex = -1;
  }

  onKeydown(event: KeyboardEvent): void {
    const items = this.results();
    switch (event.key) {
      case 'ArrowDown':
        if (!items.length) return;
        event.preventDefault();
        this.highlightedIndex = Math.min(this.highlightedIndex + 1, items.length - 1);
        break;
      case 'ArrowUp':
        if (!items.length) return;
        event.preventDefault();
        this.highlightedIndex = Math.max(this.highlightedIndex - 1, 0);
        break;
      case 'Enter':
        if (!items.length) return;
        event.preventDefault();
        if (this.highlightedIndex >= 0 && this.highlightedIndex < items.length) {
          this.selectCustomer(items[this.highlightedIndex]);
        }
        break;
      case 'Escape':
        event.preventDefault();
        this.showDropdown = false;
        setTimeout(() => this.trigger?.nativeElement.focus(), 0);
        break;
    }
  }

  onBlur(): void {
    setTimeout(() => { this.showDropdown = false; }, 200);
  }

  selectCustomer(customer: Customer): void {
    this.selected = customer;
    this.searchTerm = '';
    this.results.set([]);
    this.showDropdown = false;
    this.highlightedIndex = -1;
    this.select.emit(customer);
    setTimeout(() => this.trigger?.nativeElement.focus(), 0);
  }

  clearSelection(): void {
    this.selected = null;
    this.searchTerm = '';
    this.results.set([]);
    this.select.emit(null);
    setTimeout(() => this.trigger?.nativeElement.focus(), 0);
  }

  retrySearch(): void {
    this.loadCustomers(this.searchTerm);
  }

  private loadCustomers(term: string): void {
    this.loading.set(true);
    this.searchFailed.set(false);
    this.repository.listByQuery({ page: 0, pageSize: 10, search: term }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => {
        this.results.set(page.content);
        this.searchFailed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.searchFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  private loadInitial(): void {
    this.loadCustomers('');
  }

  private doSearch(term: string): void {
    this.loadCustomers(term);
  }
}
