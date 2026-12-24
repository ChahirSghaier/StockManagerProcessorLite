import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { SafeResourceUrl } from '@angular/platform-browser';

@Component({
  selector: 'app-invoice-pdf-preview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <iframe
      *ngIf="resourceUrl"
      class="invoice-pdf-frame"
      [src]="resourceUrl"
      [title]="title"
      loading="lazy"
      referrerpolicy="no-referrer"
    ></iframe>
  `,
  styles: [`
    :host{display:block;min-width:0;width:100%}
    .invoice-pdf-frame{display:block;width:100%;height:min(76vh,980px);min-height:480px;border:1px solid var(--smp-border);border-radius:6px;background:var(--smp-surface-soft)}
    @media(max-width:650px){.invoice-pdf-frame{height:65vh;min-height:360px}}
  `],
})
export class InvoicePdfPreviewComponent {
  @Input() resourceUrl: SafeResourceUrl | null = null;
  @Input() title = 'Invoice PDF preview';
}
