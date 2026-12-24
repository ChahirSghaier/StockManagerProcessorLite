import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { PageHeaderComponent } from '@shared/ui/page-header.component';
import { SkeletonListComponent } from '@shared/ui/skeleton-list.component';
import { ErrorStateComponent } from '@shared/ui/error-state.component';
import { ToastService } from '@core/services/toast.service';
import { ConfirmModalComponent } from '@shared/ui/confirm-modal.component';
import { SmpButtonComponent } from '@shared/ui/smp-button.component';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { RecordCountRequest } from '../../models/inventory-session.model';
import { InventoryLineTableComponent } from '../../components/inventory-line-table/inventory-line-table.component';
import { InventoryDifferenceChipComponent } from '../../components/inventory-difference-chip/inventory-difference-chip.component';
import { LocationSelectorComponent } from '../../../../../shared/business-selectors/location-selector/location-selector.component';

@Component({
  selector: 'app-inventory-session-count',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, SkeletonListComponent, ErrorStateComponent,
    InventoryLineTableComponent, InventoryDifferenceChipComponent,
    ConfirmModalComponent, LocationSelectorComponent, SmpButtonComponent],
  template: `
    @if (store.loading()) {
      <app-skeleton-list variant="table-row" [rows]="10" />
    } @else if (error()) {
      <app-error-state
        [title]="'inventory.session.error.load_detail' | translate"
        [description]="error()!"
        [retryLabel]="'inventory.session.retry' | translate"
        (retry)="retry()"
      />
    } @else if (session()) {
      <app-page-header
        [title]="('inventory.session.count.title' | translate: { num: session()!.sessionNumber })"
        [description]="'inventory.session.count.desc' | translate"
      />

      <!-- Location Selector -->
      <div class="location-filter-section">
        <label class="smp-label font-bold">{{ 'inventory.session.count.location_label' | translate }}</label>
        <app-location-selector
          [selectedCode]="selectedLocationCode()"
          [selectedLabel]="selectedLocationLabel()"
          [ariaLabel]="'inventory.session.count.location_label' | translate"
          [placeholder]="'inventory.session.count.location_ph' | translate"
          (locationSelected)="onLocationSelected($event)"
        />
      </div>

      <!-- Orphan lines warning -->
      <div class="orphan-warning" *ngIf="orphanLineCount() > 0">
        <svg class="orphan-icon" aria-hidden="true" viewBox="0 0 20 20" fill="none">
          <path d="M10 2.5 18 17H2L10 2.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M10 7v4.5M10 14.5v.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
        <span>{{ 'inventory.session.count.orphan_warning' | translate: { count: orphanLineCount() } }}</span>
      </div>

      <!-- Global progress bar -->
      <section class="progress-summary" [attr.aria-label]="'inventory.session.count.global_progress' | translate">
        <div class="progress-card">
          <div class="progress-heading">
            <span id="global-progress-label" class="progress-label">{{ 'inventory.session.count.global_progress' | translate }}</span>
            <strong class="progress-value">{{ globalCountedCount() }} / {{ session()!.lines.length }}</strong>
            <span class="progress-percent">{{ globalProgressPercent() }}%</span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"
            [attr.aria-labelledby]="'global-progress-label'" [attr.aria-valuenow]="globalProgressPercent()"
            [attr.aria-valuetext]="('inventory.session.count.counted_lines' | translate: { counted: globalCountedCount(), total: session()!.lines.length })">
            <span class="progress-fill" [style.width.%]="globalProgressPercent()"></span>
          </div>
        </div>
        <div class="progress-card" *ngIf="selectedLocationCode()">
          <div class="progress-heading">
            <span id="location-progress-label" class="progress-label">{{ selectedLocationLabel() ?? selectedLocationCode() }}</span>
            <strong class="progress-value">{{ locationCountedCount() }} / {{ locationTotalCount() }}</strong>
            <span class="progress-percent">{{ locationProgressPercent() }}%</span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"
            [attr.aria-labelledby]="'location-progress-label'" [attr.aria-valuenow]="locationProgressPercent()"
            [attr.aria-valuetext]="('inventory.session.count.counted_lines' | translate: { counted: locationCountedCount(), total: locationTotalCount() })">
            <span class="progress-fill" [style.width.%]="locationProgressPercent()"></span>
          </div>
        </div>
      </section>

      @if (!selectedLocationCode()) {
        <!-- Empty state: no location selected -->
        <div class="location-empty-state">
          <h3>{{ 'inventory.session.count.select_location_title' | translate }}</h3>
          <p class="empty-text">{{ 'inventory.session.count.select_location_hint' | translate }}</p>
        </div>
      } @else {
        <!-- Toolbar: search within selected location -->
        <div class="count-toolbar">
          <input
            class="smp-input search-input"
            type="text"
            name="searchInventory"
            [(ngModel)]="searchTerm"
            [attr.aria-label]="'inventory.session.count.search_label' | translate"
            [placeholder]="'inventory.session.count.search_ph' | translate"
          />
        </div>

        <app-inventory-line-table
          [lines]="filteredLines()"
          [showCountInput]="true"
          [countValues]="countDrafts()"
          (countValueChange)="onCountDraftChange($event)"
          (countChange)="onCountChange($event)"
        />

        <div class="count-actions">
          <a class="smp-action-secondary" [routerLink]="['/app/stock/inventory', sessionId()]">
            {{ 'common.back' | translate }}
          </a>
          @if (allCounted()) {
            <button smpButton variant="primary" type="button" [loading]="store.saving()" [disabled]="store.saving()" (click)="onSubmit()">
              {{ 'inventory.session.count.submit_btn' | translate }}
            </button>
          }
        </div>
      }
    }

    <app-confirm-modal
      [isOpen]="showConfirm()"
      [title]="'inventory.session.count.confirm_title' | translate"
      [message]="'inventory.session.count.confirm_msg' | translate"
      tone="warning"
      [confirmLabel]="'inventory.session.count.submit_btn' | translate"
      [cancelLabel]="'common.cancel' | translate"
      [processing]="store.saving()"
      (confirm)="confirmSubmit()"
      (cancel)="showConfirm.set(false)"
    />
  `,
  styles: [`
    .location-filter-section { display:grid; gap:8px; margin-bottom:1rem; padding:14px; border:1px solid var(--smp-border); border-radius:6px; background:var(--smp-surface); }
    .orphan-warning {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      background: var(--smp-warning-soft);
      border: 1px solid color-mix(in srgb,var(--smp-warning) 35%,var(--smp-border));
      border-radius: 6px;
      font-size: 0.82rem;
      color: var(--smp-warning);
      margin-bottom: 1rem;
    }
    .orphan-icon { width:18px; height:18px; flex:0 0 18px; }
    .progress-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
      gap: 12px;
      margin-bottom: 1rem;
    }
    .progress-card {
      display: grid;
      gap: 10px;
      padding: 12px 14px;
      background: var(--smp-surface);
      border: 1px solid var(--smp-border);
      border-radius: 6px;
      min-width: 0;
    }
    .progress-heading {
      display: flex;
      align-items: baseline;
      gap: 8px;
      flex-wrap: wrap;
    }
    .progress-label {
      flex: 1 1 140px;
      font-size: 0.85rem;
      font-weight: 700;
      color: var(--smp-muted);
    }
    .progress-value {
      font-size: 0.95rem;
      font-variant-numeric: tabular-nums;
      color: var(--smp-text);
    }
    .progress-percent { color: var(--smp-primary); font-size: 0.85rem; font-weight: 800; font-variant-numeric: tabular-nums; }
    .progress-track { height: 8px; overflow: hidden; border-radius: 999px; background: var(--smp-bg-subtle, #e8edf1); }
    .progress-fill { display: block; height: 100%; border-radius: inherit; background: var(--smp-success); }
    .location-empty-state {
      padding: 20px;
      border: 1px dashed var(--smp-border);
      border-radius: 6px;
      background: var(--smp-surface);
    }
    .location-empty-state h3 { margin: 0 0 6px; font-size: 1rem; }
    .location-empty-state .empty-text { margin: 0; color: var(--smp-muted); }
    .count-toolbar {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1rem;
    }
    .search-input {
      flex: 1;
      max-width: 400px;
    }
    .search-input:focus-visible { outline:3px solid var(--smp-focus-ring,var(--smp-primary)); outline-offset:2px; }
    .count-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-top: 1.5rem;
    }
    .count-actions a { margin-inline-end: auto; }
    @media (max-width: 560px) { .count-actions { justify-content: stretch; } .count-actions > * { flex: 1 1 100%; justify-content: center; } .count-actions a { margin-inline-end: 0; } }
  `],
})
export class InventorySessionCountPage {
  protected readonly store = inject(InventorySessionStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly error = signal<string | null>(null);
  readonly searchTerm = signal('');
  readonly showConfirm = signal(false);
  readonly selectedLocationCode = signal<string | null>(null);
  readonly selectedLocationLabel = signal<string | null>(null);
  readonly countDrafts = signal<Record<string, number | null>>({});

  readonly sessionId = signal<string>('');
  readonly session = computed(() => this.store.selectedSession());
  private readonly pendingCounts = new Map<string, RecordCountRequest>();
  private activeCount: { key: string; request: RecordCountRequest } | null = null;

  /** Lines belonging to the selected location, then filtered by search term */
  readonly filteredLines = computed(() => {
    const lines = this.session()?.lines ?? [];
    const locCode = this.selectedLocationCode();
    if (!locCode) return [];

    // Filter by location first
    const locationLines = lines.filter(l => l.locationCode === locCode);

    // Then apply text search
    const term = this.searchTerm().toLowerCase();
    if (!term) return locationLines;
    return locationLines.filter(l =>
      (l.label ?? '').toLowerCase().includes(term) ||
      (l.sku ?? '').toLowerCase().includes(term)
    );
  });

  /** Lines without a locationCode */
  readonly orphanLineCount = computed(() => {
    return (this.session()?.lines ?? []).filter(l => !l.locationCode).length;
  });

  /** Global progress: counted lines across all locations */
  readonly globalCountedCount = computed(() => {
    return (this.session()?.lines ?? []).filter(l => l.countedQuantity !== null).length;
  });

  /** Location progress: total lines for the selected location */
  readonly locationTotalCount = computed(() => {
    const locCode = this.selectedLocationCode();
    if (!locCode) return 0;
    return (this.session()?.lines ?? []).filter(l => l.locationCode === locCode).length;
  });

  /** Location progress: counted lines for the selected location */
  readonly locationCountedCount = computed(() => {
    const locCode = this.selectedLocationCode();
    if (!locCode) return 0;
    return (this.session()?.lines ?? []).filter(l => l.locationCode === locCode && l.countedQuantity !== null).length;
  });

  readonly globalProgressPercent = computed(() => this.toProgressPercent(this.globalCountedCount(), this.session()?.lines.length ?? 0));
  readonly locationProgressPercent = computed(() => this.toProgressPercent(this.locationCountedCount(), this.locationTotalCount()));

  /** All lines globally counted (for submit button) */
  readonly allCounted = computed(() => {
    const lines = this.session()?.lines ?? [];
    return lines.length > 0 && lines.every(l => l.countedQuantity !== null);
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.sessionId.set(id);
      this.store.loadById(id);
    } else {
      this.error.set(this.translate.instant('inventory.session.missing_session'));
    }
  }

  retry(): void {
    this.error.set(null);
    this.store.loadById(this.sessionId());
  }

  onLocationSelected(event: { code: string; label: string }): void {
    this.selectedLocationCode.set(event.code);
    this.selectedLocationLabel.set(event.label);
    this.searchTerm.set('');
  }

  onCountChange(event: RecordCountRequest): void {
    if (event.countedQuantity < 0) {
      this.toast.error(this.translate.instant('inventory.session.count.negative_error'));
      return;
    }
    const request: RecordCountRequest = {
      sessionId: this.sessionId(),
      productId: event.productId,
      unit: event.unit,
      countedQuantity: event.countedQuantity,
    };
    const key = `${request.productId}\u0000${request.unit}`;
    if (this.activeCount?.key === key && this.activeCount.request.countedQuantity === request.countedQuantity) {
      return;
    }
    const pending = this.pendingCounts.get(key);
    if (pending?.countedQuantity !== request.countedQuantity) {
      this.pendingCounts.set(key, request);
    }
    this.saveNextCount();
  }

  onCountDraftChange(event: { lineId: string; value: number | null }): void {
    this.countDrafts.update((drafts) => ({ ...drafts, [event.lineId]: event.value }));
  }

  private saveNextCount(): void {
    if (this.activeCount || this.pendingCounts.size === 0) return;

    const [key, request] = this.pendingCounts.entries().next().value as [string, RecordCountRequest];
    this.pendingCounts.delete(key);
    this.activeCount = { key, request };
    let saved = false;

    this.store.recordCount(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.activeCount = null;
        if (!saved && !this.pendingCounts.has(key)) this.pendingCounts.set(key, request);
        if (saved) this.saveNextCount();
      }),
    ).subscribe({
      next: () => { saved = true; },
      error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.count.save_error')),
    });
  }

  onSubmit(): void {
    if (this.store.saving() || !this.allCounted()) return;
    this.showConfirm.set(true);
  }

  confirmSubmit(): void {
    if (this.store.saving() || !this.allCounted()) return;
    this.showConfirm.set(false);
    this.store.submit(this.sessionId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.success(this.translate.instant('inventory.session.toast.submitted'));
        this.router.navigate(['/app/stock/inventory', this.sessionId()]);
      },
      error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.submit_error')),
    });
  }

  private toProgressPercent(counted: number, total: number): number {
    return total > 0 ? Math.min(100, Math.round((counted / total) * 100)) : 0;
  }
}
