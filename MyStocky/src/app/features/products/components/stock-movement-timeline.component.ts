import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { StockMovement } from '../../stock/models/stock.model';
import { normalizedMovementType } from '../../../shared/utils/product-utils';
import { normalizeUnit } from '../models/product.model';

@Component({
  selector: 'app-stock-movement-timeline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <div class="timeline" *ngIf="movements?.length; else emptyMovements">
      <article class="movement-row" *ngFor="let mv of movements; trackBy: trackByIndex">
        <div class="movement-marker" [class]="normalizedMovementType(mv.type).toLowerCase()"></div>
        <div class="movement-body">
          <div class="movement-head">
            <b class="movement-type-badge" [class]="normalizedMovementType(mv.type).toLowerCase()">
              {{ 'products.movement_type.' + normalizedMovementType(mv.type) | translate }}
            </b>
            <span class="movement-date">{{ mv.createdAt | date:'short' }}</span>
          </div>
          <div class="movement-detail">
            <span *ngIf="mv.quantite != null">
              <strong>{{ mv.quantite }}</strong> <span *ngIf="mv.unite">{{ ('products.unit.' + normalizeUnit(mv.unite)) | translate }}</span>
            </span>
            <span *ngIf="mv.localisationSource || mv.localisationDestination">
              {{ mv.localisationSource || '—' }} → {{ mv.localisationDestination || '—' }}
            </span>
            <span *ngIf="mv.performedBy">{{ mv.performedBy }}</span>
          </div>
          <div class="movement-foot" *ngIf="mv.referenceNumber">
            <a [routerLink]="['/app/invoices/history', mv.referenceId]" class="movement-ref">
              {{ mv.referenceNumber }}
            </a>
          </div>
        </div>
        <div class="movement-qty" [class.in]="isInbound(mv)" [class.out]="isOutbound(mv)">
          {{ isInbound(mv) ? '+' : isOutbound(mv) ? '-' : '' }}{{ mv.quantite ?? 0 }}
        </div>
      </article>
    </div>
    <ng-template #emptyMovements>
      <p class="empty-movements">{{ 'products.detail.no_movements' | translate }}</p>
    </ng-template>
  `,
  styles: [`
    .timeline { display: grid; gap: 8px; }
    .movement-row { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; padding: 14px 16px; border: 1px solid var(--smp-border); border-radius: 14px; background: var(--smp-surface-raised); }
    .movement-row:hover { border-color: var(--smp-primary-soft); }
    .movement-marker { width: 4px; border-radius: 999px; flex-shrink: 0; }
    .movement-marker.in { background: var(--smp-success); }
    .movement-marker.out { background: var(--smp-danger); }
    .movement-marker.transfer { background: var(--smp-primary); }
    .movement-body { display: grid; gap: 6px; min-width: 0; }
    .movement-head { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .movement-type-badge { font-size: var(--smp-text-xs); font-weight: 900; padding: 3px 8px; border-radius: 999px; text-transform: uppercase; letter-spacing: .03em; }
    .movement-type-badge.in { background: var(--smp-success-soft); color: var(--smp-success); }
    .movement-type-badge.out { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .movement-type-badge.transfer { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .movement-date { font-size: var(--smp-text-sm); color: var(--smp-muted); font-weight: 800; }
    .movement-detail { display: flex; gap: 14px; flex-wrap: wrap; font-size: .85rem; color: var(--smp-text); }
    .movement-detail strong { font-weight: 900; }
    .movement-foot { display: flex; gap: 10px; flex-wrap: wrap; }
    .movement-ref { font-size: var(--smp-text-sm); color: var(--smp-primary); font-weight: 850; text-decoration: none; }
    .movement-ref:hover { text-decoration: underline; }
    .movement-qty { font-size: 1.1rem; font-weight: 900; letter-spacing: -.04em; align-self: center; padding: 4px 10px; border-radius: 10px; background: var(--smp-surface-soft); }
    .movement-qty.in { color: var(--smp-success); }
    .movement-qty.out { color: var(--smp-danger); }
    .empty-movements { padding: 24px; text-align: center; color: var(--smp-muted); border: 2px dashed var(--smp-border); border-radius: 14px; }
  `],
})
export class StockMovementTimelineComponent {
  @Input() movements: StockMovement[] = [];

  readonly trackByIndex = (i: number) => i;
  readonly normalizedMovementType = normalizedMovementType;
  readonly normalizeUnit = normalizeUnit;

  isInbound(mv: StockMovement): boolean {
    const t = normalizedMovementType(mv.type);
    return t === 'IN' || t === 'INITIALIZATION';
  }

  isOutbound(mv: StockMovement): boolean {
    const t = normalizedMovementType(mv.type);
    return t === 'OUT';
  }
}
