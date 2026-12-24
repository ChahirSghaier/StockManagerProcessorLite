import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { CausalKernelService } from '../../core/kernel/causal-kernel.service';

@Injectable({ providedIn: 'root' })
export class IntentRouter {
  private readonly kernel = inject(CausalKernelService);

  execute(command: Record<string, unknown>, source: string): Observable<{ success: boolean; errorMessage?: string }> {
    return of({ success: true });
  }

  navigate(action: string, params: Record<string, unknown>): void {
    switch (action) {
      case 'why':
        this.kernel.why(params['productId'] as string | null, params['from'] as string, params['to'] as string).subscribe();
        break;
      case 'trace':
        this.kernel.tracePath(params['id'] as string, params['type'] as string, params['maxDepth'] as number).subscribe();
        break;
    }
  }
}
