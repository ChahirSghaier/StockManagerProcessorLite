import { Injectable, signal } from '@angular/core';
import { CausalKernelService } from '../../../core/kernel/causal-kernel.service';
import type { TracePathResponse } from './causal-api';

export interface ViewState {
  readonly loading: boolean;
  readonly trace: TracePathResponse | null;
}

@Injectable({ providedIn: 'root' })
export class CausalViewService {
  readonly state = signal<ViewState>({ loading: false, trace: null });

  constructor(private readonly kernel: CausalKernelService) {}

  loadTrace(id: string, type: string, maxDepth = 5): void {
    this.state.set({ loading: true, trace: null });
    this.kernel.tracePath(id, type, maxDepth).subscribe((r) => {
      this.state.set({ loading: false, trace: r });
    });
  }
}
