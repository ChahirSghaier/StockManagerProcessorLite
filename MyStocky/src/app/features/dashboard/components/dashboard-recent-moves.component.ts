import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { StockMovement } from '../../stock/models/stock.model';
import { normalizeUnit } from '../../products/models/product.model';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { listStagger } from '../../../shared/animations/dashboard.animations';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';

@Component({
  selector: 'app-dashboard-recent-moves',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, EmptyStateComponent, SmpEnumPipe],
  animations: [listStagger],
  template: `
    <article class="smp-card recent-moves-card">
      <div class="card-head inline">
        <div>
          <span class="smp-pill success">{{ 'dashboard.admin.stock_pill' | translate }}</span>
          <h3>{{ 'dashboard.admin.recent_moves_title' | translate }}</h3>
          <p>{{ 'dashboard.admin.recent_moves_desc' | translate }}</p>
        </div>
        <div class="card-actions">
          <button class="smp-action-secondary" [class.active]="liveMode"
            type="button" (click)="toggleLive.emit()">
            {{ liveMode ? ('dashboard.admin.recent_moves_live' | translate) : ('dashboard.admin.recent_moves_auto' | translate) }}
          </button>
          <a class="smp-action-secondary" routerLink="/app/causal/timeline">{{ 'dashboard.admin.view_all' | translate }}</a>
        </div>
      </div>
      <div class="recent-moves-list" *ngIf="movements.length; else emptyMoves" [@listStagger]="movements.length">
        <a *ngFor="let move of movements; trackBy: trackByIndex"
          [routerLink]="move.produitId ? ['/app/products', move.produitId, 'audit'] : null"
          class="move-item">
          <b [class]="'move-badge ' + tone(move.type)">{{ move.type | smpEnum:'movement' }}</b>
          <div class="move-info">
            <strong>{{ move.sku || move.produitId || productFallback() }}</strong>
            <span>{{ loc(move) }}</span>
          </div>
          <div class="move-qty">{{ move.quantite ?? 0 }} <small *ngIf="move.unite">{{ ('products.unit.' + normalizeUnit(move.unite)) | translate }}</small></div>
          <small class="move-date">{{ move.createdAt | date:'short' }}</small>
          <span *ngIf="move.referenceNumber" class="move-ref">{{ move.referenceNumber }}</span>
        </a>
      </div>
      <ng-template #emptyMoves>
        <app-empty-state icon="STK" [title]="'dashboard.admin.recent_moves_empty' | translate" [description]="'dashboard.admin.recent_moves_empty_desc' | translate" />
      </ng-template>
    </article>
  `,
  styles: [`
    .recent-moves-list{display:grid;gap:8px}
    .move-item{display:grid;grid-template-columns:auto 1fr auto auto auto;gap:var(--smp-space-3);align-items:center;padding:var(--smp-space-3);border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface-soft);text-decoration:none;color:inherit;transition:border-color .2s}
    .move-item:hover{border-color:var(--smp-primary-soft)}
    .move-badge{font-size:.7rem;font-weight:900;padding:var(--smp-space-1) var(--smp-space-2);border-radius:999px;text-transform:uppercase}
    .move-badge.success{background:var(--smp-success-soft);color:var(--smp-success)}
    .move-badge.danger{background:var(--smp-danger-soft);color:var(--smp-danger)}
    .move-badge.primary{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .move-badge.warning{background:var(--smp-warning-soft);color:var(--smp-warning)}
    .move-info{display:grid;gap:2px;min-width:0}
    .move-info strong{font-size:.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .move-info span{font-size:.75rem;color:var(--smp-muted)}
    .move-qty{font-weight:900;font-size:.95rem;white-space:nowrap}
    .move-qty small{font-weight:800;color:var(--smp-muted)}
    .move-date{font-size:var(--smp-text-xs);color:var(--smp-muted);white-space:nowrap}
    .move-ref{font-size:var(--smp-text-xs);color:var(--smp-primary);font-weight:850}
    .card-actions{display:flex;gap:var(--smp-space-2);align-items:center}
    .card-actions .active{background:var(--smp-success-soft);border-color:var(--smp-success);color:var(--smp-success)}
  `],
})
export class DashboardRecentMovesComponent {
  readonly trackByIndex = (i: number) => i;
  @Input() movements: StockMovement[] = [];
  @Input() liveMode = false;
  @Output() readonly toggleLive = new EventEmitter<void>();
  private readonly translate = inject(TranslateService);
  readonly normalizeUnit = normalizeUnit;

  readonly productFallback = () => this.translate.instant('dashboard.admin.product_fallback');

  tone(type?: string): string {
    const u = (type ?? '').toUpperCase();
    if (u === 'IN' || u === 'ENTREE' || u === 'INITIALIZATION') return 'success';
    if (u === 'OUT' || u === 'SORTIE') return 'danger';
    if (u === 'TRANSFER' || u === 'TRANSFERT') return 'warning';
    return 'warning';
  }

  loc(m: StockMovement): string {
    const parts = [m.localisationSource, m.localisationDestination].filter(Boolean);
    return parts.length ? parts.join(this.translate.instant('dashboard.admin.loc_separator')) : this.translate.instant('dashboard.admin.loc_fallback');
  }
}
