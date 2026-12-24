import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

export interface ReplayEntry {
  readonly index: number;
  readonly intentId: string;
  readonly kind: string;
  readonly status: string;
  readonly emittedAt: string;
  readonly source: string;
}

export interface ReplayState {
  readonly index: number;
  readonly total: number;
  readonly activeIntent: ReplayEntry | null;
  readonly hasPrevious: boolean;
  readonly hasNext: boolean;
}

/**
 * Replay Timeline — Deterministic Replay Visualization
 *
 * Renders intent execution order from kernel (NOT UI ordering).
 * Controls: step forward, step backward, jump to intent.
 *
 * ❌ NO manual sorting logic
 * ✅ Uses kernel-provided ordering (entries are pre-sorted by backend)
 * ✅ Uses EFFECT_AT for snapshots at each step
 */
@Component({
  selector: 'app-causal-replay-timeline',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rt-root">
      <div class="rt-header">
        <span class="rt-title">Replay Timeline</span>
        <span class="rt-count" *ngIf="entries.length">{{ replay().index + 1 }} / {{ replay().total }}</span>
      </div>

      <div class="rt-stream" *ngIf="entries.length; else empty">
        <div class="rt-entry" *ngFor="let entry of entries; trackBy: trackById; let i = index"
             [class.active]="i === replay().index"
             [class.past]="i < replay().index"
             [class.future]="i > replay().index"
             (click)="jump.emit(entry.intentId)">
          <div class="rt-dot" [class.accepted]="entry.status === 'ACCEPTED'"
                             [class.overruled]="entry.status === 'OVERRULED'"
                             [class.compensated]="entry.status === 'COMPENSATED'"
                             [class.pending]="entry.status === 'PENDING'">
          </div>
          <div class="rt-entry-body">
            <strong>{{ entry.kind }}</strong>
            <span class="rt-status" [class.overruled]="entry.status === 'OVERRULED'"
                                   [class.compensated]="entry.status === 'COMPENSATED'">
              {{ entry.status }}
            </span>
            <span class="rt-source">{{ entry.source }}</span>
          </div>
          <code class="rt-time">{{ entry.emittedAt | date:'HH:mm:ss' }}</code>
        </div>
      </div>

      <ng-template #empty>
        <div class="rt-empty">No intents to replay</div>
      </ng-template>

      <div class="rt-controls" *ngIf="entries.length">
        <button class="rt-btn" [disabled]="!replay().hasPrevious" (click)="stepBack.emit()">← Back</button>
        <button class="rt-btn" [disabled]="!replay().hasNext" (click)="stepForward.emit()">Next →</button>
      </div>
    </div>
  `,
  styles: [`
    .rt-root { display: grid; grid-template-rows: auto 1fr auto; height: 100%; }
    .rt-header { display: flex; justify-content: space-between; align-items: center; padding: var(--smp-space-2) var(--smp-space-3); border-bottom: 1px solid var(--smp-border); }
    .rt-title { font-size: .75rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--smp-muted); }
    .rt-count { font-size: .7rem; color: var(--smp-muted); font-family: monospace; }
    .rt-stream { overflow-y: auto; padding: var(--smp-space-2); display: grid; gap: 2px; }
    .rt-entry { display: grid; grid-template-columns: 12px 1fr auto; gap: 8px; align-items: start; padding: 6px 8px; border-radius: 6px; cursor: pointer; transition: background .1s; }
    .rt-entry:hover { background: var(--smp-surface-soft); }
    .rt-entry.active { background: var(--smp-primary-soft); border: 1px solid var(--smp-primary); }
    .rt-entry.past { opacity: .6; }
    .rt-dot { width: 10px; height: 10px; border-radius: 50%; margin-top: 4px; background: var(--smp-muted); }
    .rt-dot.accepted { background: #16a34a; }
    .rt-dot.overruled { background: #dc2626; }
    .rt-dot.compensated { background: #ca8a04; }
    .rt-dot.pending { background: #6b7280; }
    .rt-entry-body { display: grid; gap: 1px; min-width: 0; }
    .rt-entry-body strong { font-size: .75rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rt-status { font-size: .65rem; font-weight: 600; }
    .rt-status.overruled { color: #dc2626; }
    .rt-status.compensated { color: #ca8a04; }
    .rt-source { font-size: .6rem; color: var(--smp-muted); }
    .rt-time { font-size: .65rem; font-family: monospace; color: var(--smp-muted); white-space: nowrap; margin-top: 2px; }
    .rt-empty { text-align: center; padding: 24px; color: var(--smp-muted); font-size: .8rem; }
    .rt-controls { display: flex; gap: 4px; padding: var(--smp-space-2); border-top: 1px solid var(--smp-border); justify-content: center; }
    .rt-btn { padding: 4px 12px; border: 1px solid var(--smp-border); border-radius: 6px; background: var(--smp-surface); font-size: .75rem; cursor: pointer; }
    .rt-btn:disabled { opacity: .4; cursor: default; }
    .rt-btn:hover:not(:disabled) { background: var(--smp-surface-soft); }
  `],
})
export class CausalReplayTimelineComponent {
  readonly trackById = (_: number, e: ReplayEntry) => e.intentId;

  @Input() entries: ReplayEntry[] = [];
  @Input() replay: () => ReplayState = () => ({ index: 0, total: 0, activeIntent: null, hasPrevious: false, hasNext: false });
  @Output() readonly stepBack = new EventEmitter<void>();
  @Output() readonly stepForward = new EventEmitter<void>();
  @Output() readonly jump = new EventEmitter<string>();
}
