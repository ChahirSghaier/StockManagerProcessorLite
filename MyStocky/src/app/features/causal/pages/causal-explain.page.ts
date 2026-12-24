import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CausalWorkspaceService } from '../shell/causal-workspace.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

/**
 * Explain Panel — Pure Projection of Workspace State
 *
 * ❌ NO HTTP
 * ❌ NO kernel services
 * ✅ ONLY reads workspace.explainResult
 */
@Component({
  selector: 'app-causal-explain-page',
  standalone: true,
  imports: [CommonModule, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="explain-panel">
      <h2 class="panel-title">Explain — Why Did This Happen?</h2>
      <app-empty-state *ngIf="!workspace.explainResult(); else content" icon="EXP" title="Select an intent or product to see its causal explanation." />
      <ng-template #content>
        <pre *ngIf="workspace.explainResult() as explain" class="explain-json">
          {{ explain | json }}
        </pre>
      </ng-template>
    </div>
  `,
  styles: [`
    .explain-panel { }
    .panel-title { font-size: 1rem; font-weight: 700; margin: 0 0 var(--smp-space-3); }
    .explain-json { font-size: .75rem; background: var(--smp-surface-soft); padding: var(--smp-space-3); border-radius: 8px; overflow: auto; max-height: 480px; }
  `],
})
export class CausalExplainPage {
  readonly workspace = inject(CausalWorkspaceService);
}
