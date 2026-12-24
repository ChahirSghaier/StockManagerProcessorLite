import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import { CausalApiService, EffectAtResponse } from '../../../core/causal-api';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';

@Component({
  selector: 'app-entity-view-page',
  standalone: true,
  imports: [CommonModule, RouterLink, PageHeaderComponent, ErrorStateComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [eyebrow]="'Entity View'"
      [title]="resourceKey() ?? ''"
      [description]="'Business read model — state derived from causal graph'"
    />

    <div class="smp-card" *ngIf="error()">
      <app-error-state title="Error" [description]="error() ?? ''" retryLabel="Retry" (retry)="loadEntity()" />
    </div>

    <ng-container *ngIf="currentState() as state">
      <section class="smp-card current-state">
        <h3>Current Stock State</h3>
        <div class="stock-value">{{ state.stockState }}</div>
        <div class="state-meta">
          <span>As of: {{ state.atTime | date:'medium' }}</span>
          <span>Intents: {{ state.appliedIntents.length }}</span>
          <span *ngIf="state.compensatedDelta !== 0">Compensated: {{ state.compensatedDelta }}</span>
        </div>
      </section>

      <section class="smp-card intent-history">
        <h3>Intent History ({{ state.appliedIntents.length }})</h3>
        <div class="intent-list">
          <a class="intent-row" *ngFor="let intent of state.appliedIntents; trackBy: trackIdx"
             [routerLink]="['/app/causal/graph', intent.intentId]">
            <code>{{ intent.intentId | slice:0:12 }}...</code>
            <span class="intent-kind">{{ intent.intentKind }}</span>
            <span class="mv-type">{{ intent.movementType }}</span>
            <span class="mv-qty" [class.positive]="intent.quantity > 0" [class.negative]="intent.quantity < 0">
              {{ intent.quantity >= 0 ? '+' : '' }}{{ intent.quantity }}
            </span>
          </a>
        </div>
      </section>

      <section class="smp-card quick-links">
        <h3>Analysis</h3>
        <div class="link-list">
          <a class="smp-link" [routerLink]="['/app/causal/query']" [queryParams]="{tab:'EFFECT_AT',productId:resourceKey()}">
            Query EFFECT_AT
          </a>
          <a class="smp-link" [routerLink]="['/app/causal/query']" [queryParams]="{tab:'WHAT_CAUSED',productId:resourceKey()}">
            Query WHAT_CAUSED
          </a>
          <a class="smp-link" [routerLink]="['/app/causal/timeline']" [queryParams]="{productId:resourceKey()}">
            View Timeline
          </a>
        </div>
      </section>
    </ng-container>
  `,
  styles: [`
    .current-state { text-align: center; padding: var(--smp-space-6); }
    .stock-value { font-size: 3rem; font-weight: 900; letter-spacing: -0.04em; color: var(--smp-text); }
    .state-meta { display: flex; justify-content: center; gap: var(--smp-space-4); margin-top: var(--smp-space-3); color: var(--smp-muted); font-size: var(--smp-text-sm); }
    .intent-history h3, .quick-links h3 { margin: 0 0 var(--smp-space-3); font-size: var(--smp-text-lg); }
    .intent-list { display: grid; gap: var(--smp-space-2); }
    .intent-row { display: grid; grid-template-columns: 1fr 1fr auto auto; gap: var(--smp-space-3); align-items: center; padding: var(--smp-space-2) var(--smp-space-3); border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface); text-decoration: none; color: var(--smp-text); }
    .intent-row:hover { background: var(--smp-surface-raised); }
    .intent-kind { font-weight: 600; font-size: var(--smp-text-sm); }
    .mv-type { font-size: var(--smp-text-xs); color: var(--smp-muted); }
    .mv-qty { font-weight: 700; font-family: monospace; }
    .positive { color: var(--smp-success); }
    .negative { color: var(--smp-danger); }
    .link-list { display: flex; flex-direction: column; gap: var(--smp-space-2); }
    .smp-link { padding: var(--smp-space-2) var(--smp-space-3); border-radius: 8px; background: var(--smp-primary-soft); color: var(--smp-primary); text-decoration: none; font-weight: 600; font-size: var(--smp-text-sm); }
    .smp-link:hover { background: var(--smp-primary); color: white; }
  `],
})
export class EntityViewPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CausalApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly resourceKey = signal<string | null>(null);
  readonly currentState = signal<EffectAtResponse | null>(null);
  readonly error = signal<string | null>(null);
  readonly trackIdx = (_: number) => _;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.resourceKey.set(params.get('resourceKey'));
      this.loadEntity();
    });
  }

  loadEntity(): void {
    const key = this.resourceKey();
    if (!key) return;
    this.api.effectAt(key, new Date().toISOString()).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError((err) => {
        this.error.set(err?.message ?? 'Failed to load entity state');
        return of(null);
      }),
    ).subscribe((r) => {
      if (r) { this.currentState.set(r); }
    });
  }
}
