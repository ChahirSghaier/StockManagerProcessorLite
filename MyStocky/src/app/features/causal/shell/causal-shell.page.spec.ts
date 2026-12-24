import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CausalShellPage } from './causal-shell.page';
import { CausalKernelService } from '../../../core/kernel/causal-kernel.service';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalWorkspaceService } from './causal-workspace.service';

describe('CausalShellPage (E1 — no blind causal queries)', () => {
  let shell: CausalShellPage;
  let workspace: CausalWorkspaceService;
  let intentsSpy: { intentById: jasmine.Spy };
  let kernelSpy: { why: jasmine.Spy; tracePath: jasmine.Spy; effectAt: jasmine.Spy };

  const ENTRY = {
    id: 'i-1',
    kind: 'STOCK_DELTA',
    correlationId: 'c-1',
    source: 'TEST',
    userId: 'u',
    success: true,
    emittedAt: '2026-08-20T10:00:00',
    completedAt: '2026-08-20T10:00:01',
    payload: JSON.stringify({ productId: 'P-1', quantity: 5 }),
    result: '',
    durationMs: 12,
  };

  beforeEach(async () => {
    intentsSpy = { intentById: jasmine.createSpy('intentById') };
    kernelSpy = {
      why: jasmine.createSpy('why'),
      tracePath: jasmine.createSpy('tracePath'),
      effectAt: jasmine.createSpy('effectAt'),
    };

    await TestBed.configureTestingModule({
      imports: [CausalShellPage],
      providers: [
        provideRouter([{ path: '**', redirectTo: '' }]),
        { provide: IntentKernelService, useValue: intentsSpy },
        { provide: CausalKernelService, useValue: kernelSpy },
      ],
    }).compileComponents();
  });

  function create(): void {
    shell = TestBed.createComponent(CausalShellPage).componentInstance;
    workspace = TestBed.inject(CausalWorkspaceService);
  }

  it('does not call any causal query when openExplain receives an empty id', () => {
    create();
    shell.openExplain('');
    expect(intentsSpy.intentById).not.toHaveBeenCalled();
    expect(kernelSpy.why).not.toHaveBeenCalled();
  });

  it('resolves the intent context first, then queries why with productId and an ISO-local window around emittedAt', () => {
    create();
    const whyResponse = { summary: 'why' } as never;
    intentsSpy.intentById.and.returnValue(of(ENTRY));
    kernelSpy.why.and.returnValue(of(whyResponse));
    shell.openExplain('i-1');
    expect(intentsSpy.intentById).toHaveBeenCalledWith('i-1');
    const [productId, from, to] = kernelSpy.why.calls.mostRecent().args;
    expect(productId).toBe('P-1');
    expect(from).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
    expect(to).toBe('2026-08-20T10:00:00');
    expect(Date.parse(from.replace('T', ' ') + 'Z')).toBeLessThan(Date.parse(to.replace('T', ' ') + 'Z'));
    expect(workspace.explainResult()).toBe(whyResponse);
    expect(workspace.loading()).toBeFalse();
  });

  it('still issues a valid windowed query (null product) when the payload carries no productId', () => {
    create();
    intentsSpy.intentById.and.returnValue(of({ ...ENTRY, payload: '{"quantity":3}' }));
    kernelSpy.why.and.returnValue(of({ explanations: [] } as never));
    shell.openExplain('i-1');
    const [productId, from, to] = kernelSpy.why.calls.mostRecent().args;
    expect(productId).toBeNull();
    expect(from).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
    expect(to).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  });

  it('clears the explain result instead of navigating when resolution or query fails', () => {
    create();
    intentsSpy.intentById.and.returnValue(throwError(() => new Error('404')));
    shell.openExplain('i-1');
    expect(kernelSpy.why).not.toHaveBeenCalled();
    expect(workspace.explainResult()).toBeNull();
    expect(workspace.loading()).toBeFalse();
  });

  it('never fires effect-at when the replay lens cannot resolve a productId', () => {
    create();
    intentsSpy.intentById.and.returnValue(of({ ...ENTRY, payload: '{"quantity":3}' }));
    workspace.setReplayEntries([
      { index: 0, intentId: 'i-1', kind: 'STOCK_DELTA', status: 'OK', emittedAt: '2026-08-20T10:00:00', source: 'TEST' },
    ]);
    shell.onReplayJump('i-1');
    expect(kernelSpy.effectAt).not.toHaveBeenCalled();
  });

  it('fires effect-at with the resolved productId when replay context allows it', () => {
    create();
    intentsSpy.intentById.and.returnValue(of(ENTRY));
    kernelSpy.effectAt.and.returnValue(of({ appliedIntents: [] } as never));
    workspace.setReplayEntries([
      { index: 0, intentId: 'i-1', kind: 'STOCK_DELTA', status: 'OK', emittedAt: '2026-08-20T10:00:00', source: 'TEST' },
    ]);
    shell.onReplayJump('i-1');
    expect(kernelSpy.effectAt).toHaveBeenCalledWith('P-1', '2026-08-20T10:00:00');
  });

  it('does not call trace-path for an empty id', () => {
    create();
    shell.openTrace('');
    expect(kernelSpy.tracePath).not.toHaveBeenCalled();
  });
});
