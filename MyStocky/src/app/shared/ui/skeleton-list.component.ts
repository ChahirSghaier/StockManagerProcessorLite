import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

type SkeletonVariant = 'line' | 'card' | 'avatar' | 'chart' | 'table-row';

@Component({
  selector: 'app-skeleton-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="skeleton-list" aria-hidden="true" [ngClass]="'skeleton-' + variant">
      <ng-container [ngSwitch]="variant">
        <ng-container *ngSwitchCase="'card'">
          <div class="skeleton-card" *ngFor="let _ of rowsArray; trackBy: trackByIndex">
            <span class="smp-skeleton card-img"></span>
            <div class="card-body">
              <span class="smp-skeleton card-line w-75"></span>
              <span class="smp-skeleton card-line w-50"></span>
            </div>
          </div>
        </ng-container>
        <ng-container *ngSwitchCase="'table-row'">
          <div class="skeleton-table-row" *ngFor="let _ of rowsArray; trackBy: trackByIndex">
            <span class="smp-skeleton cell w-20"></span>
            <span class="smp-skeleton cell w-40"></span>
            <span class="smp-skeleton cell w-25"></span>
            <span class="smp-skeleton cell w-15"></span>
          </div>
        </ng-container>
        <ng-container *ngSwitchDefault>
          <span *ngFor="let _ of rowsArray; trackBy: trackByIndex" class="smp-skeleton"></span>
        </ng-container>
      </ng-container>
    </div>
  `,
  styles: [`
    .skeleton-list { display: flex; flex-direction: column; gap: var(--smp-space-3); }
    .smp-skeleton { display: block; height: 14px; border-radius: var(--smp-radius, 6px); background: linear-gradient(90deg, var(--smp-border-soft, #F1F5F9) 25%, var(--smp-border, #E2E8F0) 50%, var(--smp-border-soft, #F1F5F9) 75%); background-size: 200% 100%; animation: shimmer 1.5s ease-in-out infinite; }
    @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
    @media (prefers-reduced-motion: reduce) { .smp-skeleton { animation: none; background: var(--smp-border, #E2E8F0); } }
    .w-15 { width: 15%; } .w-20 { width: 20%; } .w-25 { width: 25%; } .w-40 { width: 40%; } .w-50 { width: 50%; } .w-75 { width: 75%; }
    :host-context([dir="rtl"]) .smp-skeleton { background: linear-gradient(270deg, var(--smp-border-soft, #F1F5F9) 25%, var(--smp-border, #E2E8F0) 50%, var(--smp-border-soft, #F1F5F9) 75%); background-size: 200% 100%; animation: shimmer-rtl 1.5s ease-in-out infinite; }
    @keyframes shimmer-rtl { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
    .skeleton-card { display: flex; gap: var(--smp-space-3); padding: var(--smp-space-4); border-radius: var(--smp-radius-lg, 12px); background: var(--smp-surface, #FFF); border: 1px solid var(--smp-border, #E2E8F0); }
    .skeleton-card .smp-skeleton.card-img { width: 48px; height: 48px; border-radius: var(--smp-radius, 6px); flex-shrink: 0; }
    .skeleton-card .card-body { flex: 1; display: flex; flex-direction: column; gap: var(--smp-space-2); justify-content: center; }
    .skeleton-table-row { display: grid; grid-template-columns: 1fr 2fr 1fr 0.75fr; gap: var(--smp-space-3); padding: var(--smp-space-3) var(--smp-space-4); align-items: center; }
    .skeleton-table-row .cell { height: 12px; }
  `],
})
export class SkeletonListComponent {
  @Input() rows = 4;
  @Input() variant: SkeletonVariant = 'line';
  readonly trackByIndex = (i: number) => i;
  get rowsArray(): number[] {
    return Array.from({ length: this.rows }, (_, index) => index);
  }
}
