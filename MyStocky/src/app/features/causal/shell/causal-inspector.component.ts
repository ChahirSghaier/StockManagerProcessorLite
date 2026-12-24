import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, signal } from '@angular/core';
import type { CausalityStackEntry } from './causal-workspace.service';

export interface InspectorModel {
  readonly nodeId: string;
  readonly label: string;
  readonly type: string;
  readonly priorityClass: string | null;
  readonly status: string | null;
  readonly compensatedBy: string[];
  readonly overruledBy: string | null;
  readonly overrules: string[];
  readonly causalParents: string[];
  readonly executionOutcome: string | null;
  readonly metadata: Record<string, unknown>;
  readonly causalityStack?: CausalityStackEntry[];
}

/**
 * Inspector Panel — Causal Debugger View
 *
 * Pure presentation of already-computed causal truth.
 *
 * ❌ NO kernel calls
 * ❌ NO BFS / graph traversal
 * ❌ NO compensation inference
 *
 * ✅ Viewer of precomputed InspectorModel from workspace
 * ✅ Causality Stack tab = debugger stack trace for business causality
 */
@Component({
  selector: 'app-causal-inspector',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ci-root" *ngIf="model as m">
      <div class="ci-header">
        <div class="ci-type-badge" [class.intent]="m.type === 'INTENT'" [class.movement]="m.type === 'STOCK_MOVEMENT'">
          {{ m.type === 'INTENT' ? 'INTENT' : 'MOVEMENT' }}
        </div>
        <strong class="ci-label">{{ m.label }}</strong>
        <code class="ci-id">{{ m.nodeId | slice:0:14 }}…</code>
      </div>

      <!-- TABS -->
      <div class="ci-tabs">
        <button class="ci-tab" [class.active]="activeTab() === 'summary'" (click)="activeTab.set('summary')">Summary</button>
        <button class="ci-tab" [class.active]="activeTab() === 'stack'" (click)="activeTab.set('stack')" *ngIf="m.causalityStack?.length">Stack</button>
        <button class="ci-tab" [class.active]="activeTab() === 'comp'  " (click)="activeTab.set('comp')" *ngIf="m.compensatedBy.length || m.overruledBy">Edges</button>
      </div>

      <!-- SUMMARY TAB -->
      <div class="ci-tab-content" *ngIf="activeTab() === 'summary'">
        <div class="ci-section">
          <div class="ci-row">
            <span class="ci-field">Priority</span>
            <span class="ci-value" [class.p0]="m.priorityClass === 'P0'"
                                 [class.p1]="m.priorityClass === 'P1'"
                                 [class.p2]="m.priorityClass === 'P2'"
                                 [class.p3]="m.priorityClass === 'P3'">
              {{ m.priorityClass ?? '—' }}
            </span>
          </div>
          <div class="ci-row">
            <span class="ci-field">Status</span>
            <span class="ci-value">{{ m.status ?? '—' }}</span>
          </div>
          <div class="ci-row">
            <span class="ci-field">Outcome</span>
            <span class="ci-value">{{ m.executionOutcome ?? '—' }}</span>
          </div>
        </div>
      </div>

      <!-- CAUSALITY STACK TAB -->
      <div class="ci-tab-content" *ngIf="activeTab() === 'stack' && m.causalityStack as stack">
        <div class="ci-stack">
          <div class="ci-stack-entry" *ngFor="let entry of stack; trackBy: trackStack; let last = last">
            <div class="ci-stack-marker" [class.origin]="entry.type === 'ORIGIN'"
                                         [class.compensates]="entry.type === 'COMPENSATES'"
                                         [class.overrules]="entry.type === 'OVERRULES'">
              {{ entry.type === 'ORIGIN' ? 'O' : entry.type === 'COMPENSATES' ? 'C' : 'O' }}
            </div>
            <div class="ci-stack-body">
              <strong>{{ entry.label }}</strong>
              <code>{{ entry.intentId | slice:0:10 }}…</code>
            </div>
            <span class="ci-stack-depth">#{{ entry.depth }}</span>
            <div class="ci-stack-arrow" *ngIf="!last">&darr;</div>
          </div>
        </div>
      </div>

      <!-- EDGES TAB -->
      <div class="ci-tab-content" *ngIf="activeTab() === 'comp'">
        <div class="ci-section" *ngIf="m.causalParents.length">
          <div class="ci-section-title">Causal Parents</div>
          <div class="ci-chip-list">
            <span class="ci-chip" *ngFor="let p of m.causalParents; trackBy: trackStr">{{ p | slice:0:10 }}…</span>
          </div>
        </div>
        <div class="ci-section" *ngIf="m.compensatedBy.length">
          <div class="ci-section-title compensated">Compensated By</div>
          <div class="ci-chip-list">
            <span class="ci-chip chip-compensated" *ngFor="let c of m.compensatedBy; trackBy: trackStr">{{ c | slice:0:10 }}…</span>
          </div>
        </div>
        <div class="ci-section" *ngIf="m.overruledBy">
          <div class="ci-section-title overruled">Overruled By</div>
          <div class="ci-chip-list">
            <span class="ci-chip chip-overruled">{{ m.overruledBy | slice:0:10 }}…</span>
          </div>
        </div>
        <div class="ci-section" *ngIf="m.overrules.length">
          <div class="ci-section-title">Overrules</div>
          <div class="ci-chip-list">
            <span class="ci-chip" *ngFor="let o of m.overrules; trackBy: trackStr">{{ o | slice:0:10 }}…</span>
          </div>
        </div>
      </div>

      <button class="ci-close" *ngIf="closable" (click)="close.emit()">&times;</button>
    </div>
  `,
  styles: [`
    .ci-root { position: relative; padding: var(--smp-space-3); border: 1px solid var(--smp-border); border-radius: 12px; background: var(--smp-surface); font-size: .8rem; display: grid; gap: var(--smp-space-3); min-width: 300px; }
    .ci-header { display: flex; align-items: center; gap: 8px; }
    .ci-type-badge { font-size: .6rem; font-weight: 700; padding: 2px 8px; border-radius: 99px; }
    .ci-type-badge.intent { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .ci-type-badge.movement { background: var(--smp-success-soft); color: var(--smp-success); }
    .ci-label { font-size: .9rem; }
    .ci-id { font-family: monospace; font-size: .7rem; color: var(--smp-muted); }
    .ci-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--smp-border); }
    .ci-tab { padding: 4px 10px; font-size: .7rem; font-weight: 600; border: none; background: none; cursor: pointer; color: var(--smp-muted); border-bottom: 2px solid transparent; }
    .ci-tab.active { color: var(--smp-primary); border-bottom-color: var(--smp-primary); }
    .ci-tab-content { display: grid; gap: var(--smp-space-2); }
    .ci-section { display: grid; gap: 4px; }
    .ci-section-title { font-size: .7rem; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--smp-muted); }
    .ci-section-title.compensated { color: #16a34a; }
    .ci-section-title.overruled { color: #dc2626; }
    .ci-row { display: flex; justify-content: space-between; align-items: center; padding: 4px 0; border-bottom: 1px solid var(--smp-border); }
    .ci-field { color: var(--smp-muted); }
    .ci-value { font-weight: 600; }
    .ci-value.p0 { color: #dc2626; }
    .ci-value.p1 { color: #ea580c; }
    .ci-value.p2 { color: #ca8a04; }
    .ci-value.p3 { color: var(--smp-muted); }
    .ci-chip-list { display: flex; flex-wrap: wrap; gap: 4px; }
    .ci-chip { font-size: .7rem; font-family: monospace; background: var(--smp-surface-soft); padding: 2px 8px; border-radius: 4px; }
    .ci-chip.chip-compensated { background: #dcfce7; color: #16a34a; }
    .ci-chip.chip-overruled { background: #fee2e2; color: #dc2626; }
    .ci-stack { display: grid; gap: 0; }
    .ci-stack-entry { display: grid; grid-template-columns: 20px 1fr auto; gap: 6px; align-items: center; padding: 4px 0; }
    .ci-stack-marker { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-size: .6rem; font-weight: 700; color: white; }
    .ci-stack-marker.origin { background: var(--smp-primary); }
    .ci-stack-marker.compensates { background: #16a34a; }
    .ci-stack-marker.overrules { background: #dc2626; }
    .ci-stack-body { display: grid; gap: 1px; }
    .ci-stack-body strong { font-size: .75rem; }
    .ci-stack-body code { font-size: .65rem; font-family: monospace; color: var(--smp-muted); }
    .ci-stack-depth { font-size: .65rem; color: var(--smp-muted); font-family: monospace; }
    .ci-stack-arrow { grid-column: 1; font-size: .7rem; color: var(--smp-muted); text-align: center; }
    .ci-close { position: absolute; top: 6px; right: 8px; background: none; border: none; font-size: 1.1rem; color: var(--smp-muted); cursor: pointer; }
    .ci-close:hover { color: var(--smp-danger); }
  `],
})
export class CausalInspectorComponent {
  readonly trackStr = (_: number, s: string) => s;
  readonly trackStack = (_: number, e: CausalityStackEntry) => e.intentId;

  readonly activeTab = signal<'summary' | 'stack' | 'comp'>('summary');

  @Input({ required: true }) model: InspectorModel | null = null;
  @Input() closable = false;
  @Output() readonly close = new EventEmitter<void>();
}
