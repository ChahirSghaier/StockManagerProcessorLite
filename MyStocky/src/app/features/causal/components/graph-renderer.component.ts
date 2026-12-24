import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import type { CausalGraphEdge, CausalGraphNode, CausalGraphView } from '../causal.model';

@Component({
  selector: 'app-graph-renderer',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="graph-root" *ngIf="graph as g">
      <div class="graph-intents">
        <div class="intent-node" *ngFor="let node of g.nodes; trackBy: trackById">
          <div class="intent-kind">{{ node.label }}</div>
          <div class="intent-meta">
            <code>{{ node.id | slice:0:8 }}…</code>
            <span class="intent-source">{{ node.metadata['source'] }}</span>
          </div>
        </div>
      </div>

      <div class="generated-bridge" *ngIf="hasGeneratedEdges()">
        <div class="bridge-label">GENERATED</div>
      </div>

      <div class="movement-lanes">
        <div class="lane lane-pre">
          <div class="lane-head">{{ 'causal.movement.graph_pre' | translate }}</div>
          <div class="movement-card" *ngFor="let node of preNodes(); trackBy: trackById"
               [routerLink]="['/app/causal/movements', node.id]">
            <div class="mv-type" [class]="'tone-' + typeClass(node)">{{ typeLabel(node) }}</div>
            <div class="mv-qty">{{ node.metadata['quantity'] }} {{ node.metadata['unit'] || '' }}</div>
            <div class="mv-date">{{ ts(node) | date:'dd/MM' }}</div>
          </div>
        </div>

        <div class="lane-center">
          <div class="lane-head">{{ 'causal.movement.graph_current' | translate }}</div>
          <div class="movement-card is-current">
            <div class="mv-type" [class]="'tone-' + typeClass(currentNode())">{{ typeLabel(currentNode()) }}</div>
            <div class="mv-qty">{{ currentNode().metadata['quantity'] }} {{ currentNode().metadata['unit'] || '' }}</div>
            <div class="mv-product">Produit #{{ currentNode().metadata['productId'] }}</div>
            <div class="mv-source">{{ currentNode().metadata['source'] }} → {{ currentNode().metadata['destination'] }}</div>
          </div>
        </div>

        <div class="lane lane-post">
          <div class="lane-head">{{ 'causal.movement.graph_post' | translate }}</div>
          <div class="movement-card" *ngFor="let node of postNodes(); trackBy: trackById"
               [routerLink]="['/app/causal/movements', node.id]">
            <div class="mv-type" [class]="'tone-' + typeClass(node)">{{ typeLabel(node) }}</div>
            <div class="mv-qty">{{ node.metadata['quantity'] }} {{ node.metadata['unit'] || '' }}</div>
            <div class="mv-date">{{ ts(node) | date:'dd/MM' }}</div>
          </div>
        </div>
      </div>

      <div class="graph-empty" *ngIf="!hasGeneratedEdges() && g.nodes.length === 0">
        <div class="empty-icon">chain</div>
        <div class="empty-label">No causal graph data</div>
      </div>
    </div>
  `,
  styles: [`
    .graph-root { padding: var(--smp-space-2); }
    .graph-intents { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
    .intent-node { background: var(--smp-primary-soft, #eef2ff); border: 1px solid var(--smp-primary, #4f46e5); border-radius: 12px; padding: 10px 16px; min-width: 160px; }
    .intent-kind { font-weight: 700; font-size: .85rem; color: var(--smp-primary, #4f46e5); }
    .intent-meta { display: flex; align-items: center; gap: 8px; margin-top: 4px; font-size: .7rem; }
    .intent-meta code { font-family: 'SF Mono', 'Cascadia Code', monospace; background: var(--smp-surface-soft); padding: 1px 6px; border-radius: 4px; }
    .intent-source { color: var(--smp-muted); }
    .generated-bridge { display: flex; justify-content: center; padding: 6px 0; }
    .bridge-label { font-size: .65rem; color: var(--smp-muted); background: var(--smp-surface-soft); padding: 2px 12px; border-radius: 99px; border: 1px dashed var(--smp-border); }
    .movement-lanes { display: grid; grid-template-columns: 1fr 1.4fr 1fr; gap: var(--smp-space-3); margin-top: 4px; }
    .lane { display: flex; flex-direction: column; gap: 6px; min-height: 80px; }
    .lane-head { font-size: .7rem; font-weight: 600; color: var(--smp-muted); text-transform: uppercase; letter-spacing: .05em; padding: 4px 8px; text-align: center; }
    .movement-card { padding: 10px 14px; border: 1px solid var(--smp-border); border-radius: 12px; background: var(--smp-surface-soft); cursor: pointer; transition: box-shadow .15s; }
    .movement-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,.08); }
    .movement-card.is-current { border-color: var(--smp-primary, #4f46e5); border-width: 2px; background: var(--smp-surface); }
    .mv-type { font-size: .75rem; font-weight: 600; display: inline-block; padding: 1px 8px; border-radius: 99px; margin-bottom: 4px; }
    .mv-qty { font-size: 1rem; font-weight: 700; }
    .mv-product { font-size: .75rem; color: var(--smp-muted); }
    .mv-source { font-size: .7rem; color: var(--smp-muted); }
    .mv-date { font-size: .7rem; color: var(--smp-muted); margin-top: 2px; }
    .graph-empty { text-align: center; padding: 24px; color: var(--smp-muted); }
    .empty-icon { font-size: 1.5rem; }
    .empty-label { font-size: .85rem; margin-top: 4px; }
    .tone-in { color: var(--smp-success); background: var(--smp-success-soft); }
    .tone-out { color: var(--smp-danger); background: var(--smp-danger-soft); }
    .tone-transfer { color: var(--smp-warning); background: var(--smp-warning-soft); }
    .tone-default { color: var(--smp-muted); background: var(--smp-surface); }
  `],
})
export class GraphRendererComponent {
  readonly trackById = (_: number, node: CausalGraphNode) => node.id;

  @Input() graph: CausalGraphView | null = null;
  @Input() movementId = '';

  private readonly movementNodes = computed(() =>
    (this.graph?.nodes ?? []).filter((n) => n.type === 'STOCK_MOVEMENT'),
  );

  readonly currentNode = computed(() =>
    this.movementNodes().find((n) => n.id === this.movementId) ?? this.movementNodes()[0],
  );

  readonly preNodes = computed(() =>
    this.movementNodes().filter((n) => {
      if (n.id === this.movementId) return false;
      if (!this.graph) return false;
      return this.graph.edges.some((e) => e.relation === 'PRECEDES' && e.to === this.movementId && e.from === n.id);
    }),
  );

  readonly postNodes = computed(() =>
    this.movementNodes().filter((n) => {
      if (n.id === this.movementId) return false;
      if (!this.graph) return false;
      return this.graph.edges.some((e) => e.relation === 'PRECEDES' && e.from === this.movementId && e.to === n.id);
    }),
  );

  readonly hasGeneratedEdges = computed(() =>
    (this.graph?.edges ?? []).some((e) => e.relation === 'GENERATED'),
  );

  typeClass(node: CausalGraphNode): string {
    const t = ((node.metadata['type'] as string) ?? '').toUpperCase();
    if (t === 'IN' || t === 'ENTREE') return 'in';
    if (t === 'OUT' || t === 'SORTIE') return 'out';
    if (t === 'TRANSFER' || t === 'TRANSFERT') return 'transfer';
    return 'default';
  }

  ts(node: CausalGraphNode): string | number | Date {
    return node.metadata['timestamp'] as string | number | Date;
  }

  typeLabel(node: CausalGraphNode): string {
    const t = ((node.metadata['type'] as string) ?? '').toUpperCase();
    if (t === 'IN' || t === 'ENTREE') return 'IN';
    if (t === 'OUT' || t === 'SORTIE') return 'OUT';
    return 'TRF';
  }
}
