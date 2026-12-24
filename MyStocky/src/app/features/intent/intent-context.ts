export interface IntentContext {
  readonly source: 'UI' | 'ELECTRON' | 'API';
  readonly correlationId: string;
  readonly userId?: string;
  readonly warehouseScope?: string;
  readonly emittedAt: string;
}

let counter = 0;

export function createIntentContext(overrides?: Partial<IntentContext>): IntentContext {
  return {
    source: 'UI',
    correlationId: `int-${Date.now()}-${++counter}`,
    emittedAt: new Date().toISOString(),
    ...overrides,
  };
}
