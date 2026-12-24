import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterOutlet } from '@angular/router';
import { EMPTY, catchError, finalize, map, switchMap } from 'rxjs';
import { CausalKernelService } from '../../../core/kernel/causal-kernel.service';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import type { IntentLogEntry } from '../../../core/kernel/kernel.types';
import { CausalWorkspaceService } from './causal-workspace.service';
import { CausalInspectorComponent } from './causal-inspector.component';
import type { CausalPanelType } from './causal-panel.model';

const WHY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

interface WhyQuery {
  readonly productId: string | null;
  readonly from: string;
  readonly to: string;
}

function extractProductId(payload?: string | null): string | null {
  if (!payload) return null;
  try {
    const parsed = JSON.parse(payload) as Record<string, unknown>;
    const raw = parsed['productId'] ?? parsed['product_id'];
    return typeof raw === 'string' && raw.trim().length > 0 ? raw : null;
  } catch {
    return null;
  }
}

function localIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/**
 * Causal Shell — Execution Router + ReplayController
 *
 * Three responsibilities:
 *   1. Kernel orchestration — call kernel services
 *   2. Workspace mutation — write results into workspace
 *   3. Navigation state — route activePanel
 *
 * ReplayController (new role):
 *   stepForward / stepBackward / jumpTo / syncLensState
 *
 * Replay = EFFECT_AT(intentIndex) — deterministic, no accumulation
 *
 * ❌ Panels cannot call kernel services
 * ❌ Panels cannot call HTTP
 * ✅ ONLY shell orchestrates kernel calls → writes into workspace → panels react
 * ✅ A causal query is never fired with empty/invalid parameters — context is
 *    resolved first (intent payload → productId + emittedAt window); when no
 *    context can be resolved the query is skipped instead of guessed.
 */
@Component({
  selector: 'app-causal-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, CausalInspectorComponent],
  templateUrl: './causal-shell.layout.html',
  styleUrls: ['./causal-shell.layout.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CausalShellPage {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly kernel = inject(CausalKernelService);
  private readonly intents = inject(IntentKernelService);
  readonly workspace = inject(CausalWorkspaceService);

  navigateTo(panel: CausalPanelType): void {
    this.workspace.setActivePanel(panel);
    this.router.navigate(['/app/causal', panel]);
  }

  onNodeClick(nodeId: string): void {
    this.workspace.selectNode(nodeId);
  }

  onInspectorClose(): void {
    this.workspace.selectNode(null);
  }

  openExplain(intentId: string): void {
    if (!intentId) return;
    this.workspace.setLoading(true);
    this.workspace.setLastIntentId(intentId);
    this.intents.intentById(intentId).pipe(
      map((entry) => this.buildWhyQuery(entry)),
      switchMap((query) => this.kernel.why(query.productId, query.from, query.to)),
      catchError(() => {
        this.workspace.setExplainResult(null);
        return EMPTY;
      }),
      finalize(() => this.workspace.setLoading(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((result) => {
      this.workspace.setExplainResult(result);
      this.navigateTo('explain');
    });
  }

  openTrace(intentId: string): void {
    if (!intentId) return;
    this.workspace.setLoading(true);
    this.workspace.setLastIntentId(intentId);
    this.kernel.tracePath(intentId, 'INTENT').pipe(
      catchError(() => {
        this.workspace.setTraceResult(null);
        return EMPTY;
      }),
      finalize(() => this.workspace.setLoading(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((r) => {
      this.workspace.setTraceResult(r);
      this.navigateTo('trace');
    });
  }

  // ── ReplayController ────────────────────────────────────────
  onReplayStepBack(): void {
    const newIdx = this.workspace.replayIndex() - 1;
    if (newIdx < 0) return;
    this.workspace.replayStepBackward();
    this.syncLensState();
  }

  onReplayStepForward(): void {
    const newIdx = this.workspace.replayIndex() + 1;
    if (newIdx >= this.workspace.replayEntries().length) return;
    this.workspace.replayStepForward();
    this.syncLensState();
  }

  onReplayJump(intentId: string): void {
    const idx = this.workspace.replayEntries().findIndex((e) => e.intentId === intentId);
    if (idx < 0) return;
    this.workspace.setReplayIndex(idx);
    this.syncLensState();
  }

  /** Replay is EFFECT_AT(intentIndex) — deterministic, no accumulation.
   *  The effect-at query requires a productId; when none can be resolved from
   *  the active intent, the snapshot is reset instead of firing a blind call. */
  private syncLensState(): void {
    const lens = this.workspace.executionLens();
    if (!lens.intentId) return;
    const entry = this.workspace.replayEntries()[lens.index] ?? null;
    const anchor = entry?.emittedAt ? new Date(entry.emittedAt) : new Date();
    this.intents.intentById(lens.intentId).pipe(
      map((resolved) => extractProductId(resolved?.payload)),
      switchMap((productId) => (productId ? this.kernel.effectAt(productId, localIso(anchor)) : EMPTY)),
      catchError(() => {
        this.workspace.setReplaySnapshot(null);
        return EMPTY;
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((snapshot) => this.workspace.setReplaySnapshot(snapshot));
  }

  private buildWhyQuery(entry: IntentLogEntry | null): WhyQuery {
    const parsedAnchor = entry?.emittedAt ? new Date(entry.emittedAt) : new Date();
    const anchor = isNaN(parsedAnchor.getTime()) ? new Date() : parsedAnchor;
    return {
      productId: extractProductId(entry?.payload),
      from: localIso(new Date(anchor.getTime() - WHY_WINDOW_MS)),
      to: localIso(anchor),
    };
  }
}
