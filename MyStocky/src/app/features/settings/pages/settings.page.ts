import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { LocalAppConfig, LocalServerConfig } from '../../../core/models/smp.types';
import { SetupRepository } from '../../../core/repositories/setup.repository';
import { BackendHealthService } from '../../../core/services/backend-health.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { SmpTheme, ThemeService } from '../../../core/services/theme.service';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SettingsTipsComponent } from '../components/settings-tips.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { APP_VERSION } from '../../../core/config/version';

interface SettingsNavCard {
  icon: SafeHtml;
  label: string;
  description: string;
  path: string;
  pill: string;
}

@Component({
  selector: 'app-settings-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, KpiCardComponent, SettingsTipsComponent, SmpFieldComponent, SmpButtonComponent, ConfirmModalComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'settings.eyebrow' | translate"
      [title]="'settings.title' | translate"
      [description]="'settings.description' | translate"
    >
      <button smpButton variant="secondary" type="button" (click)="reloadFromConfig()">{{ 'settings.reload_btn' | translate }}</button>
      <button class="smp-action-danger" type="button" (click)="showResetConfirm.set(true)">{{ 'settings.reset_setup_btn' | translate }}</button>
    </app-page-header>

    <section class="kpi-row">
      <app-kpi-card [label]="'settings.kpi_backend' | translate" [value]="backendHealthLabel()" [hint]="backendHealthHint()" trend="on-premise" [tone]="backendHealthTone()" />
      <app-kpi-card [label]="'settings.kpi_theme' | translate" [value]="theme.theme()" [hint]="'settings.kpi_theme_hint' | translate" trend="UI" tone="warning" />
    </section>

    <section class="settings-grid">
      <article class="smp-card section-card server-card">
        <div class="section-head">
          <div>
            <span class="smp-pill">{{ 'settings.server_pill' | translate }}</span>
            <h3>{{ 'settings.server_title' | translate }}</h3>
            <p>{{ 'settings.server_desc' | translate }}</p>
          </div>
          <strong>{{ apiPreview() }}</strong>
        </div>

        <div class="form-grid">
          <app-smp-field [label]="'settings.server_host_label' | translate">
            <input [(ngModel)]="serverDraft.host" name="serverHost" />
          </app-smp-field>
          <app-smp-field [label]="'settings.server_port_label' | translate">
            <input type="number" min="1" [(ngModel)]="serverDraft.port" name="serverPort" />
          </app-smp-field>
          <label class="toggle-row">
            <input type="checkbox" [(ngModel)]="serverDraft.secure" name="serverSecure" />
            <span>{{ 'settings.server_https_label' | translate }}</span>
          </label>
        </div>

        <div class="health-strip" [class.online]="backendHealth().state === 'READY' || backendHealth().state === 'ONLINE'" [class.offline]="backendHealth().state === 'FAILED' || backendHealth().state === 'OFFLINE'">
          <img src="assets/config/icon_securite_https.ico" class="https-icon" alt="" />
          <b>{{ backendHealthLabel() }}</b>
          <span>{{ backendHealth().message }}</span>
          <small>{{ backendHealth().latencyMs !== undefined ? backendHealth().latencyMs + ' ms' : ('settings.backend_not_tested' | translate) }}</small>
        </div>

        <div class="server-actions">
          <button smpButton variant="secondary" type="button" (click)="testBackend()">{{ 'settings.test_connection_btn' | translate }}</button>
          <button smpButton variant="primary" type="button" (click)="saveServer()">{{ 'settings.save_server_btn' | translate }}</button>
          <span class="save-feedback" [class.visible]="serverSaved()">{{ 'settings.server_saved_title' | translate }}</span>
          <span class="server-error" *ngIf="serverError()">{{ serverError() }}</span>
        </div>
      </article>

      <article class="smp-card section-card">
        <div class="section-head compact">
          <div>
            <span class="smp-pill">{{ 'settings.company_pill' | translate }}</span>
            <h3>{{ 'settings.company_title' | translate }}</h3>
            <p>{{ 'settings.company_desc' | translate }}</p>
          </div>
        </div>
        <div class="company-info">
          <div class="info-row"><b>{{ 'setup_wizard.step_1_company_label' | translate }}</b><span>{{ companyName }}</span></div>
          <div class="info-row"><b>{{ 'setup_wizard.step_1_store_label' | translate }}</b><span>{{ storeName || ('common.not_set' | translate) }}</span></div>
          <div class="info-row"><b>{{ 'setup_wizard.step_1_address_label' | translate }}</b><span>{{ address || ('common.not_set' | translate) }}</span></div>
          <div class="info-row"><b>{{ 'setup_wizard.step_1_phone_label' | translate }}</b><span>{{ phone || ('common.not_set' | translate) }}</span></div>
        </div>
        <a class="smp-action-secondary" routerLink="/app/settings/company">{{ 'settings.edit_company_btn' | translate }}</a>
      </article>

      <article class="smp-card section-card">
        <div class="section-head compact">
          <div>
            <span class="smp-pill">{{ 'settings.theme_pill' | translate }}</span>
            <h3>{{ 'settings.theme_title' | translate }}</h3>
          </div>
        </div>
        <div class="theme-row">
          <button *ngFor="let mode of themeModes; trackBy: trackByIndex" type="button" [class.active]="theme.theme() === mode" (click)="theme.setTheme(mode)">
            {{ 'settings.theme_mode_' + mode | translate }}
          </button>
        </div>
        <p>{{ 'settings.theme_desc' | translate }}</p>
      </article>

      <article class="smp-card section-card wide">
        <div class="section-head">
          <div>
            <span class="smp-pill">{{ 'settings.nav_peripherals_pill' | translate }}</span>
            <h3>{{ 'settings.nav_peripherals_title' | translate }}</h3>
            <p>{{ 'settings.nav_peripherals_desc' | translate }}</p>
          </div>
        </div>
        <div class="nav-card-grid">
          <a *ngFor="let card of navCards; let i = index; trackBy: trackByIndex" class="nav-card" [routerLink]="card.path" [style.animation-delay]="i * 0.06 + 's'">
            <span class="nav-card-icon" [innerHTML]="card.icon" aria-hidden="true"></span>
            <div class="nav-card-copy">
              <strong>{{ card.label | translate }}</strong>
              <span>{{ card.description | translate }}</span>
            </div>
            <span class="smp-pill">{{ card.pill | translate }}</span>
          </a>
        </div>
      </article>

      <article class="smp-card section-card wide">
        <div class="section-head">
          <div>
            <span class="smp-pill">{{ 'settings.tips_pill' | translate }}</span>
            <h3>{{ 'settings.tips_title' | translate }}</h3>
            <p>{{ 'settings.tips_desc' | translate }}</p>
          </div>
        </div>
        <app-settings-tips />
      </article>

      <article class="smp-card section-card wide about-card">
        <div>
          <span class="smp-pill">{{ 'settings.about_pill' | translate }}</span>
          <h3>{{ 'settings.about_title' | translate }}</h3>
          <p>{{ 'app.developer_credit' | translate }}</p>
          <p>{{ 'settings.digilution_support' | translate }}</p>
          <strong>{{ 'settings.about_version' | translate }}: {{ appVersion }}</strong>
          <a class="smp-action-secondary digilution-contact" href="https://wa.me/21698125409" target="_blank" rel="noopener noreferrer">
            {{ 'settings.digilution_whatsapp' | translate }} · +216 98 125 409
          </a>
        </div>
      </article>
    </section>

    <app-confirm-modal
      [isOpen]="showResetConfirm()"
      [title]="'settings.reset_confirm_title' | translate"
      [message]="'settings.reset_confirm_msg' | translate"
      [confirmLabel]="'settings.reset_setup_btn' | translate"
      [tone]="'danger'"
      (confirm)="confirmResetSetup()"
      (cancel)="showResetConfirm.set(false)"
    />
  `,
  styles: [
    `
      .kpi-row { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; margin-bottom:16px; }
      .settings-grid { display:grid; grid-template-columns:1fr .8fr; gap:var(--smp-space-4); align-items:start; }
      .section-card { padding:var(--smp-space-5); display:grid; gap:var(--smp-space-4); }
      .wide { grid-column:1 / -1; }
      .section-head { display:flex; justify-content:space-between; gap:var(--smp-space-4); align-items:start; }
      .section-head.compact { display:block; }
      h3 { margin:10px 0 6px; font-size:var(--smp-text-xl); letter-spacing:-.04em; }
      p { margin:0; color:var(--smp-muted); line-height:1.55; }
      .section-head>strong { align-self:start; border-radius:999px; padding:9px 12px; background:var(--smp-primary-soft); color:var(--smp-primary); white-space:nowrap; }
      .form-grid { display:grid; grid-template-columns:1fr 150px auto; gap:var(--smp-space-3); align-items:end; }
      label { display:grid; gap:7px; font-weight:850; color:var(--smp-text); }
      label span { color:var(--smp-muted); font-size:.82rem; }

      .toggle-row { grid-template-columns:auto 1fr; align-items:center; gap:var(--smp-space-2); padding:var(--smp-space-3); border:1px solid var(--smp-border); border-radius:15px; background:var(--smp-surface-soft); }
      .toggle-row input { width:auto; }
      .https-icon { width:24px; height:24px; object-fit:contain; }
      .health-strip { display:grid; grid-template-columns:auto auto minmax(0,1fr) auto; gap:10px; align-items:center; border:1px solid var(--smp-border); border-radius:16px; background:var(--smp-surface-soft); padding:var(--smp-space-3); }
      .health-strip b { color:var(--smp-muted); }
      .health-strip span { color:var(--smp-text); font-weight:850; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .health-strip small { color:var(--smp-muted); font-weight:900; }
      .health-strip.online { border-color:color-mix(in srgb, var(--smp-success) 32%, var(--smp-border)); background:var(--smp-success-soft); }
      .health-strip.online b { color:var(--smp-success); }
      .health-strip.offline { border-color:color-mix(in srgb, var(--smp-danger) 32%, var(--smp-border)); background:var(--smp-danger-soft); }
      .health-strip.offline b { color:var(--smp-danger); }
      .server-actions { display:flex; gap:10px; align-items:center; flex-wrap:wrap; justify-content:flex-end; }
      .save-feedback { border-radius:999px; padding:6px 12px; font-size:.76rem; font-weight:900; background:var(--smp-success-soft); color:var(--smp-success); border:1px solid var(--smp-success); opacity:0; transition:opacity .25s; }
      .save-feedback.visible { opacity:1; }
      .server-error { border-radius:999px; padding:6px 12px; font-size:.76rem; font-weight:900; background:var(--smp-danger-soft); color:var(--smp-danger); border:1px solid var(--smp-danger); }
      .theme-row { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; }
      .theme-row button { border:1px solid var(--smp-border); background:var(--smp-surface-soft); color:var(--smp-text); border-radius:15px; padding:var(--smp-space-3); font-weight:900; cursor:pointer; }
      .theme-row button.active { background:var(--smp-primary); color:white; border-color:var(--smp-primary); }
      .nav-card-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--smp-space-3); }
      .nav-card { display:grid; grid-template-columns:auto 1fr auto; gap:var(--smp-space-3); align-items:center; padding:var(--smp-space-4); border:1px solid var(--smp-border); border-radius:18px; background:var(--smp-surface-soft); text-decoration:none; color:var(--smp-text); transition:all .15s ease; animation:fadeSlideUp .4s ease both; }
      .nav-card:hover { border-color:var(--smp-primary); background:var(--smp-primary-soft); transform:translateY(-2px); box-shadow:0 4px 16px rgba(29,78,216,.1); }
      .nav-card-icon { width:40px; height:40px; display:grid; place-items:center; border-radius:13px; background:var(--smp-primary-soft); color:var(--smp-primary); flex-shrink:0; }
      .nav-card-icon svg { width:22px; height:22px; }
      .nav-card-copy { min-width:0; }
      .nav-card-copy strong { display:block; font-size:.95rem; }
      .nav-card-copy span { display:block; color:var(--smp-muted); font-size:var(--smp-text-sm); margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .nav-card .smp-pill { font-size:.7rem; }
      .company-info { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-3); }
      .about-card strong { display:block; margin-top:10px; color:var(--smp-muted); }
      .digilution-contact { width:fit-content; text-decoration:none; }
      .info-row { display:flex; flex-direction:column; gap:3px; }
      .info-row b { font-size:var(--smp-text-sm); color:var(--smp-muted); font-weight:750; }
      .info-row span { font-size:.95rem; font-weight:800; color:var(--smp-text); }
      @keyframes fadeSlideUp { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
      @media(max-width:1180px) { .kpi-row, .settings-grid, .nav-card-grid, .nav-card, .health-strip { grid-template-columns:1fr; } .form-grid { grid-template-columns:1fr; } .section-head { display:grid; } .server-actions { justify-content:stretch; } .server-actions button { flex:1 1 180px; } }
    `,
  ],
})
export class SettingsPage {
  readonly appVersion = APP_VERSION;
  private readonly localConfig = inject(LocalConfigService);
  private readonly router = inject(Router);
  private readonly backend = inject(BackendHealthService);
  private readonly setup = inject(SetupRepository);
  readonly theme = inject(ThemeService);
  private readonly translate = inject(TranslateService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  readonly trackByIndex = (i: number) => i;
  readonly config = this.localConfig.config;

  companyName = '';
  storeName = '';
  address = '';
  phone = '';
  readonly backendHealth = this.backend.status;
  readonly themeModes: SmpTheme[] = ['system', 'light', 'dark'];
  readonly serverSaved = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly showResetConfirm = signal(false);

  readonly navCards: SettingsNavCard[] = [
    {
      icon: this.sanitizer.bypassSecurityTrustHtml(
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v5"/><rect x="3" y="9" width="18" height="11" rx="1"/><path d="M7 13h2v2H7z"/><path d="M15 13h2v2h-2z"/></svg>`
      ),
      label: 'settings.printer_page_title', description: 'settings.printer_page_desc', path: '/app/settings/printer', pill: 'settings.peripheral_pill' },
    {
      icon: this.sanitizer.bypassSecurityTrustHtml(
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="1"/><path d="M18.3 5.7A8 8 0 0 0 5.7 5.7"/><path d="M5.7 18.3A8 8 0 0 0 18.3 18.3"/></svg>`
      ),
      label: 'settings.scanner_page_title', description: 'settings.scanner_page_desc', path: '/app/settings/scanner', pill: 'settings.tip_scanner_title' },
    {
      icon: this.sanitizer.bypassSecurityTrustHtml(
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14"/><path d="M5 11h14"/><path d="M5 15h14"/><path d="M5 19h14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>`
      ),
      label: 'settings.stamp_title', description: 'settings.stamp_desc', path: '/app/settings/stamp', pill: 'settings.stamp_pill' },
  ];

  serverDraft: LocalServerConfig = this.copyServer(this.config());

  constructor() {
    this.setup.getCompany().pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(() => of(null)),
    ).subscribe((company) => {
      if (company) {
        this.companyName = company.companyName ?? '';
        this.storeName = company.storeName ?? '';
        this.address = company.address ?? '';
        this.phone = company.phone ?? '';
      }
    });
  }

  resetSetup(): void {
    this.localConfig.clear();
    void this.router.navigate(['/setup']);
  }

  confirmResetSetup(): void {
    this.showResetConfirm.set(false);
    this.resetSetup();
  }

  reloadFromConfig(): void {
    this.serverDraft = this.copyServer(this.config());
  }

  saveServer(): void {
    const host = this.serverDraft.host.trim();
    const port = Number(this.serverDraft.port);
    if (!host) {
      this.serverError.set(this.translate.instant('settings.server_host_required'));
      return;
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      this.serverError.set(this.translate.instant('settings.server_port_invalid'));
      return;
    }
    this.serverError.set(null);
    const current = this.config();
    const next: LocalAppConfig = {
      server: {
        host,
        port,
        secure: Boolean(this.serverDraft.secure),
      },
      pack: '',
      enabledModules: current?.enabledModules ?? [],
      configuredAt: current?.configuredAt ?? new Date().toISOString(),
    };
    this.localConfig.saveConfig(next);
    this.serverSaved.set(true);
    setTimeout(() => this.serverSaved.set(false), 2500);
    this.reloadFromConfig();
  }

  testBackend(): void {
    this.backend.check(this.serverDraft).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  serverProtocol(): string {
    return this.serverDraft.secure ? 'https' : 'http';
  }

  apiPreview(): string {
    return `${this.serverProtocol()}://${this.serverDraft.host || 'localhost'}:${this.serverDraft.port || 8080}/api`;
  }

  backendHealthLabel(): string {
    const status = this.backendHealth().state;
    if (status === 'READY' || status === 'ONLINE') return this.translate.instant('settings.backend_online');
    if (status === 'FAILED' || status === 'OFFLINE') return this.translate.instant('settings.backend_offline');
    return this.serverProtocol().toUpperCase();
  }

  backendHealthHint(): string {
    const status = this.backendHealth();
    if (status.state === 'UNKNOWN') {
      return this.apiPreview();
    }
    return `${status.apiBaseUrl} - ${status.message}`;
  }

  backendHealthTone(): 'primary' | 'success' | 'warning' | 'danger' | 'violet' {
    if (this.backendHealth().state === 'READY' || this.backendHealth().state === 'ONLINE') return 'success';
    if (this.backendHealth().state === 'FAILED' || this.backendHealth().state === 'OFFLINE') return 'danger';
    return 'violet';
  }

  private copyServer(config: LocalAppConfig | null): LocalServerConfig {
    return {
      host: config?.server.host ?? 'localhost',
      port: config?.server.port ?? 8080,
      secure: config?.server.secure ?? true,
    };
  }
}
