import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { InventoryReservationStore } from '../../stores/inventory-reservation.store';
import { ReservationResponse, ReservationStatus } from '../../models/reservation.model';

@Component({
  selector: 'app-reservation-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent,
    SkeletonListComponent, ConfirmModalComponent],
  template: `
    <app-page-header
      [eyebrow]="'stock.reservations.detail.eyebrow' | translate"
      [title]="titleLabel()"
      [description]="'stock.reservations.detail.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/reservations">
        {{ 'stock.reservations.detail.back_list' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="store.loading()" [rows]="4" />

    <app-error-state *ngIf="store.error() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="retry()" />

    <ng-container *ngIf="!store.loading() && !store.error() && reservation() as r">
      <section class="detail-grid smp-card">
        <div class="info-grid">
          <div class="info-item">
            <span>{{ 'stock.reservations.detail.product' | translate }}</span>
            <strong>{{ r.productId }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.reservations.detail.quantity' | translate }}</span>
            <strong>{{ r.quantity }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.reservations.detail.unit' | translate }}</span>
            <strong>{{ r.unit }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.reservations.detail.warehouse' | translate }}</span>
            <strong>{{ r.locationCode }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.reservations.detail.status' | translate }}</span>
            <strong [class]="'status-badge ' + statusClass(r.status)">{{ statusLabel(r.status) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.reservations.detail.created' | translate }}</span>
            <strong>{{ r.createdAt | date:'medium' }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.reservations.detail.expires' | translate }}</span>
            <strong>{{ r.expiresAt ? (r.expiresAt | date:'medium') : ('—') }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.reservations.detail.context_type' | translate }}</span>
            <strong>{{ r.contextType || ('—') }}</strong>
          </div>
          <div class="info-item wide">
            <span>{{ 'stock.reservations.detail.context_id' | translate }}</span>
            <strong>{{ r.contextId || ('—') }}</strong>
          </div>
        </div>
      </section>

      <section class="actions-strip" *ngIf="r.status === 'ACTIVE'">
        <button class="smp-action-primary" type="button" [disabled]="store.saving()" (click)="confirmAction.set('consume')">
          {{ 'stock.reservations.detail.consume_btn' | translate }}
        </button>
        <button class="smp-action-secondary" type="button" [disabled]="store.saving()" (click)="confirmAction.set('cancel')">
          {{ 'stock.reservations.detail.cancel_btn' | translate }}
        </button>
      </section>

      <section class="availability-section smp-card" *ngIf="store.availability() as a">
        <div class="avail-grid">
          <div><span>{{ 'stock.reservations.create.physical' | translate }}</span><b>{{ a.physicalQuantity }}</b></div>
          <div><span>{{ 'stock.reservations.create.reserved' | translate }}</span><b>{{ a.reservedQuantity }}</b></div>
          <div><span>{{ 'stock.reservations.create.available' | translate }}</span><b [class.low]="a.availableQuantity <= 0">{{ a.availableQuantity }}</b></div>
        </div>
      </section>
    </ng-container>

    <app-confirm-modal
      [isOpen]="!!confirmAction()"
      [title]="confirmTitle()"
      [message]="confirmMessage()"
      [tone]="confirmAction() === 'cancel' ? 'warning' : 'primary'"
      [confirmLabel]="'common.confirm' | translate"
      [cancelLabel]="'common.cancel' | translate"
      [processing]="store.saving()"
      (confirm)="executeAction()"
      (cancel)="confirmAction.set(null)"
    />
  `,
  styles: [`
    .detail-grid { padding:var(--smp-space-5); margin-bottom:16px; }
    .info-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:var(--smp-space-3); }
    .info-item { display:flex; flex-direction:column; gap:4px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:14px; padding:var(--smp-space-3); }
    .info-item.wide { grid-column:1 / -1; }
    .info-item span { font-size:.78rem; color:var(--smp-muted); font-weight:800; text-transform:uppercase; }
    .info-item strong { font-size:.95rem; }
    .status-badge { padding:4px 12px; border-radius:999px; font-size:.8rem; font-weight:800; display:inline-block; text-align:center; width:fit-content; }
    .status-badge.active { background:#E8F5E9; color:#2E7D32; }
    .status-badge.consumed { background:#E3F2FD; color:#1565C0; }
    .status-badge.cancelled { background:#FFF3E0; color:#E65100; }
    .status-badge.expired { background:#FFEBEE; color:#C62828; }
    .actions-strip { display:flex; gap:10px; margin-bottom:16px; }
    .availability-section { padding:var(--smp-space-4); }
    .avail-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:14px; }
    .avail-grid div { display:flex; flex-direction:column; gap:4px; }
    .avail-grid span { font-size:.8rem; color:var(--smp-muted); }
    .avail-grid b { font-size:1.2rem; letter-spacing:-.04em; }
    .avail-grid b.low { color:var(--smp-danger); }
    @media(max-width:700px) { .info-grid { grid-template-columns:1fr; } .avail-grid { grid-template-columns:1fr; } }
  `],
})
export class ReservationDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly translate = inject(TranslateService);
  readonly store = inject(InventoryReservationStore);

  readonly confirmAction = signal<'cancel' | 'consume' | null>(null);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadById(id);
    }
  }

  retry(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadById(id);
    }
  }

  readonly reservation = computed(() => this.store.selectedReservation());

  readonly titleLabel = computed(() => {
    const r = this.reservation();
    if (!r) return this.translate.instant('stock.reservations.detail.title_fallback');
    return `${this.translate.instant('stock.reservations.detail.title')} ${r.id.slice(0, 8)}...`;
  });

  readonly confirmTitle = computed(() => {
    return this.translate.instant(`stock.reservations.detail.confirm_${this.confirmAction()}_title`);
  });

  readonly confirmMessage = computed(() => {
    return this.translate.instant(`stock.reservations.detail.confirm_${this.confirmAction()}_msg`);
  });

  statusClass(s: ReservationStatus): string { return s.toLowerCase(); }
  statusLabel(s: ReservationStatus): string { return this.translate.instant(`stock.reservations.status_${s.toLowerCase()}`); }

  executeAction(): void {
    const action = this.confirmAction();
    const r = this.reservation();
    if (!action || !r) return;

    const obs$ = action === 'cancel'
      ? this.store.cancel(r.id)
      : this.store.consume(r.id);

    obs$.pipe(catchError(() => of(null))).subscribe(result => {
      this.confirmAction.set(null);
      if (result) {
        this.store.loadById(r.id);
        this.store.loadAvailability(r.productId, r.unit);
      }
    });
  }
}
