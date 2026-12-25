import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  HostListener,
  Input,
  Output,
} from '@angular/core';

@Component({
  selector: 'app-smp-detail-panel',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dp-root" *ngIf="open" role="dialog" aria-modal="true" [attr.aria-label]="title">
      <div class="dp-backdrop" (click)="close.emit()" aria-hidden="true"></div>
      <aside class="dp-drawer" [style.width]="width">
        <header class="dp-header">
          <div class="dp-heading">
            <span class="dp-eyebrow" *ngIf="eyebrow">{{ eyebrow }}</span>
            <h2 class="dp-title">{{ title }}</h2>
            <p class="dp-subtitle" *ngIf="subtitle">{{ subtitle }}</p>
          </div>
          <div class="dp-header-actions">
            <ng-content select="[panelHeaderActions]" />
            <button type="button" class="dp-close" (click)="close.emit()" [attr.aria-label]="closeLabel">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </header>

        <div class="dp-body">
          <ng-content />
        </div>

        <footer class="dp-footer">
          <ng-content select="[panelFooter]" />
        </footer>
      </aside>
    </div>
  `,
  styles: [`
    .dp-root { position: fixed; inset: 0; z-index: 420; display: flex; justify-content: flex-end; }
    .dp-backdrop { position: absolute; inset: 0; background: rgba(15, 23, 42, 0.28); backdrop-filter: blur(1px); animation: dpFade .16s ease-out; }
    .dp-drawer {
      position: relative;
      z-index: 1;
      height: 100dvh;
      max-width: min(94vw, 620px);
      background: var(--smp-surface);
      border-inline-start: 1px solid var(--smp-border);
      box-shadow: var(--smp-shadow-xl);
      display: flex;
      flex-direction: column;
      animation: dpSlide .2s var(--smp-ease-out);
    }
    .dp-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 18px;
      border-bottom: 1px solid var(--smp-border);
      background: var(--smp-surface);
      flex: 0 0 auto;
    }
    .dp-heading { min-width: 0; display: grid; gap: 2px; }
    .dp-eyebrow { font-size: .68rem; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; color: var(--smp-primary); }
    .dp-title { margin: 0; font-size: 1.08rem; font-weight: 800; color: var(--smp-text); letter-spacing: -0.02em; overflow-wrap: anywhere; }
    .dp-subtitle { margin: 0; font-size: .8rem; color: var(--smp-muted); }
    .dp-header-actions { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
    .dp-close {
      width: 32px; height: 32px; display: grid; place-items: center;
      border-radius: var(--smp-radius-sm); border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft); color: var(--smp-text-secondary);
      cursor: pointer; transition: all var(--smp-transition-fast);
    }
    .dp-close:hover { background: var(--smp-danger-soft); border-color: var(--smp-danger-border); color: var(--smp-danger); }
    .dp-close:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
    .dp-body { flex: 1; overflow-y: auto; padding: 16px 18px; display: grid; align-content: start; gap: 14px; background: var(--smp-bg); }
    .dp-footer {
      display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap;
      padding: 12px 18px; border-top: 1px solid var(--smp-border); background: var(--smp-surface);
      flex: 0 0 auto;
    }
    .dp-footer:empty { display: none; }
    @keyframes dpFade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes dpSlide { from { transform: translateX(24px); opacity: .7; } to { transform: translateX(0); opacity: 1; } }
    @keyframes dpSlideRtl { from { transform: translateX(-24px); opacity: .7; } to { transform: translateX(0); opacity: 1; } }
    :host-context(html[dir="rtl"]) .dp-drawer { border-inline-start: none; border-inline-end: 1px solid var(--smp-border); animation-name: dpSlideRtl; }
  `],
})
export class SmpDetailPanelComponent {
  @Input() open = false;
  @Input() eyebrow = '';
  @Input() title = '';
  @Input() subtitle = '';
  @Input() width = '560px';
  @Input() closeLabel = 'Fermer';
  @Output() readonly close = new EventEmitter<void>();

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: KeyboardEvent): void {
    if (this.open) {
      event.preventDefault();
      this.close.emit();
    }
  }
}
