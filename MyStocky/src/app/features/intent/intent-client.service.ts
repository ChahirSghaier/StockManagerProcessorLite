import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { IntentKernelService } from '../../core/kernel/intent-kernel.service';
import type { IntentCommand } from './intent.model';

@Injectable({ providedIn: 'root' })
export class IntentClientService {
  private readonly kernel = inject(IntentKernelService);

  emit(command: IntentCommand): Observable<unknown> {
    return this.kernel.emit(command as unknown as Record<string, unknown>);
  }
}
