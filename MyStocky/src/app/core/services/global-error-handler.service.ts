import { ErrorHandler, Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class GlobalErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
      console.error('[AppError]', error instanceof Error ? error.message : error);
    }
  }
}
