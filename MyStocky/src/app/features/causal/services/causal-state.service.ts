import { Injectable, signal } from '@angular/core';
import { CausalKernelService } from '../../../core/kernel/causal-kernel.service';
import type { CausalDiffResponse, EffectAtResponse, WhyResponse } from './causal-api';

@Injectable({ providedIn: 'root' })
export class CausalStateService {
  readonly snapshot = signal<EffectAtResponse | null>(null);
  readonly diffResult = signal<CausalDiffResponse | null>(null);
  readonly whyResult = signal<WhyResponse | null>(null);

  constructor(private readonly kernel: CausalKernelService) {}

  loadSnapshot(productId: string, at: string): void {
    this.kernel.effectAt(productId, at).subscribe((r) => this.snapshot.set(r));
  }

  loadDiff(from: string, to: string): void {
    this.kernel.diff(from, to).subscribe((r) => this.diffResult.set(r));
  }

  loadWhy(productId: string | null, from: string, to: string): void {
    this.kernel.why(productId, from, to).subscribe((r) => this.whyResult.set(r));
  }
}
