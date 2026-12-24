import { Injectable, signal, computed } from '@angular/core';
import type { CausalDiffResponse, EffectAtResponse, TracePathResponse, WhyResponse } from '../../../core/kernel/kernel.types';
import type { CausalPanelType } from './causal-panel.model';
import type { InspectorModel } from './causal-inspector.component';
import type { ReplayEntry, ReplayState } from './causal-replay-timeline.component';

export interface CausalExecutionLens {
  index: number;
  intentId: string | null;
  snapshot: EffectAtResponse | null;
  window: { fromIntentId: string; toIntentId: string } | null;
}

export interface CausalityStackEntry {
  intentId: string;
  type: 'ORIGIN' | 'COMPENSATES' | 'OVERRULES';
  depth: number;
  label: string;
}

export interface CausalWorkspaceState {
  readonly activePanel: CausalPanelType;
  readonly loading: boolean;
  readonly lastIntentId: string | null;
  readonly diffResult: CausalDiffResponse | null;
  readonly traceResult: TracePathResponse | null;
  readonly explainResult: WhyResponse | null;
  readonly effectResult: EffectAtResponse | null;
  readonly selectedNode: string | null;
  readonly inspectorContext: Record<string, unknown> | null;
  readonly replayEntries: ReplayEntry[];
  readonly replayIndex: number;
  readonly replaySnapshot: EffectAtResponse | null;
  readonly diffCompareLeft: CausalDiffResponse | null;
  readonly diffCompareRight: CausalDiffResponse | null;
  readonly overlayMode: 'WHY' | 'WHAT_CAUSED' | 'OVERRULE' | null;
}

const INITIAL_STATE: CausalWorkspaceState = {
  activePanel: 'timeline',
  loading: false,
  lastIntentId: null,
  diffResult: null,
  traceResult: null,
  explainResult: null,
  effectResult: null,
  selectedNode: null,
  inspectorContext: null,
  replayEntries: [],
  replayIndex: 0,
  replaySnapshot: null,
  diffCompareLeft: null,
  diffCompareRight: null,
  overlayMode: null,
};

@Injectable({ providedIn: 'root' })
export class CausalWorkspaceService {
  private readonly state = signal<CausalWorkspaceState>(INITIAL_STATE);

  readonly activePanel = computed(() => this.state().activePanel);
  readonly loading = computed(() => this.state().loading);
  readonly lastIntentId = computed(() => this.state().lastIntentId);
  readonly diffResult = computed(() => this.state().diffResult);
  readonly traceResult = computed(() => this.state().traceResult);
  readonly explainResult = computed(() => this.state().explainResult);
  readonly effectResult = computed(() => this.state().effectResult);
  readonly selectedNode = computed(() => this.state().selectedNode);
  readonly inspectorContext = computed(() => this.state().inspectorContext);
  readonly replayEntries = computed(() => this.state().replayEntries);
  readonly replayIndex = computed(() => this.state().replayIndex);
  readonly replaySnapshot = computed(() => this.state().replaySnapshot);
  readonly diffCompareLeft = computed(() => this.state().diffCompareLeft);
  readonly diffCompareRight = computed(() => this.state().diffCompareRight);
  readonly overlayMode = computed(() => this.state().overlayMode);

  readonly traceHighlights = computed(() => {
    const trace = this.state().traceResult;
    if (!trace) return null;
    const compensated: string[] = [];
    const overruled: string[] = [];
    for (const edge of trace.graph.edges) {
      if (edge.relation === 'COMPENSATES') compensated.push(edge.to);
      if (edge.relation === 'OVERRULES') overruled.push(edge.to);
    }
    return { compensatedNodeIds: compensated, overruledNodeIds: overruled, rootIntentId: trace.rootId };
  });

  readonly executionLens = computed<CausalExecutionLens>(() => {
    const entries = this.state().replayEntries;
    const idx = this.state().replayIndex;
    const active = entries[idx] ?? null;
    return {
      index: idx,
      intentId: active?.intentId ?? null,
      snapshot: this.state().replaySnapshot,
      window: active
        ? { fromIntentId: idx > 0 ? entries[idx - 1].intentId : active.intentId, toIntentId: active.intentId }
        : null,
    };
  });

  readonly replayState = computed<ReplayState>(() => {
    const entries = this.state().replayEntries;
    const idx = this.state().replayIndex;
    return {
      index: idx,
      total: entries.length,
      activeIntent: entries[idx] ?? null,
      hasPrevious: idx > 0,
      hasNext: idx < entries.length - 1,
    };
  });

  readonly causalityStack = computed<CausalityStackEntry[]>(() => {
    const trace = this.state().traceResult;
    const nodeId = this.state().selectedNode;
    if (!trace || !nodeId) return [];

    const stack: CausalityStackEntry[] = [];
    const visited = new Set<string>();
    let current = nodeId;

    for (let depth = 0; depth < 20; depth++) {
      if (visited.has(current)) break;
      visited.add(current);

      const node = trace.graph.nodes.find((n) => n.id === current);
      if (!node) break;

      const incoming = trace.graph.edges.filter((e) => e.to === current);
      const compensates = incoming.find((e) => e.relation === 'COMPENSATES');
      const overrules = incoming.find((e) => e.relation === 'OVERRULES');
      const generated = incoming.find((e) => e.relation === 'GENERATED' || e.relation === 'PRECEDES');

      let entryType: 'ORIGIN' | 'COMPENSATES' | 'OVERRULES' = 'ORIGIN';
      let next = generated?.from;

      if (depth === 0) {
        entryType = 'ORIGIN';
      } else if (compensates) {
        entryType = 'COMPENSATES';
        next = compensates.from;
      } else if (overrules) {
        entryType = 'OVERRULES';
        next = overrules.from;
      }

      stack.push({ intentId: current, type: entryType, depth, label: node.label });

      if (!next) break;
      current = next;
    }

    return stack;
  });

  readonly inspectorModel = computed<InspectorModel | null>(() => {
    const trace = this.state().traceResult;
    const nodeId = this.state().selectedNode;
    const ctx = this.state().inspectorContext;
    if (!trace) return null;
    const node = trace.graph.nodes.find((n) => n.id === nodeId) ?? null;
    if (!node) return null;

    const incomingEdges = trace.graph.edges.filter((e) => e.to === nodeId);
    const outgoingEdges = trace.graph.edges.filter((e) => e.from === nodeId);
    const compensatedBy = incomingEdges.filter((e) => e.relation === 'COMPENSATES').map((e) => e.from);
    const overruledByEdge = incomingEdges.find((e) => e.relation === 'OVERRULES');
    const overrules = outgoingEdges.filter((e) => e.relation === 'OVERRULES').map((e) => e.to);
    const causalParents = incomingEdges.filter((e) => e.relation === 'GENERATED' || e.relation === 'PRECEDES').map((e) => e.from);

    return {
      nodeId: node.id,
      label: node.label,
      type: node.type,
      priorityClass: (node.metadata['priorityClass'] as string) ?? null,
      status: (node.metadata['status'] as string) ?? null,
      compensatedBy,
      overruledBy: overruledByEdge?.from ?? null,
      overrules,
      causalParents,
      executionOutcome: (node.metadata['outcome'] as string) ?? (ctx?.['outcome'] as string) ?? null,
      metadata: node.metadata,
      causalityStack: this.causalityStack(),
    };
  });

  setActivePanel(panel: CausalPanelType): void { this.state.update((s) => ({ ...s, activePanel: panel })); }
  setLoading(v: boolean): void { this.state.update((s) => ({ ...s, loading: v })); }
  setLastIntentId(id: string | null): void { this.state.update((s) => ({ ...s, lastIntentId: id })); }
  setDiffResult(data: CausalDiffResponse | null): void { this.state.update((s) => ({ ...s, diffResult: data })); }
  setTraceResult(data: TracePathResponse | null): void { this.state.update((s) => ({ ...s, traceResult: data })); }
  setExplainResult(data: WhyResponse | null): void { this.state.update((s) => ({ ...s, explainResult: data })); }
  setEffectResult(data: EffectAtResponse | null): void { this.state.update((s) => ({ ...s, effectResult: data })); }
  selectNode(nodeId: string | null): void { this.state.update((s) => ({ ...s, selectedNode: nodeId })); }
  setInspectorContext(ctx: Record<string, unknown> | null): void { this.state.update((s) => ({ ...s, inspectorContext: ctx })); }
  setReplayEntries(entries: ReplayEntry[]): void { this.state.update((s) => ({ ...s, replayEntries: entries, replayIndex: 0 })); }
  setReplayIndex(index: number): void { this.state.update((s) => ({ ...s, replayIndex: index })); }
  setReplaySnapshot(snapshot: EffectAtResponse | null): void { this.state.update((s) => ({ ...s, replaySnapshot: snapshot })); }
  setDiffCompareLeft(data: CausalDiffResponse | null): void { this.state.update((s) => ({ ...s, diffCompareLeft: data })); }
  setDiffCompareRight(data: CausalDiffResponse | null): void { this.state.update((s) => ({ ...s, diffCompareRight: data })); }
  setOverlayMode(mode: 'WHY' | 'WHAT_CAUSED' | 'OVERRULE' | null): void { this.state.update((s) => ({ ...s, overlayMode: mode })); }

  replayStepForward(): void {
    const s = this.state();
    if (s.replayIndex < s.replayEntries.length - 1) {
      this.state.update((st) => ({ ...st, replayIndex: st.replayIndex + 1 }));
    }
  }
  replayStepBackward(): void {
    const s = this.state();
    if (s.replayIndex > 0) {
      this.state.update((st) => ({ ...st, replayIndex: st.replayIndex - 1 }));
    }
  }

  clearWorkspace(): void { this.state.set(INITIAL_STATE); }
}
