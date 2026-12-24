import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
  forwardRef,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PagedResponse } from '@core/models/paged-response.model';
import { SupplierRepository } from '../../data/supplier.repository';
import { SupplierSummary } from '../../models/supplier-summary.model';
import { SmpFieldComponent } from '../../../../shared/ui/smp-field.component';

let nextUid = 0;

@Component({
  selector: 'app-invoice-supplier-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, SmpFieldComponent],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => InvoiceSupplierSelectorComponent),
    multi: true,
  }],
  template: `
    <app-smp-field
      [label]="'invoices.supplier_selector.label' | translate"
      [required]="required"
      [error]="error"
      [errorId]="resolvedErrorId"
      [hint]="!value ? ('invoices.supplier_selector.hint' | translate) : null">

      <div class="iss-root" [class.disabled]="disabled">
        <!-- Display mode: selected supplier card -->
        <div *ngIf="value && !editing" class="iss-selected" (click)="enterEdit()" (keydown.enter)="enterEdit()" tabindex="0"
             role="button" [attr.aria-label]="'invoices.supplier_selector.change' | translate">
          <div class="iss-selected-info">
               <span class="iss-selected-heading">
                 <img src="assets/files/fournisseur.svg" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" />
                 <span class="iss-name">{{ selectedSupplier()?.name }}</span>
               </span>
            <span class="iss-detail" *ngIf="selectedSupplier()?.matriculeFiscal">
              MF: {{ selectedSupplier()?.matriculeFiscal }}
            </span>
            <span class="iss-detail" *ngIf="selectedSupplier()?.phone">
              {{ selectedSupplier()?.phone }}
            </span>
          </div>
          <span class="iss-change">{{ 'invoices.supplier_selector.change' | translate }}</span>
        </div>

        <!-- Edit mode: search input + results -->
        <div *ngIf="!value || editing" class="iss-search-wrap">
          <input
            #searchInput
            type="text"
            role="combobox"
            [attr.aria-expanded]="showDropdown()"
            [attr.aria-controls]="listboxId"
            [attr.aria-activedescendant]="highlightedIndex() >= 0 ? optionId(highlightedIndex()) : null"
            [attr.aria-invalid]="error ? 'true' : null"
            [attr.aria-describedby]="error ? resolvedErrorId : null"
            [placeholder]="'invoices.supplier_selector.placeholder' | translate"
            [value]="searchTerm"
            (input)="onSearchInput($event)"
            (keydown)="onKeydown($event)"
            (blur)="onBlur()"
            [disabled]="disabled"
          />
          <div class="iss-spinner" *ngIf="loading()"></div>

          <div *ngIf="showDropdown()" class="iss-dropdown" [id]="listboxId" role="listbox">
            <div *ngIf="loading() && results().length === 0" class="iss-option-empty">
              {{ 'invoices.supplier_selector.searching' | translate }}
            </div>
            <div *ngIf="!loading() && results().length === 0 && searchTerm.length > 0" class="iss-option-empty">
              {{ 'invoices.supplier_selector.no_results' | translate }}
            </div>
            <div *ngIf="!loading() && results().length === 0 && searchTerm.length === 0" class="iss-option-empty">
              {{ 'invoices.supplier_selector.type_to_search' | translate }}
            </div>
            <div
              *ngFor="let s of results(); let i = index; trackBy: trackById"
              class="iss-option"
              [class.highlighted]="highlightedIndex() === i"
              [id]="optionId(i)"
              role="option"
              [attr.aria-selected]="highlightedIndex() === i"
              (mousedown)="$event.preventDefault()"
              (click)="selectSupplier(s)"
              (mouseenter)="highlightedIndex.set(i)"
            >
              <div class="iss-option-main">
                <img src="assets/files/fournisseur.svg" class="domain-icon domain-icon-xs" alt="" aria-hidden="true" />
                <span class="iss-option-name">{{ s.name }}</span>
                <span class="iss-option-code" *ngIf="s.code">{{ s.code }}</span>
              </div>
              <div class="iss-option-meta">
                <span *ngIf="s.matriculeFiscal" class="iss-option-mf">MF: {{ s.matriculeFiscal }}</span>
                <span *ngIf="s.phone" class="iss-option-phone">{{ s.phone }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Clear button -->
        <button *ngIf="value && !disabled" type="button" class="iss-clear"
                (click)="clearSelection(); $event.stopPropagation()"
                [attr.aria-label]="'invoices.supplier_selector.clear' | translate">
          &times;
        </button>
      </div>
    </app-smp-field>
  `,
  styles: [`
    .iss-root{position:relative}
    .iss-root.disabled{opacity:.6;pointer-events:none}
    .iss-selected{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid var(--smp-border);border-radius:15px;background:var(--smp-surface-soft);cursor:pointer;transition:border-color .2s}
    .iss-selected:hover{border-color:var(--smp-primary)}
    .iss-selected:focus{outline:none;border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .iss-selected-info{display:flex;flex-direction:column;gap:2px}
    .iss-selected-heading{display:flex;align-items:center;gap:7px}
    .iss-name{font-weight:700;font-size:.9rem;color:var(--smp-text)}
    .iss-detail{font-size:.78rem;color:var(--smp-muted)}
    .iss-change{font-size:.75rem;color:var(--smp-primary);font-weight:600;white-space:nowrap}
    .iss-search-wrap{position:relative}
    .iss-search-wrap input{width:100%;padding:10px 36px 10px 12px;border:1px solid var(--smp-border);border-radius:15px;background:var(--smp-surface-soft);font-size:.9rem;font-weight:600;color:var(--smp-text);outline:0;transition:border-color .2s,box-shadow .2s;box-sizing:border-box}
    .iss-search-wrap input:focus{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .iss-spinner{position:absolute;right:12px;top:50%;transform:translateY(-50%);width:16px;height:16px;border:2px solid var(--smp-border);border-top-color:var(--smp-primary);border-radius:50%;animation:iss-spin .6s linear infinite}
    @keyframes iss-spin{to{transform:translateY(-50%) rotate(360deg)}}
    .iss-dropdown{position:absolute;top:100%;left:0;right:0;z-index:100;background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:12px;padding:4px;display:grid;gap:2px;box-shadow:0 8px 24px rgba(0,0,0,.1);max-height:260px;overflow-y:auto;margin-top:4px}
    .iss-option-empty{padding:10px 12px;font-size:.8rem;color:var(--smp-muted);text-align:center}
    .iss-option{padding:8px 12px;border-radius:8px;cursor:pointer;transition:background .12s}
    .iss-option:hover{background:var(--smp-surface-soft)}
    .iss-option.highlighted{background:var(--smp-primary-soft);outline:2px solid var(--smp-primary)}
    .iss-option-main{display:flex;align-items:center;gap:6px}
    .iss-option-name{font-weight:700;font-size:.88rem;color:var(--smp-text)}
    .iss-option-code{font-size:.72rem;color:var(--smp-muted)}
    .iss-option-meta{display:flex;gap:8px;margin-top:2px}
    .iss-option-mf,.iss-option-phone{font-size:.72rem;color:var(--smp-muted)}
    .iss-clear{position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;color:var(--smp-muted);font-size:1.2rem;cursor:pointer;padding:4px 8px;border-radius:8px;line-height:1}
    .iss-clear:hover{color:var(--smp-danger);background:var(--smp-danger-soft)}
  `],
})
export class InvoiceSupplierSelectorComponent implements ControlValueAccessor {
  private readonly destroyRef = inject(DestroyRef);
  private readonly repository = inject(SupplierRepository);
  private readonly cdr = inject(ChangeDetectorRef);

  @Input() required = false;
  @Input() error: string | null = null;
  @Input() errorId = '';
  @Input() disabled = false;

  @Output() supplierChanged = new EventEmitter<SupplierSummary | null>();

  @ViewChild('searchInput') private readonly searchInput?: ElementRef<HTMLInputElement>;

  readonly results = signal<SupplierSummary[]>([]);
  readonly loading = signal(false);
  readonly showDropdown = signal(false);
  readonly highlightedIndex = signal(-1);

  value: string | null = null;
  searchTerm = '';
  editing = false;

  readonly selectedSupplier = signal<SupplierSummary | null>(null);
  private readonly supplierCache = new Map<string, SupplierSummary>();

  private readonly generatedErrorId = `iss-error-${nextUid++}`;
  readonly listboxId = `iss-listbox-${nextUid++}`;
  private readonly search$ = new Subject<string>();

  private onChange: (v: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  readonly trackById = (_index: number, s: SupplierSummary) => s.id;

  get resolvedErrorId(): string {
    return this.errorId || this.generatedErrorId;
  }

  optionId(index: number): string {
    return `${this.listboxId}-opt-${index}`;
  }

  ngOnInit(): void {
    this.search$.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((term: string) => this.doSearch(term));
  }

  writeValue(v: string | null): void {
    this.value = v;
    if (v && this.supplierCache.has(v)) {
      this.selectedSupplier.set(this.supplierCache.get(v)!);
    } else if (v) {
      this.loadSupplier(v);
    } else {
      this.selectedSupplier.set(null);
    }
    this.editing = false;
    this.cdr.markForCheck();
  }

  registerOnChange(fn: (v: string | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; this.cdr.markForCheck(); }

  enterEdit(): void {
    if (this.disabled) return;
    this.editing = true;
    this.searchTerm = '';
    setTimeout(() => this.searchInput?.nativeElement.focus(), 0);
    this.showDropdown.set(false);
  }

  onSearchInput(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.highlightedIndex.set(-1);
    this.showDropdown.set(true);
    this.search$.next(this.searchTerm);
  }

  onKeydown(event: KeyboardEvent): void {
    const items = this.results();
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.highlightedIndex.set(Math.min(this.highlightedIndex() + 1, items.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.highlightedIndex.set(Math.max(this.highlightedIndex() - 1, 0));
        break;
      case 'Enter':
        event.preventDefault();
        if (this.highlightedIndex() >= 0 && this.highlightedIndex() < items.length) {
          this.selectSupplier(items[this.highlightedIndex()]);
        }
        break;
      case 'Escape':
        event.preventDefault();
        this.showDropdown.set(false);
        this.editing = false;
        break;
    }
  }

  onBlur(): void {
    setTimeout(() => {
      this.showDropdown.set(false);
      if (!this.value) this.editing = false;
      this.onTouched();
      this.cdr.markForCheck();
    }, 200);
  }

  selectSupplier(supplier: SupplierSummary): void {
    this.value = supplier.id;
    this.selectedSupplier.set(supplier);
    this.supplierCache.set(supplier.id, supplier);
    this.searchTerm = '';
    this.results.set([]);
    this.showDropdown.set(false);
    this.highlightedIndex.set(-1);
    this.editing = false;
    this.onChange(supplier.id);
    this.supplierChanged.emit(supplier);
    this.cdr.markForCheck();
  }

  clearSelection(): void {
    this.value = null;
    this.selectedSupplier.set(null);
    this.searchTerm = '';
    this.results.set([]);
    this.showDropdown.set(false);
    this.highlightedIndex.set(-1);
    this.editing = false;
    this.onChange(null);
    this.supplierChanged.emit(null);
    this.cdr.markForCheck();
  }

  private loadSupplier(id: string): void {
    this.repository.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (s: SupplierSummary) => {
        this.selectedSupplier.set(s);
        this.supplierCache.set(id, s);
        this.cdr.markForCheck();
      },
      error: () => {
        this.selectedSupplier.set(null);
        this.cdr.markForCheck();
      },
    });
  }

  private doSearch(term: string): void {
    if (!term || term.length < 1) {
      this.results.set([]);
      this.loading.set(false);
      this.cdr.markForCheck();
      return;
    }
    this.loading.set(true);
    this.repository.listByQuery({ page: 0, pageSize: 10, search: term })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page: PagedResponse<SupplierSummary>) => {
          this.results.set(page.content);
          this.loading.set(false);
          this.cdr.markForCheck();
        },
        error: () => {
          this.results.set([]);
          this.loading.set(false);
          this.cdr.markForCheck();
        },
      });
  }
}
