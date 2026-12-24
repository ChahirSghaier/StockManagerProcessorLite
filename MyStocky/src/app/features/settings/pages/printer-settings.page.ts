import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ThermalPrinterService } from '../../../core/services/thermal-printer/thermal-printer.service';
import { ThermalPrinterModel, ThermalEncoding, ThermalFont, ThermalPrinterConfig, DEFAULT_THERMAL_PRINTER_CONFIG } from '../../../core/services/thermal-printer/thermal-printer.model';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';

const PRINTER_KEY = 'smp.printer.config.v1';

@Component({
  selector: 'app-printer-settings-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'settings.peripheral_pill' | translate"
      [title]="'settings.printer_page_title' | translate"
      [description]="'settings.printer_page_desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/settings">{{ 'common.back' | translate }}</a>
      <img src="assets/config/icon_imprimante_thermique.ico" class="page-icon" alt="" />
    </app-page-header>

    <article class="smp-card config-card">
      <section class="section-block">
        <div class="block-title">
          <img src="assets/config/icon_imprimante_thermique.ico" class="block-icon-config" alt="" />
          <h4>{{ 'settings.printer_section_connection' | translate }}</h4>
        </div>
        <div class="field-row">
          <label>
            <span>{{ 'settings.printer_host' | translate }}</span>
            <input [(ngModel)]="printerConfig.host" name="printerHost" [placeholder]="'settings.printer_host_ph' | translate" />
            <span class="printer-error" *ngIf="printerError()">{{ printerError() }}</span>
          </label>
          <label>
            <span>{{ 'settings.printer_port' | translate }}</span>
            <input type="number" min="1" max="65535" [(ngModel)]="printerConfig.port" name="printerPort" />
          </label>
        </div>
      </section>

      <section class="section-block">
        <div class="block-title">
          <img src="assets/config/icon_imprimante_thermique.ico" class="block-icon-config" alt="" />
          <h4>{{ 'settings.printer_section_settings' | translate }}</h4>
        </div>
        <div class="field-row triple">
          <label>
            <span>{{ 'settings.printer_model' | translate }}</span>
            <select [(ngModel)]="printerConfig.model" name="printerModel">
              <option [value]="ThermalPrinterModel.Generic">Generic</option>
              <option [value]="ThermalPrinterModel.Epson">Epson</option>
              <option [value]="ThermalPrinterModel.Star">Star Micronics</option>
              <option [value]="ThermalPrinterModel.Custom">Custom</option>
            </select>
          </label>
          <label>
            <span>{{ 'settings.printer_encoding' | translate }}</span>
            <select [(ngModel)]="printerConfig.encoding" name="printerEncoding">
              <option [value]="ThermalEncoding.CP437">CP-437</option>
              <option [value]="ThermalEncoding.CP850">CP-850</option>
              <option [value]="ThermalEncoding.CP1252">CP-1252</option>
              <option [value]="ThermalEncoding.UTF8">UTF-8</option>
            </select>
          </label>
          <label>
            <span>{{ 'settings.printer_font' | translate }}</span>
            <select [(ngModel)]="printerConfig.defaultFont" name="printerFont">
              <option [value]="ThermalFont.FontA">Font A</option>
              <option [value]="ThermalFont.FontB">Font B</option>
            </select>
          </label>
        </div>
        <div class="field-row">
          <label>
            <span>{{ 'settings.printer_paper' | translate }}</span>
            <select [(ngModel)]="printerConfig.paperWidthMm" name="printerPaper">
              <option [value]="58">58 mm</option>
              <option [value]="80">80 mm</option>
            </select>
          </label>
          <label>
            <span>{{ 'settings.printer_copies' | translate }}</span>
            <input type="number" min="1" max="5" [(ngModel)]="printerConfig.copies" name="printerCopies" />
          </label>
        </div>
      </section>

      <section class="section-block">
        <div class="block-title">
          <img src="assets/config/icon_imprimante_thermique.ico" class="block-icon-config" alt="" />
          <h4>{{ 'settings.printer_section_test' | translate }}</h4>
        </div>
        <div class="status-row">
          <span class="printer-status" [class.ok]="printerStatus() === 'ok'" [class.fail]="printerStatus() === 'fail'">
            <span class="status-dot"></span>
            {{ printerStatusLabel() }}
          </span>
          <div class="status-actions">
            <button type="button" class="smp-action-secondary" (click)="testPrinter()" [disabled]="isTesting()">
              {{ isTesting() ? ('settings.printer_testing' | translate) : ('settings.printer_test_btn' | translate) }}
            </button>
            <button type="button" class="smp-action-primary" (click)="savePrinter()">{{ 'settings.printer_save_btn' | translate }}</button>
            <span class="save-feedback" [class.visible]="saved()">{{ 'settings.printer_saved' | translate }}</span>
          </div>
        </div>
      </section>
    </article>
  `,
  styles: [`
    .page-icon { width:32px; height:32px; object-fit:contain; }
    .config-card { padding: var(--smp-space-6); max-width: 780px; display:grid; gap:var(--smp-space-5); }
    .section-block { display:grid; gap:var(--smp-space-3); padding:var(--smp-space-4); border:1px solid var(--smp-border); border-radius:18px; background:var(--smp-surface-soft); }
    .block-title { display:flex; align-items:center; gap:10px; }
    .block-dot { width:8px; height:8px; border-radius:999px; background:var(--smp-primary); flex-shrink:0; }
    .block-icon-config { width:28px; height:28px; object-fit:contain; flex-shrink:0; }
    .block-title h4 { margin:0; font-size:.95rem; letter-spacing:-.03em; color:var(--smp-text); }
    .field-row { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-3); align-items:end; }
    .field-row.triple { grid-template-columns:1fr 1fr 1fr; }
    label { display:grid; gap:5px; font-weight:850; color:var(--smp-text); }
    label span { color:var(--smp-muted); font-size:var(--smp-text-sm); }
    input, select { width:100%; border:1px solid var(--smp-border); background:var(--smp-surface); color:var(--smp-text); border-radius:13px; padding:10px 11px; outline:0; font-weight:800; font-size:.85rem; }
    input:focus, select:focus { border-color:var(--smp-primary); box-shadow:0 0 0 3px var(--smp-primary-soft); }
    .status-row { display:flex; gap:14px; align-items:center; justify-content:space-between; flex-wrap:wrap; }
    .printer-status { display:flex; align-items:center; gap:var(--smp-space-2); border-radius:999px; padding:8px 14px; font-size:.82rem; font-weight:900; background:var(--smp-surface); border:1px solid var(--smp-border); color:var(--smp-muted); }
    .status-dot { width:10px; height:10px; border-radius:999px; background:var(--smp-border-strong); flex-shrink:0; }
    .printer-status.ok { background:var(--smp-success-soft); border-color:var(--smp-success); color:var(--smp-success); }
    .printer-status.ok .status-dot { background:var(--smp-success); }
    .printer-status.fail { background:var(--smp-danger-soft); border-color:var(--smp-danger); color:var(--smp-danger); }
    .printer-status.fail .status-dot { background:var(--smp-danger); }
    .status-actions { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
    .save-feedback { border-radius:999px; padding:6px 12px; font-size:.76rem; font-weight:900; background:var(--smp-success-soft); color:var(--smp-success); border:1px solid var(--smp-success); opacity:0; transition:opacity .25s; }
    .save-feedback.visible { opacity:1; }
    label .printer-error { color:var(--smp-danger); font-size:.76rem; font-weight:900; }
    button:disabled { opacity:.5; cursor:not-allowed; }
    @media(max-width:1180px) { .field-row, .field-row.triple { grid-template-columns:1fr; } .status-row { flex-direction:column; align-items:stretch; } .status-actions { justify-content:stretch; } .status-actions button { flex:1; } }
  `]
})
export class PrinterSettingsPage {
  private readonly printerSvc = inject(ThermalPrinterService);
  private readonly translate = inject(TranslateService);

  readonly ThermalPrinterModel = ThermalPrinterModel;
  readonly ThermalEncoding = ThermalEncoding;
  readonly ThermalFont = ThermalFont;

  readonly isTesting = signal(false);
  readonly printerStatus = signal<'unknown' | 'ok' | 'fail'>('unknown');
  readonly saved = signal(false);
  readonly printerError = signal<string | null>(null);

  printerConfig: ThermalPrinterConfig = this.loadPrinterConfig();

  printerStatusLabel(): string {
    switch (this.printerStatus()) {
      case 'ok': return this.translate.instant('settings.printer_ok');
      case 'fail': return this.translate.instant('settings.printer_fail');
      default: return this.translate.instant('settings.printer_untested');
    }
  }

  testPrinter(): void {
    if (!this.printerConfig.host || this.printerConfig.host.trim() === '') {
      this.printerError.set(this.translate.instant('settings.printer_host_required'));
      return;
    }
    this.printerError.set(null);
    this.isTesting.set(true);
    this.printerStatus.set('unknown');
    this.printerSvc.testPrinter(this.printerConfig).subscribe({
      next: (available) => {
        this.printerStatus.set(available ? 'ok' : 'fail');
        this.isTesting.set(false);
      },
      error: () => {
        this.printerStatus.set('fail');
        this.isTesting.set(false);
      },
    });
  }

  savePrinter(): void {
    localStorage.setItem(PRINTER_KEY, JSON.stringify(this.printerConfig));
    this.saved.set(true);
    setTimeout(() => this.saved.set(false), 2500);
  }

  private loadPrinterConfig(): ThermalPrinterConfig {
    try {
      const raw = localStorage.getItem(PRINTER_KEY);
      if (raw) return { ...DEFAULT_THERMAL_PRINTER_CONFIG, ...JSON.parse(raw) };
    } catch { /* fall through */ }
    return { ...DEFAULT_THERMAL_PRINTER_CONFIG };
  }
}
