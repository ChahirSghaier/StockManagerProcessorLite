import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, switchMap } from 'rxjs';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { GraphRendererComponent } from '../components/graph-renderer.component';
import { CausalProjectionService } from '../data/causal-projection.service';
import type { CausalGraphNode, CausalGraphView } from '../causal.model';
import { parseError } from '../../../core/utils/store-error.util';

@Component({
  selector: 'app-causal-movement-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink, PageHeaderComponent, ErrorStateComponent, SkeletonListComponent, TranslatePipe, GraphRendererComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [eyebrow]="'causal.movement.eyebrow' | translate"
      [title]="'causal.movement.title' | translate"
      [description]="'causal.movement.desc' | translate"
    />

    <app-skeleton-list *ngIf="loading()" [rows]="5" />

    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <ng-container *ngIf="graph() as g">
      <article class="smp-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'causal.movement.root_pill' | translate }}</span>
            <h3>{{ 'causal.movement.root_title' | translate }}</h3>
          </div>
          <div class="panel-actions">
            <span class="depth-badge">{{ 'causal.movement.depth_label' | translate }} {{ g.depth }}</span>
            <a class="smp-action-secondary" [routerLink]="['/app/causal/timeline']">{{ 'causal.movement.back' | translate }}</a>
          </div>
        </div>

        <app-graph-renderer [graph]="g" [movementId]="movementId()" />
      </article>

      <article class="smp-card metadata-panel">
        <div class="panel-head">
          <div>
            <span class="smp-pill smp-pill--accent">{{ 'causal.movement.metadata_pill' | translate }}</span>
            <h3>{{ 'causal.movement.metadata_title' | translate }}</h3>
          </div>
        </div>
        <div class="metadata-detail">
          <div class="detail-row">
            <span>{{ 'causal.movement.field_id' | translate }}</span>
            <strong>{{ currentMovement()?.id }}</strong>
          </div>
          <div class="detail-row">
            <span>{{ 'causal.movement.field_type' | translate }}</span>
            <strong class="tone-badge" [class]="movementToneClass()">{{ movementTypeLabel() }}</strong>
          </div>
          <div class="detail-row">
            <span>{{ 'causal.movement.field_product' | translate }}</span>
            <span>{{ currentMovement()?.metadata?.['productId'] ?? '—' }}</span>
          </div>
          <div class="detail-row">
            <span>{{ 'causal.movement.field_quantity' | translate }}</span>
            <strong>{{ currentMovement()?.metadata?.['quantity'] ?? '—' }}</strong>
          </div>
          <div class="detail-row">
            <span>{{ 'causal.movement.field_source' | translate }}</span>
            <span>{{ currentMovement()?.metadata?.['source'] ?? '—' }}</span>
          </div>
          <div class="detail-row" *ngIf="currentMovement()?.metadata?.['destination']">
            <span>{{ 'causal.movement.field_destination' | translate }}</span>
            <span>{{ currentMovement()?.metadata?.['destination'] }}</span>
          </div>
          <div class="detail-row">
            <span>{{ 'causal.movement.field_origin' | translate }}</span>
            <span>{{ currentMovement()?.metadata?.['originType'] ?? '—' }} {{ currentMovement()?.metadata?.['originId'] ?? '' }}</span>
          </div>
          <div class="detail-row">
            <span>{{ 'causal.movement.field_date' | translate }}</span>
            <span>{{ ts(currentMovement()) | date: 'dd/MM/yy HH:mm' }}</span>
          </div>
        </div>
      </article>
    </ng-container>
  `,
  styles: [`
    .panel-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: var(--smp-space-4); }
    .panel-head h3 { margin: 4px 0 0; font-size: 1rem; }
    .panel-actions { display: flex; align-items: center; gap: 8px; }
    .depth-badge { font-size: .7rem; color: var(--smp-muted); background: var(--smp-surface-soft); padding: 3px 10px; border-radius: 99px; border: 1px solid var(--smp-border); }
    .metadata-panel { margin-top: var(--smp-space-4); }
    .metadata-detail { display: grid; gap: 2px; padding: 0 var(--smp-space-4) var(--smp-space-4); }
    .detail-row { display: grid; grid-template-columns: 160px 1fr; gap: var(--smp-space-3); padding: 10px 14px; align-items: center; border-bottom: 1px solid var(--smp-border); }
    .detail-row:last-child { border-bottom: none; }
    .detail-row > span:first-child { font-size: .8rem; color: var(--smp-muted); }
    .detail-row strong { font-weight: 700; }
    .tone-badge { padding: 2px 10px; border-radius: 99px; font-size: .75rem; font-weight: 600; display: inline-block; }
    .tone-in { color: var(--smp-success); background: var(--smp-success-soft); }
    .tone-out { color: var(--smp-danger); background: var(--smp-danger-soft); }
    .tone-transfer { color: var(--smp-warning); background: var(--smp-warning-soft); }
    .tone-default { color: var(--smp-muted); background: var(--smp-surface); }
  `],
})
export class CausalMovementDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly projection = inject(CausalProjectionService);

  readonly graph = signal<CausalGraphView | null>(null);
  readonly movementId = signal('');
  readonly currentMovement = computed(() =>
    this.graph()?.nodes.find((n) => n.type === 'STOCK_MOVEMENT' && n.id === this.movementId()) ?? null,
  );
  readonly movementToneClass = computed(() => {
    const meta = this.currentMovement()?.metadata;
    const t = ((meta?.['type'] as string) ?? '').toUpperCase();
    if (t === 'IN' || t === 'ENTREE') return 'tone-in';
    if (t === 'OUT' || t === 'SORTIE') return 'tone-out';
    if (t === 'TRANSFER' || t === 'TRANSFERT') return 'tone-transfer';
    return 'tone-default';
  });
  readonly movementTypeLabel = computed(() => {
    const t = ((this.currentMovement()?.metadata?.['type'] as string) ?? '').toUpperCase();
    if (t === 'IN' || t === 'ENTREE') return 'Entrée';
    if (t === 'OUT' || t === 'SORTIE') return 'Sortie';
    return 'Transfert';
  });
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ts(mv: CausalGraphNode | null | undefined): string | number | Date {
    return mv?.metadata?.['timestamp'] as string | number | Date ?? '';
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.route.params.pipe(
      switchMap((params) => {
        const mvId = params['movementId'] as string;
        this.movementId.set(mvId);
        return this.projection.getCausalGraphByMovement(mvId).pipe(
          catchError((err) => {
            this.error.set(parseError(err, 'Failed to load movement'));
            return of(null);
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((g) => {
      if (g) {
        this.graph.set(g as CausalGraphView);
      }
      this.loading.set(false);
    });
  }
}
