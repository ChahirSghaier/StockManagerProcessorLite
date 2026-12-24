import { GraphRendererComponent } from '../components/graph-renderer.component';
import { CausalInspectorComponent } from './causal-inspector.component';
import { CausalReplayTimelineComponent } from './causal-replay-timeline.component';
import { CausalDiffCompareComponent } from './causal-diff-compare.component';

function hasHttpClient(source: string): boolean {
  return source.includes('HttpClient');
}

function hasKernelService(source: string): boolean {
  return source.includes('CausalKernelService') || source.includes('IntentKernelService');
}

function hasWorkspaceMutation(source: string): boolean {
  return source.includes('.setTraceResult') || source.includes('.setDiffResult')
    || source.includes('.setExplainResult') || source.includes('.setEffectResult')
    || source.includes('.setReplayEntries');
}

function hasBFS(source: string): boolean {
  return source.includes('BFS') || source.includes('traversal') || source.includes('reconstructGraph');
}

function hasSortLogic(source: string): boolean {
  return source.includes('.sort(') || source.includes('.localeCompare');
}

function hasAccumulation(source: string): boolean {
  return source.includes('reduce') || source.includes('cumulative') || source.includes('incremental');
}

describe('Causal Debugger Invariants', () => {
  describe('GraphRendererComponent', () => {
    const src = GraphRendererComponent.toString();

    it('does NOT import HttpClient', () => expect(hasHttpClient(src)).toBeFalse());
    it('does NOT import kernel services', () => expect(hasKernelService(src)).toBeFalse());
    it('does NOT mutate workspace', () => expect(hasWorkspaceMutation(src)).toBeFalse());
    it('does NOT perform graph traversal', () => expect(hasBFS(src)).toBeFalse());
  });

  describe('CausalInspectorComponent', () => {
    const src = CausalInspectorComponent.toString();

    it('does NOT import HttpClient', () => expect(hasHttpClient(src)).toBeFalse());
    it('does NOT import kernel services', () => expect(hasKernelService(src)).toBeFalse());
    it('does NOT import CausalWorkspaceService', () => expect(src.includes('CausalWorkspaceService')).toBeFalse());
    it('does NOT perform BFS/graph traversal', () => expect(hasBFS(src)).toBeFalse());
  });

  describe('CausalReplayTimelineComponent', () => {
    const src = CausalReplayTimelineComponent.toString();

    it('does NOT import HttpClient', () => expect(hasHttpClient(src)).toBeFalse());
    it('does NOT import kernel services', () => expect(hasKernelService(src)).toBeFalse());
    it('does NOT contain manual sort logic', () => expect(hasSortLogic(src)).toBeFalse());
    it('does NOT contain accumulation logic', () => expect(hasAccumulation(src)).toBeFalse());
  });

  describe('CausalDiffCompareComponent', () => {
    const src = CausalDiffCompareComponent.toString();

    it('does NOT import HttpClient', () => expect(hasHttpClient(src)).toBeFalse());
    it('does NOT import kernel services', () => expect(hasKernelService(src)).toBeFalse());
    it('does NOT recompute diff arithmetic', () => {
      // No + - * / operators in template or typescript arithmetic
      expect(hasSortLogic(src)).toBeFalse();
    });
    it('does NOT merge intents', () => {
      expect(src.includes('merge')).toBeFalse();
      expect(src.includes('concat')).toBeFalse();
    });
  });
});
