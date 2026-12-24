import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import { CausalApiService, CausalExplanationEntry } from '../../../core/causal-api';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';

@Component({
  selector: 'app-causal-diff-page',
  standalone: true,
  imports: [CommonModule, FormsModule, PageHeaderComponent, ErrorStateComponent, EmptyStateComponent, SkeletonListComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [eyebrow]="'causal.diff.eyebrow' | translate"
      [title]="'causal.diff.title' | translate"
      [description]="'causal.diff.desc' | translate"
    />

    <div class="smp-card diff-controls">
      <div class="field">
        <label>From</label>
        <input type="datetime-local" [(ngModel)]="fromStr" />
      </div>
      <div class="field">
        <label>To</label>
        <input type="datetime-local" [(ngModel)]="toStr" />
      </div>
      <button class="smp-btn" (click)="compute()" [disabled]="!fromStr || !toStr">Compute Diff</button>
    </div>

    <div class="smp-card" *ngIf="error()">
      <app-error-state title="Error" [description]="error() ?? ''" retryLabel="Retry" (retry)="compute()" />
    </div>

    <app-skeleton-list *ngIf="loading()" [rows]="3" />

    <app-empty-state *ngIf="!loading() && !error() && !diffResponse()" icon="DIF" [title]="'causal.diff.empty_title' | translate" [description]="'causal.diff.empty_desc' | translate" />

    <ng-container *ngIf="!loading() && !error() && diffResponse() as d">
      <section class="smp-card snapshot-diff">
        <h3>Snapshot Diff</h3>
        <table class="diff-table">
          <thead><tr><th scope="col">Product</th><th scope="col">Delta</th></tr></thead>
          <tbody>
            <tr *ngFor="let e of snapshotEntries()">
              <td>{{ e.productId }}</td>
              <td [class.positive]="e.delta > 0" [class.negative]="e.delta < 0">{{ e.delta >= 0 ? '+' : '' }}{{ e.delta }}</td>
            </tr>
          </tbody>
        </table>
        <div class="formula-box" *ngIf="d.netComputation">
          <strong>Formula:</strong> <code>{{ d.netComputation }}</code>
        </div>
      </section>

      <section class="smp-card causal-explanation">
        <h3>Causal Explanation ({{ d.causalExplanation.length }})</h3>
        <div class="explanation-list">
          <div class="explanation-row" *ngFor="let e of d.causalExplanation; trackBy: trackIdx">
            <span class="exp-effect" [class.positive]="e.effect > 0" [class.negative]="e.effect < 0">{{ e.effect >= 0 ? '+' : '' }}{{ e.effect }}</span>
            <span class="exp-type">{{ e.originType }}</span>
            <span class="exp-product">{{ e.productId }}</span>
            <span class="exp-edge comp" *ngIf="e.edgeType === 'COMPENSATES'">COMPENSATES</span>
          </div>
        </div>
      </section>
    </ng-container>
  `,
  styles: [`
    .diff-controls { display: flex; gap: var(--smp-space-4); align-items: flex-end; flex-wrap: wrap; }
    .field { display: flex; flex-direction: column; gap: var(--smp-space-1); }
    .field label { font-size: var(--smp-text-sm); font-weight: 600; color: var(--smp-muted); }
    .field input { padding: 8px 12px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); color: var(--smp-text); }
    .smp-btn { padding: 8px 20px; border: none; border-radius: 10px; background: var(--smp-primary); color: white; font-weight: 700; cursor: pointer; }
    .smp-btn:disabled { opacity: .5; cursor: not-allowed; }
    .diff-table { width: 100%; border-collapse: collapse; }
    .diff-table th, .diff-table td { padding: var(--smp-space-2) var(--smp-space-3); text-align: start; border-bottom: 1px solid var(--smp-border); }
    .diff-table th { font-weight: 600; color: var(--smp-muted); font-size: var(--smp-text-sm); }
    .positive { color: var(--smp-success); font-weight: 700; }
    .negative { color: var(--smp-danger); font-weight: 700; }
    .formula-box { margin-top: var(--smp-space-3); padding: var(--smp-space-3); background: var(--smp-bg); border-radius: 10px; }
    .formula-box code { font-size: var(--smp-text-base); }
    .explanation-list { display: grid; gap: var(--smp-space-2); }
    .explanation-row { display: grid; grid-template-columns: auto 1fr 1fr auto; gap: var(--smp-space-3); align-items: center; padding: var(--smp-space-2) var(--smp-space-3); border-radius: 8px; background: var(--smp-bg); }
    .exp-effect { font-weight: 700; font-family: monospace; }
    .exp-type { font-size: var(--smp-text-sm); color: var(--smp-text); }
    .exp-product { font-size: var(--smp-text-sm); color: var(--smp-muted); }
    .exp-edge { font-size: var(--smp-text-xs); font-weight: 700; padding: 2px 8px; border-radius: 999px; }
    .exp-edge.comp { background: var(--smp-warning-soft); color: var(--smp-warning); }
  `],
})
export class CausalDiffPage {
  private readonly api = inject(CausalApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly fromStr = signal('');
  readonly toStr = signal('');
  readonly diffResponse = signal<import('../../../core/causal-api').CausalDiffResponse | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);
  readonly trackIdx = (_: number) => _;

  readonly snapshotEntries = () => {
    const d = this.diffResponse();
    if (!d) return [];
    return Object.values(d.snapshotDiff);
  };

  compute(): void {
    const from = this.fromStr();
    const to = this.toStr();
    if (!from || !to) return;
    this.loading.set(true);
    this.error.set(null);
    this.api.diff(new Date(from).toISOString(), new Date(to).toISOString()).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError((err) => {
        this.error.set(err?.message ?? 'Failed to compute diff');
        this.loading.set(false);
        return of(null);
      }),
    ).subscribe((r) => {
      if (r) { this.diffResponse.set(r); }
      this.loading.set(false);
    });
  }
}
