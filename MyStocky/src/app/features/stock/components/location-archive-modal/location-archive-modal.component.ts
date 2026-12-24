import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-location-archive-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="modal-backdrop" (click)="close.emit()">
      <div class="modal-dialog" (click)="$event.stopPropagation()">
        <!-- CASE 1: HAS ACTIVE CHILDREN (BLOCKING HIERARCHY SAFETY) -->
        <ng-container *ngIf="hasChildren">
          <div class="modal-header header-warning">
            <div class="warning-icon-wrap">🔒</div>
            <div>
              <h3 class="modal-title text-danger">{{ 'stock.organization.archive_impossible_title' | translate }}</h3>
              <p class="modal-subtitle" *ngIf="breadcrumb">{{ breadcrumb }}</p>
              <p class="modal-subtitle" *ngIf="!breadcrumb">{{ locationLabel }}</p>
            </div>
            <button type="button" class="btn-close" (click)="close.emit()">&times;</button>
          </div>

          <div class="modal-body">
            <p class="body-intro">
              {{ 'stock.organization.archive_blocked_children_desc' | translate : { count: childrenCount } }}
            </p>
            <div class="children-alert-box">
              <span class="children-metric-val">{{ childrenCount }}</span>
              <span class="children-metric-lbl">{{ 'stock.organization.active_children_label' | translate }}</span>
            </div>
            <p class="action-hint">
              {{ 'stock.organization.archive_children_hint' | translate }}
            </p>
          </div>

          <div class="modal-footer">
            <button type="button" class="smp-action-secondary" (click)="close.emit()">
              {{ 'stock.organization.close' | translate }}
            </button>
          </div>
        </ng-container>

        <!-- CASE 2: HAS ACTIVE STOCK (BLOCKING SAFETY WARNING) -->
        <ng-container *ngIf="!hasChildren && hasStock">
          <div class="modal-header header-warning">
            <div class="warning-icon-wrap">⚠️</div>
            <div>
              <h3 class="modal-title text-danger">{{ 'stock.organization.archive_impossible_title' | translate }}</h3>
              <p class="modal-subtitle" *ngIf="breadcrumb">{{ breadcrumb }}</p>
              <p class="modal-subtitle" *ngIf="!breadcrumb">{{ locationLabel }}</p>
            </div>
            <button type="button" class="btn-close" (click)="close.emit()">&times;</button>
          </div>

          <div class="modal-body">
            <p class="body-intro">
              {{ 'stock.organization.archive_blocked_desc' | translate }}
            </p>

            <div class="stock-alert-card">
              <div class="stock-metric">
                <span class="metric-val">{{ totalQuantity }}</span>
                <span class="metric-lbl">{{ 'stock.organization.units_in_stock' | translate }}</span>
              </div>
              <div class="stock-metric">
                <span class="metric-val">{{ productCount }}</span>
                <span class="metric-lbl">{{ 'stock.organization.distinct_products' | translate }}</span>
              </div>
            </div>

            <p class="action-hint">
              {{ 'stock.organization.archive_transfer_hint' | translate }}
            </p>
          </div>

          <div class="modal-footer">
            <button type="button" class="smp-action-secondary" (click)="close.emit()">
              {{ 'stock.organization.close' | translate }}
            </button>
            <button type="button" class="smp-action-primary" (click)="goToTransfer()">
              🔄 {{ 'stock.organization.go_to_transfer' | translate }}
            </button>
          </div>
        </ng-container>

        <!-- CASE 3: EMPTY STOCK & NO CHILDREN (REASSURING SAFE CONFIRMATION) -->
        <ng-container *ngIf="!hasChildren && !hasStock">
          <div class="modal-header">
            <div>
              <h3 class="modal-title">{{ 'stock.organization.archive_confirm_title' | translate }} « {{ locationLabel }} » ?</h3>
              <p class="modal-subtitle" *ngIf="breadcrumb">{{ breadcrumb }}</p>
            </div>
            <button type="button" class="btn-close" (click)="close.emit()">&times;</button>
          </div>

          <div class="modal-body">
            <p class="body-intro">
              {{ 'stock.organization.archive_safe_desc' | translate }}
            </p>

            <div class="consequences-card">
              <div class="consequence-item">
                <span class="item-check">✓</span>
                <span class="item-text">{{ 'stock.organization.consequence_no_new_movements' | translate }}</span>
              </div>
              <div class="consequence-item">
                <span class="item-check">✓</span>
                <span class="item-text">{{ 'stock.organization.consequence_hidden_from_selectors' | translate }}</span>
              </div>
              <div class="consequence-item">
                <span class="item-check">✓</span>
                <span class="item-text">{{ 'stock.organization.consequence_history_preserved' | translate }}</span>
              </div>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="smp-action-secondary" (click)="close.emit()">
              {{ 'stock.organization.cancel' | translate }}
            </button>
            <button
              type="button"
              class="smp-action-danger"
              [disabled]="saving"
              (click)="confirmArchive.emit()"
            >
              {{ saving ? ('stock.organization.archiving' | translate) : ('stock.organization.confirm_archive_btn' | translate) }}
            </button>
          </div>
        </ng-container>
      </div>
    </div>
  `,
  styles: [`
    .modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.6);backdrop-filter:blur(4px);z-index:999;display:flex;align-items:center;justify-content:center;padding:16px}
    .modal-dialog{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:14px;width:100%;max-width:500px;max-height:calc(100dvh - 32px);box-shadow:0 24px 48px rgba(0,0,0,.2);display:flex;flex-direction:column;overflow:hidden;animation:slideUp .2s ease-out}
    @keyframes slideUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
    .modal-header{padding:12px 18px;border-bottom:1px solid var(--smp-border);display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
    .header-warning{background:var(--smp-danger-soft);border-bottom-color:var(--smp-danger-border)}
    .warning-icon-wrap{font-size:1.4rem;line-height:1}
    .modal-title{margin:0;font-size:1.05rem;font-weight:750;color:var(--smp-text);line-height:1.3}
    .modal-subtitle{margin:2px 0 0;font-size:.875rem;line-height:1.35;color:var(--smp-muted);overflow-wrap:anywhere}
    .text-danger{color:var(--smp-danger)}
    .btn-close{background:none;border:none;font-size:1.5rem;line-height:1;color:var(--smp-muted);cursor:pointer;padding:0 4px;min-width:44px;min-height:44px}
    .btn-close:hover{color:var(--smp-danger)}
    .modal-body{padding:14px 18px;min-height:0;overflow-y:auto;overscroll-behavior:contain}
    .body-intro{font-size:.9rem;color:var(--smp-text);margin:0 0 10px 0;line-height:1.45}
    .stock-alert-card{display:grid;grid-template-columns:1fr 1fr;gap:8px;background:var(--smp-danger-soft);border:1px solid var(--smp-danger-border);border-radius:10px;padding:10px;margin-bottom:10px}
    .stock-metric{display:flex;flex-direction:column;align-items:center;text-align:center}
    .metric-val{font-size:1.4rem;font-weight:800;color:var(--smp-danger)}
    .metric-lbl{font-size:.875rem;color:var(--smp-danger-deep);font-weight:600}
    .children-alert-box{display:flex;flex-direction:column;align-items:center;padding:10px;background:var(--smp-danger-soft);border:1px solid var(--smp-danger-border);border-radius:10px;margin-bottom:10px}
    .children-metric-val{font-size:1.4rem;font-weight:800;color:var(--smp-danger)}
    .children-metric-lbl{font-size:.875rem;font-weight:600;color:var(--smp-danger-deep)}
    .action-hint{font-size:.9rem;color:var(--smp-muted);margin:0;line-height:1.45}
    .consequences-card{display:flex;flex-direction:column;gap:8px;background:var(--smp-surface-soft);border:1px solid var(--smp-border);border-radius:10px;padding:10px}
    .consequence-item{display:flex;align-items:center;gap:8px;font-size:.9rem;color:var(--smp-text)}
    .item-check{color:var(--smp-success);font-weight:800;font-size:1rem}
    .modal-footer{padding:10px 18px;border-top:1px solid var(--smp-border);display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;background:var(--smp-surface-soft)}
    .smp-action-danger{background:var(--smp-danger);color:#fff;border:none;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer}
    .smp-action-danger:hover:not(:disabled){background:var(--smp-danger-deep)}
    .smp-action-danger:disabled{opacity:.6;cursor:not-allowed}
  `],
})
export class LocationArchiveModalComponent {
  @Input() locationCode = '';
  @Input() locationLabel = '';
  @Input() breadcrumb = '';
  @Input() totalQuantity = 0;
  @Input() productCount = 0;
  @Input() childrenCount = 0;
  @Input() saving = false;

  @Output() close = new EventEmitter<void>();
  @Output() confirmArchive = new EventEmitter<void>();

  get hasChildren(): boolean {
    return this.childrenCount > 0;
  }

  get hasStock(): boolean {
    return this.totalQuantity > 0 || this.productCount > 0;
  }

  constructor(private router: Router) {}

  goToTransfer(): void {
    this.close.emit();
    this.router.navigate(['/app/stock/transfer'], {
      queryParams: { fromLocation: this.locationCode },
    });
  }
}

