import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';

interface ScannerModeOption {
  value: string;
  icon: string;
  labelKey: string;
  hintKey: string;
}

const SCANNER_KEY = 'smp.scanner.config.v1';

@Component({
  selector: 'app-scanner-settings-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'settings.tip_scanner_title' | translate"
      [title]="'settings.scanner_page_title' | translate"
      [description]="'settings.scanner_page_desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/settings">{{ 'common.back' | translate }}</a>
      <img src="assets/config/icon_scanner.ico" class="page-icon" alt="" />
    </app-page-header>

    <article class="smp-card config-card">
      <div class="mode-grid">
        <button *ngFor="let opt of modeOptions; trackBy: trackByIndex"
          type="button"
          class="mode-card"
          [class.selected]="scannerMode === opt.value"
          (click)="selectMode(opt.value)">
          <span class="mode-icon">{{ opt.icon }}</span>
          <div class="mode-copy">
            <strong>{{ opt.labelKey | translate }}</strong>
            <span>{{ opt.hintKey | translate }}</span>
          </div>
          <span class="mode-check" [class.visible]="scannerMode === opt.value">✓</span>
        </button>
      </div>

      <div class="save-row">
        <span class="save-feedback" [class.visible]="saved()">{{ 'settings.scanner_saved' | translate }}</span>
        <button type="button" class="smp-action-primary" (click)="saveScanner()">{{ 'settings.scanner_save_btn' | translate }}</button>
      </div>
    </article>
  `,
  styles: [`
    .page-icon { width:32px; height:32px; object-fit:contain; }
    .config-card { padding: var(--smp-space-6); max-width: 640px; display:grid; gap:var(--smp-space-5); }
    .mode-grid { display:grid; gap:10px; }
    .mode-card { display:grid; grid-template-columns:auto 1fr auto; gap:14px; align-items:center; padding:var(--smp-space-4); border:1px solid var(--smp-border); border-radius:18px; background:var(--smp-surface-soft); cursor:pointer; text-align:start; color:var(--smp-text); transition:all .15s ease; width:100%; }
    .mode-card:hover { border-color:var(--smp-border-strong); background:var(--smp-surface); }
    .mode-card.selected { border-color:var(--smp-primary); background:var(--smp-primary-soft); }
    .mode-icon { width:42px; height:42px; display:grid; place-items:center; border-radius:13px; background:var(--smp-surface); color:var(--smp-primary); font-size:1.2rem; border:1px solid var(--smp-border); flex-shrink:0; }
    .mode-card.selected .mode-icon { background:var(--smp-primary); color:white; border-color:var(--smp-primary); }
    .mode-copy { min-width:0; }
    .mode-copy strong { display:block; font-size:.95rem; }
    .mode-copy span { display:block; color:var(--smp-muted); font-size:.8rem; margin-top:2px; line-height:1.4; }
    .mode-check { width:26px; height:26px; border-radius:999px; display:grid; place-items:center; background:var(--smp-surface); border:1px solid var(--smp-border); color:transparent; font-size:.85rem; font-weight:900; flex-shrink:0; transition:all .2s; }
    .mode-check.visible { background:var(--smp-success); border-color:var(--smp-success); color:white; }
    .save-row { display:flex; gap:var(--smp-space-3); align-items:center; justify-content:flex-end; }
    .save-feedback { border-radius:999px; padding:7px 13px; font-size:var(--smp-text-sm); font-weight:900; background:var(--smp-success-soft); color:var(--smp-success); border:1px solid var(--smp-success); opacity:0; transition:opacity .25s; }
    .save-feedback.visible { opacity:1; }
    @media(max-width:1180px) { .mode-card { grid-template-columns:1fr; text-align:center; justify-items:center; } }
  `]
})
export class ScannerSettingsPage {
  readonly trackByIndex = (i: number) => i;
  private readonly translate = inject(TranslateService);
  readonly saved = signal(false);
  scannerMode: string = localStorage.getItem(SCANNER_KEY) ?? 'KEYBOARD_WEDGE';

  readonly modeOptions: ScannerModeOption[] = [
    { value: 'KEYBOARD_WEDGE', icon: '⌨️', labelKey: 'settings.scanner_mode_wedge', hintKey: 'settings.scanner_hint_wedge' },
    { value: 'BLUETOOTH', icon: '📡', labelKey: 'settings.scanner_mode_bt', hintKey: 'settings.scanner_hint_bt' },
    { value: 'CAMERA', icon: '📷', labelKey: 'settings.scanner_mode_cam', hintKey: 'settings.scanner_hint_cam' },
  ];

  selectMode(value: string): void {
    this.scannerMode = value;
    this.saved.set(false);
  }

  saveScanner(): void {
    localStorage.setItem(SCANNER_KEY, this.scannerMode);
    this.saved.set(true);
  }
}
