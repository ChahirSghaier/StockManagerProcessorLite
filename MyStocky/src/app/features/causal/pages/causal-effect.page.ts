import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CausalWorkspaceService } from '../shell/causal-workspace.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

/**
 * Effect Panel — Pure Projection of Workspace State
 *
 * ❌ NO HTTP
 * ❌ NO kernel services
 * ✅ ONLY reads workspace.effectResult
 */
@Component({
  selector: 'app-causal-effect-page',
  standalone: true,
  imports: [CommonModule, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="effect-panel">
      <h2 class="panel-title">Effect — State Snapshot</h2>
      <app-empty-state *ngIf="!workspace.effectResult(); else content" icon="EFF" title="No snapshot loaded. Use Diff to compare states." />
      <ng-template #content>
        <pre *ngIf="workspace.effectResult() as effect" class="effect-json">
          {{ effect | json }}
        </pre>
      </ng-template>
    </div>
  `,
  styles: [`
    .effect-panel { }
    .panel-title { font-size: 1rem; font-weight: 700; margin: 0 0 var(--smp-space-3); }
    .effect-json { font-size: .75rem; background: var(--smp-surface-soft); padding: var(--smp-space-3); border-radius: 8px; overflow: auto; max-height: 480px; }
  `],
})
export class CausalEffectPage {
  readonly workspace = inject(CausalWorkspaceService);
}
