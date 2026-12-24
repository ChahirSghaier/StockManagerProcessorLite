import { Injectable, signal } from '@angular/core';

export type DiagnosticState = 'WAITING' | 'CHECKING' | 'OK' | 'FAILED';

export interface DiagnosticStep {
  key: string;
  label: string;
  state: DiagnosticState;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class StartupDiagnosticService {
  private readonly stepsSignal = signal<DiagnosticStep[]>([]);
  private readonly completedSignal = signal(false);

  readonly steps = this.stepsSignal.asReadonly();
  readonly completed = this.completedSignal.asReadonly();

  define(steps: DiagnosticStep[]): void {
    this.stepsSignal.set(steps);
  }

  update(key: string, state: DiagnosticState, message?: string): void {
    this.stepsSignal.update(list =>
      list.map(s => s.key === key ? { ...s, state, message } : s)
    );
    if (state === 'FAILED') {
      this.completedSignal.set(true);
    }
    const allDone = this.stepsSignal().every(s => s.state === 'OK' || s.state === 'FAILED');
    if (allDone) {
      this.completedSignal.set(true);
    }
  }

  complete(): void {
    this.completedSignal.set(true);
  }

  reset(): void {
    this.stepsSignal.set([]);
    this.completedSignal.set(false);
  }
}
