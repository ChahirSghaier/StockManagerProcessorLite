import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

interface TipEntry {
  key: string;
  icon: string;
  titleKey: string;
  bodyKey: string;
}

@Component({
  selector: 'app-settings-tips',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="tips-grid">
      @for (tip of tips; track tip.key; let i = $index) {
        <div class="tip-card" [class.expanded]="expandedIndex() === i">
          <button type="button" class="tip-header" (click)="toggle(i)">
            <span class="tip-icon">{{ tip.icon }}</span>
            <div class="tip-meta">
              <b>{{ tip.titleKey | translate }}</b>
              <small [class.visible]="expandedIndex() !== i">{{ tip.bodyKey | translate | slice:0:80 }}...</small>
            </div>
            <span class="tip-chevron" [class.open]="expandedIndex() === i"></span>
          </button>
          @if (expandedIndex() === i) {
            <div class="tip-body">
              <p>{{ tip.bodyKey | translate }}</p>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .tips-grid { display:grid; gap:10px; }
    .tip-card { border:1px solid var(--smp-border); border-radius:18px; background:var(--smp-surface); overflow:hidden; }
    .tip-header { display:grid; grid-template-columns:auto 1fr auto; gap:var(--smp-space-3); align-items:center; width:100%; padding:14px 16px; border:none; background:none; cursor:pointer; text-align:start; color:var(--smp-text); }
    .tip-header:hover { background:var(--smp-surface-soft); }
    .tip-icon { width:36px; height:36px; display:grid; place-items:center; border-radius:11px; background:var(--smp-primary-soft); color:var(--smp-primary); font-size:var(--smp-text-md); flex-shrink:0; }
    .tip-meta { min-width:0; }
    .tip-meta b { display:block; font-size:.95rem; color:var(--smp-text); }
    .tip-meta small { display:block; color:var(--smp-muted); font-size:var(--smp-text-sm); margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .tip-meta small.visible { opacity:.7; }
    .tip-chevron { width:10px; height:10px; flex-shrink:0; border-inline-end:2px solid var(--smp-muted); border-bottom:2px solid var(--smp-muted); transform:rotate(45deg); transition:transform .25s; }
    .tip-chevron.open { transform:rotate(-135deg); }
    :host-context(html.rtl) .tip-chevron { border-inline-start:2px solid var(--smp-muted); border-inline-end:none; transform:rotate(-45deg); }
    :host-context(html.rtl) .tip-chevron.open { transform:rotate(135deg); }
    .tip-body { border-block-start:1px solid var(--smp-border); padding:14px 16px; background:var(--smp-surface-soft); }
    .tip-body p { margin:0; color:var(--smp-text); line-height:1.7; font-size:var(--smp-text-base); }
  `]
})
export class SettingsTipsComponent {
  readonly expandedIndex = signal<number | null>(null);

  readonly tips: TipEntry[] = [
    { key: 'invoice', icon: '📄', titleKey: 'settings.tip_invoice_title', bodyKey: 'settings.tip_invoice_body' },
    { key: 'product', icon: '📦', titleKey: 'settings.tip_product_title', bodyKey: 'settings.tip_product_body' },
    { key: 'return', icon: '↩️', titleKey: 'settings.tip_return_title', bodyKey: 'settings.tip_return_body' },
    { key: 'printer', icon: '🖨️', titleKey: 'settings.tip_printer_title', bodyKey: 'settings.tip_printer_body' },
    { key: 'scanner', icon: '📷', titleKey: 'settings.tip_scanner_title', bodyKey: 'settings.tip_scanner_body' },
  ];

  toggle(index: number): void {
    this.expandedIndex.set(this.expandedIndex() === index ? null : index);
  }
}
