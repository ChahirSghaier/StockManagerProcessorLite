import type { Signal } from '@angular/core';
import type { CausalWorkspaceState } from './causal-workspace.service';

/**
 * Every panel is a pure computed projection of workspace state.
 *
 * - panels NEVER call kernel services
 * - panels NEVER call HTTP
 * - panels ONLY derive view state from workspace signals
 *
 * Source: workspace state (single source of truth)
 * View: derived projection (pure computation, no side effects)
 */
export interface CausalPanelProjection<T> {
  readonly source: Signal<CausalWorkspaceState>;
  readonly view: Signal<T>;
}
