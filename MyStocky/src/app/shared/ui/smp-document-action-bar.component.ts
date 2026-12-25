import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { StatusBadgeComponent, StatusTone } from './status-badge.component';

@Component({
  selector: 'app-smp-document-action-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, StatusBadgeComponent],
  template: `
    <div class="doc-action-bar" role="region" [attr.aria-label]="ariaLabel || reference || title">
      <div class="doc-bar-meta">
        <div class="doc-bar-title-row">
          <span class="doc-bar-label" *ngIf="label">{{ label }}</span>
          <strong class="doc-bar-ref" *ngIf="reference">{{ reference }}</strong>
          <app-status-badge *ngIf="statusLabel" [label]="statusLabel" [tone]="statusTone" />
        </div>
        <small class="doc-bar-hint" *ngIf="hint">{{ hint }}</small>
      </div>
      <div class="doc-bar-actions">
        <ng-content />
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; min-width: 0; }
    .doc-action-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px 16px;
      padding: 12px 14px;
      border: 1px solid var(--smp-border);
      border-radius: var(--smp-radius-md, 10px);
      background: var(--smp-surface-soft);
    }
    .doc-bar-meta {
      display: grid;
      gap: 4px;
      min-width: 0;
    }
    .doc-bar-title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      min-width: 0;
    }
    .doc-bar-label {
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--smp-muted);
    }
    .doc-bar-ref {
      font-size: 0.96rem;
      font-weight: 800;
      color: var(--smp-text);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .doc-bar-hint {
      font-size: 0.78rem;
      color: var(--smp-muted);
      line-height: 1.35;
    }
    .doc-bar-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 8px;
      margin-inline-start: auto;
    }
    @media (max-width: 900px) {
      .doc-action-bar {
        flex-direction: column;
        align-items: stretch;
      }
      .doc-bar-actions {
        justify-content: flex-start;
        margin-inline-start: 0;
      }
    }
  `],
})
export class SmpDocumentActionBarComponent {
  @Input() label = '';
  @Input() reference = '';
  @Input() title = '';
  @Input() hint = '';
  @Input() statusLabel = '';
  @Input() statusTone: StatusTone = 'secondary';
  @Input() ariaLabel = '';
}
