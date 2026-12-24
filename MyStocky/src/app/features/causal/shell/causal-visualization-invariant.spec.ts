import { GraphRendererComponent } from '../components/graph-renderer.component';
import { CausalInspectorComponent } from './causal-inspector.component';
import { CausalReplayTimelineComponent } from './causal-replay-timeline.component';

function sourceTokens(s: string): string[] {
  return [s];
}

function hasHttpClient(source: string): boolean {
  return source.includes('HttpClient');
}

function hasKernelService(source: string): boolean {
  return source.includes('CausalKernelService') || source.includes('IntentKernelService');
}

function hasWorkspaceMutation(source: string): boolean {
  return source.includes('.setTraceResult') || source.includes('.setDiffResult') || source.includes('.setExplainResult')
    || source.includes('.setEffectResult') || source.includes('.setReplayEntries');
}

describe('Causal Visualization Invariants', () => {
  describe('GraphRendererComponent', () => {
    const src = GraphRendererComponent.toString();

    it('does NOT import HttpClient', () => {
      expect(hasHttpClient(src)).toBeFalse();
    });

    it('does NOT import kernel services', () => {
      expect(hasKernelService(src)).toBeFalse();
    });

    it('does NOT mutate workspace', () => {
      expect(hasWorkspaceMutation(src)).toBeFalse();
    });
  });

  describe('CausalInspectorComponent', () => {
    const src = CausalInspectorComponent.toString();

    it('does NOT import HttpClient', () => {
      expect(hasHttpClient(src)).toBeFalse();
    });

    it('does NOT import kernel services', () => {
      expect(hasKernelService(src)).toBeFalse();
    });

    it('does NOT import CausalWorkspaceService', () => {
      // Inspector receives model via @Input, never reads workspace directly
      expect(src.includes('CausalWorkspaceService')).toBeFalse();
    });
  });

  describe('CausalReplayTimelineComponent', () => {
    const src = CausalReplayTimelineComponent.toString();

    it('does NOT import HttpClient', () => {
      expect(hasHttpClient(src)).toBeFalse();
    });

    it('does NOT import kernel services', () => {
      expect(hasKernelService(src)).toBeFalse();
    });

    it('does not contain manual sort logic', () => {
      // No array.sort() or localeCompare in rendering components
      expect(src.includes('.sort(')).toBeFalse();
      expect(src.includes('.localeCompare')).toBeFalse();
    });
  });
});
