import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface TimelineStep {
  number: string;
  title: string;
  description: string;
  completed: boolean;
  current: boolean;
}

export type TimelineAccent = 'primary' | 'warning' | 'success' | 'danger';

@Component({
  selector: 'app-timeline-stepper',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="smp-timeline" [class]="'accent-' + accent">
      <ng-container *ngFor="let step of steps; let i = index; let last = last; trackBy: trackByIndex">
        <div class="smp-timeline-step" [class.completed]="step.completed" [class.current]="step.current">
          <span class="smp-timeline-marker">{{ step.number }}</span>
          <div class="smp-timeline-content">
            <strong>{{ step.title }}</strong>
            <small>{{ step.description }}</small>
          </div>
        </div>
        <div class="smp-timeline-connector" *ngIf="!last" [class.active]="step.completed"></div>
      </ng-container>
    </div>
  `,
  styles: [`
    .smp-timeline {
      display: grid;
      grid-template-columns: auto 1px auto 1px auto;
      gap: var(--smp-space-3);
      align-items: center;
      padding: var(--smp-space-4);
      background: var(--smp-surface-soft);
      border-radius: 14px;
    }

    .smp-timeline-step {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 10px;
      align-items: center;
      padding: 10px;
      border-radius: 12px;
      background: var(--smp-surface-raised);
      border: 1px solid var(--smp-border);
      transition: all 0.25s ease;
    }

    .smp-timeline-step.completed {
      border-color: var(--smp-success);
      background: var(--smp-success-soft);
    }

    .smp-timeline.accent-primary .smp-timeline-step.current {
      border-color: var(--smp-primary);
      background: var(--smp-primary-soft);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--smp-primary), transparent 90%);
    }

    .smp-timeline.accent-warning .smp-timeline-step.current {
      border-color: var(--smp-warning);
      background: var(--smp-warning-soft);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--smp-warning), transparent 90%);
    }

    .smp-timeline-marker {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--smp-surface);
      border: 2px solid var(--smp-border);
      font-size: 0.7rem;
      font-weight: 700;
      color: var(--smp-muted);
      flex-shrink: 0;
      transition: all 0.25s ease;
    }

    .smp-timeline-step.completed .smp-timeline-marker {
      background: var(--smp-success);
      border-color: var(--smp-success);
      color: white;
    }

    .smp-timeline.accent-primary .smp-timeline-step.current .smp-timeline-marker {
      background: var(--smp-primary);
      border-color: var(--smp-primary);
      color: white;
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--smp-primary), transparent 80%);
    }

    .smp-timeline.accent-warning .smp-timeline-step.current .smp-timeline-marker {
      background: var(--smp-warning);
      border-color: var(--smp-warning);
      color: white;
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--smp-warning), transparent 80%);
    }

    .smp-timeline-content {
      display: grid;
      gap: 2px;
      min-width: 0;
    }

    .smp-timeline-content strong {
      font-size: 0.85rem;
      letter-spacing: -0.02em;
    }

    .smp-timeline-content small {
      font-size: 0.75rem;
      color: var(--smp-muted);
      font-weight: 800;
    }

    .smp-timeline-connector {
      width: 100%;
      height: 2px;
      background: var(--smp-border);
      transition: background 0.25s ease;
    }

    .smp-timeline-connector.active {
      background: var(--smp-success);
    }

    @media (max-width: 900px) {
      .smp-timeline {
        padding: var(--smp-space-3);
      }
      .smp-timeline-marker {
        width: 28px;
        height: 28px;
        font-size: 0.65rem;
      }
      .smp-timeline-content strong { font-size: 0.82rem; }
      .smp-timeline-content small { font-size: 0.73rem; }
    }

    @media (max-width: 640px) {
      .smp-timeline {
        grid-template-columns: 1fr;
        gap: var(--smp-space-2);
      }
      .smp-timeline-connector {
        width: 2px;
        height: 16px;
        margin-inline-start: var(--smp-space-4);
      }
    }
  `]
})
export class TimelineStepperComponent {
  readonly trackByIndex = (i: number) => i;
  @Input({ required: true }) steps: TimelineStep[] = [];
  @Input() accent: TimelineAccent = 'primary';
}
