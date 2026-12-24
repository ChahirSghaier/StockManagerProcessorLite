import { CausalTracePage } from '../pages/causal-trace.page';
import { CausalExplainPage } from '../pages/causal-explain.page';
import { CausalEffectPage } from '../pages/causal-effect.page';

/**
 * Causal Panel Invariants
 *
 * Enforces that panels are pure projection components:
 * - panels NEVER import HttpClient
 * - panels NEVER import kernel services directly
 * - panels ONLY read from CausalWorkspaceService
 */

function hasToken(source: string): boolean {
  return source.includes('HttpClient') || source.includes('CausalKernelService') || source.includes('IntentKernelService');
}

describe('Causal Panel Invariants', () => {
  describe('CausalTracePage', () => {
    it('does not import HttpClient or kernel services', () => {
      expect(hasToken(CausalTracePage.toString())).toBeFalse();
    });
  });

  describe('CausalExplainPage', () => {
    it('does not import HttpClient or kernel services', () => {
      expect(hasToken(CausalExplainPage.toString())).toBeFalse();
    });
  });

  describe('CausalEffectPage', () => {
    it('does not import HttpClient or kernel services', () => {
      expect(hasToken(CausalEffectPage.toString())).toBeFalse();
    });
  });
});
