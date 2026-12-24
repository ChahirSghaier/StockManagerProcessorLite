import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CausalWorkspaceService } from '../shell/causal-workspace.service';
import type { CausalGraphView } from '../causal.model';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

/**
 * Trace Panel — Pure Projection of Workspace State
 *
 * ❌ NO HTTP
 * ❌ NO kernel services
 * ❌ NO inference
 * ✅ ONLY derived projection via computed()
 */
@Component({
  selector: 'app-causal-trace-page',
  standalone: true,
  imports: [CommonModule, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="trace-panel">
      <h2 class="panel-title">Trace — Full Graph Traversal</h2>

      <app-empty-state *ngIf="!workspace.traceResult(); else graph" icon="TRC" title="Select an intent to trace its causal graph." />

      <ng-template #graph>
        <div class="trace-meta" *ngIf="graphView() as g">
          <span class="meta-pill">Root: {{ g.rootIntentId | slice:0:12 }}…</span>
          <span class="meta-pill">Depth: {{ g.depth }}</span>
          <span class="meta-pill">Nodes: {{ g.nodes.length }}</span>
          <span class="meta-pill">Edges: {{ g.edges.length }}</span>
        </div>

        <div class="graph-container" *ngIf="graphView() as g">
          <div class="node-list">
            <div class="graph-node" *ngFor="let node of g.nodes; trackBy: trackById"
                 [class.selected]="node.id === workspace.selectedNode()"
                 (click)="workspace.selectNode(node.id)">
              <div class="node-type-badge" [class.intent]="node.type === 'INTENT'" [class.movement]="node.type === 'STOCK_MOVEMENT'">
                {{ node.type === 'INTENT' ? 'I' : 'M' }}
              </div>
              <div class="node-info">
                <strong>{{ node.label }}</strong>
                <code>{{ node.id | slice:0:10 }}…</code>
              </div>
            </div>
          </div>

          <div class="edge-list">
            <div class="edge-row" *ngFor="let edge of g.edges; trackBy: trackEdge">
              <span class="edge-badge" [class.generated]="edge.relation === 'GENERATED'"
                                         [class.precedes]="edge.relation === 'PRECEDES'"
                                         [class.compensates]="edge.relation === 'COMPENSATES'"
                                         [class.overrules]="edge.relation === 'OVERRULES'">
                {{ edge.relation }}
              </span>
              <code>{{ edge.from | slice:0:8 }}…</code>
              <span class="arrow">&rarr;</span>
              <code>{{ edge.to | slice:0:8 }}…</code>
            </div>
          </div>
        </div>
      </ng-template>
    </div>
  `,
  styles: [`
    .trace-panel { }
    .panel-title { font-size: 1rem; font-weight: 700; margin: 0 0 var(--smp-space-3); }
    .trace-meta { display: flex; gap: 8px; margin-bottom: var(--smp-space-3); }
    .meta-pill { font-size: .7rem; background: var(--smp-surface-soft); padding: 3px 10px; border-radius: 99px; color: var(--smp-muted); }
    .graph-container { display: grid; gap: var(--smp-space-4); }
    .node-list { display: flex; flex-wrap: wrap; gap: 6px; }
    .graph-node { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); cursor: pointer; transition: all .12s; min-width: 160px; }
    .graph-node:hover { border-color: var(--smp-primary); }
    .graph-node.selected { border-color: var(--smp-primary); background: var(--smp-primary-soft); }
    .node-type-badge { width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center; font-size: .65rem; font-weight: 700; }
    .node-type-badge.intent { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .node-type-badge.movement { background: var(--smp-success-soft); color: var(--smp-success); }
    .node-info { display: grid; gap: 1px; }
    .node-info strong { font-size: .8rem; }
    .node-info code { font-size: .65rem; font-family: monospace; color: var(--smp-muted); }
    .edge-list { display: grid; gap: 4px; }
    .edge-row { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface-soft); font-size: .75rem; }
    .edge-row code { font-family: monospace; color: var(--smp-muted); }
    .arrow { color: var(--smp-muted); }
    .edge-badge { font-size: .6rem; font-weight: 700; padding: 2px 8px; border-radius: 99px; }
    .edge-badge.generated { background: #e0e7ff; color: #4338ca; }
    .edge-badge.precedes { background: #fef9c3; color: #ca8a04; }
    .edge-badge.compensates { background: #dcfce7; color: #16a34a; }
    .edge-badge.overrules { background: #fee2e2; color: #dc2626; }
  `],
})
export class CausalTracePage {
  readonly workspace = inject(CausalWorkspaceService);

  readonly trackById = (_: number, n: { id: string }) => n.id;
  readonly trackEdge = (_: number, e: { from: string; to: string; relation: string }) => e.from + e.to + e.relation;

  readonly graphView = computed(() => {
    const trace = this.workspace.traceResult();
    if (!trace) return null;
    return {
      rootIntentId: trace.rootId,
      depth: trace.graph.depth,
      nodes: trace.graph.nodes as CausalGraphView['nodes'],
      edges: trace.graph.edges as CausalGraphView['edges'],
    };
  });
}
