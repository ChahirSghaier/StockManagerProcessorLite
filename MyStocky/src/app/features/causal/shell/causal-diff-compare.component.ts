import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import type { CausalDiffResponse } from '../../../core/kernel/kernel.types';

/**
 * Side-by-side Diff Compare — Pure Projection
 *
 * Renders backend-provided diff structures side by side.
 *
 * ❌ NO diff recomputation
 * ❌ NO arithmetic reconstruction
 * ❌ NO intent merging
 * ✅ Only render backend-provided structures
 */
@Component({
  selector: 'app-causal-diff-compare',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dc-root" *ngIf="left && right">
      <div class="dc-header">
        <span class="dc-label left">t1: {{ left.from | slice:0:16 }}…</span>
        <span class="dc-label right">t2: {{ right.from | slice:0:16 }}…</span>
      </div>

      <div class="dc-panels">
        <div class="dc-panel">
          <div class="dc-panel-title">State Delta</div>
          <div class="dc-panel-body">
            <div class="dc-row head">
              <span>Product</span>
              <span class="num">Delta</span>
            </div>
            <div class="dc-row" *ngFor="let diff of leftDiffEntries(); trackBy: trackStr">
              <span>Produit #{{ diff.productId }}</span>
              <span class="num" [class.positive]="diff.delta > 0" [class.negative]="diff.delta < 0">
                {{ diff.delta > 0 ? '+' : '' }}{{ diff.delta }}
              </span>
            </div>
          </div>
        </div>

        <div class="dc-panel">
          <div class="dc-panel-title">Causal Explanations</div>
          <div class="dc-panel-body">
            <div class="dc-row head">
              <span>Type</span>
              <span class="num">Effect</span>
              <span>Edge</span>
            </div>
            <div class="dc-row" *ngFor="let exp of left.causalExplanation ?? []; trackBy: trackExp">
              <span>{{ exp.originType }}</span>
              <span class="num" [class.positive]="exp.effect > 0" [class.negative]="exp.effect < 0">
                {{ exp.effect > 0 ? '+' : '' }}{{ exp.effect }}
              </span>
              <span class="dc-badge">{{ exp.edgeType ?? '—' }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="dc-formula" *ngIf="left.netComputation">
        <span class="dc-formula-label">Net:</span>
        <code>{{ left.netComputation }}</code>
      </div>
    </div>
  `,
  styles: [`
    .dc-root { display: grid; gap: var(--smp-space-3); }
    .dc-header { display: grid; grid-template-columns: 1fr 1fr; gap: var(--smp-space-3); }
    .dc-label { padding: var(--smp-space-2) var(--smp-space-3); border-radius: 8px; font-size: .75rem; font-weight: 600; }
    .dc-label.left { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .dc-label.right { background: var(--smp-surface-soft); color: var(--smp-muted); }
    .dc-panels { display: grid; grid-template-columns: 1fr 1fr; gap: var(--smp-space-3); }
    .dc-panel { border: 1px solid var(--smp-border); border-radius: 10px; overflow: hidden; }
    .dc-panel-title { font-size: .75rem; font-weight: 600; padding: var(--smp-space-2) var(--smp-space-3); background: var(--smp-surface-soft); border-bottom: 1px solid var(--smp-border); }
    .dc-panel-body { display: grid; gap: 2px; padding: var(--smp-space-2); }
    .dc-row { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; padding: 4px 8px; font-size: .75rem; align-items: center; }
    .dc-row.head { font-weight: 600; color: var(--smp-muted); font-size: .7rem; text-transform: uppercase; }
    .num { font-family: monospace; font-weight: 600; text-align: right; }
    .num.positive { color: #16a34a; }
    .num.negative { color: #dc2626; }
    .dc-badge { font-size: .65rem; background: var(--smp-surface-soft); padding: 1px 6px; border-radius: 4px; }
    .dc-formula { padding: var(--smp-space-2) var(--smp-space-3); background: var(--smp-surface-soft); border-radius: 8px; display: flex; gap: 8px; align-items: center; }
    .dc-formula-label { font-size: .7rem; font-weight: 600; color: var(--smp-muted); }
    .dc-formula code { font-size: .75rem; font-family: monospace; }
  `],
})
export class CausalDiffCompareComponent {
  readonly trackStr = (_: number, s: { productId: string }) => s.productId;
  readonly trackExp = (_: number, e: { originType: string; effect: number }) => e.originType + e.effect;

  @Input({ required: true }) left: CausalDiffResponse | null = null;
  @Input({ required: true }) right: CausalDiffResponse | null = null;

  leftDiffEntries(): Array<{ productId: string; delta: number }> {
    if (!this.left?.snapshotDiff) return [];
    return Object.entries(this.left.snapshotDiff).map(([productId, d]) => ({ productId, delta: d.delta }));
  }
}
