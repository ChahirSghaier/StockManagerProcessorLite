import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  EnterpriseConfigService,
  EnterpriseModule,
  EnterpriseProfile,
  EnterpriseProfileKey,
} from '../../../core/services/enterprise-config.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';

@Component({
  selector: 'app-enterprise-config-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, PageHeaderComponent],
  template: `
    <app-page-header
      [eyebrow]="'workspaces.enterpriseConfig.eyebrow' | translate"
      [title]="'workspaces.enterpriseConfig.title' | translate"
      [description]="'workspaces.enterpriseConfig.desc' | translate"
    >
      <a class="smp-action-primary" routerLink="/app/products/universal">
        {{ 'workspaces.stock.nav.universalCatalog' | translate }}
      </a>
    </app-page-header>

    <div class="ec-alert error" *ngIf="error() as err">{{ err }}</div>
    <div class="ec-alert success" *ngIf="feedback() as msg">{{ msg }}</div>

    <!-- 4-Layer Architecture Overview -->
    <section class="ec-layers" aria-label="Architecture">
      <article class="ec-layer" *ngFor="let layer of config.layers(); let i = index">
        <b>{{ i + 1 }}</b>
        <div>
          <strong>{{ layer.label }}</strong>
          <span>{{ layer.description }}</span>
        </div>
      </article>
    </section>

    <!-- Pillar 1: Industry Profiles (Multi-select, Non-Exclusive) -->
    <section class="ec-section">
      <header class="ec-section-head">
        <div>
          <span class="ec-kicker">01 · {{ 'workspaces.enterpriseConfig.pillar_profile' | translate }}</span>
          <h2>{{ 'workspaces.enterpriseConfig.profiles_title' | translate }}</h2>
          <p>{{ 'workspaces.enterpriseConfig.profiles_desc' | translate }}</p>
        </div>
        <button
          type="button"
          class="btn-primary-sm"
          [disabled]="saving() || !config.hasPermission('config.manage')"
          (click)="applyRecommended()"
        >
          {{ 'workspaces.enterpriseConfig.apply_recommended' | translate }}
        </button>
      </header>

      <div class="ec-profiles-grid">
        <button
          *ngFor="let pr of config.profiles()"
          type="button"
          class="profile-card"
          [class.active]="pr.active"
          [disabled]="saving() || !config.hasPermission('config.manage')"
          (click)="toggleProfile(pr)"
        >
          <div class="profile-top">
            <strong>{{ profileLabel(pr.key) }}</strong>
            <span class="profile-state">{{ pr.active ? ('workspaces.enterpriseConfig.active' | translate) : ('workspaces.enterpriseConfig.inactive' | translate) }}</span>
          </div>
          <p>{{ pr.description }}</p>
          <div class="profile-mods">
            <span *ngFor="let mk of pr.recommendedModules">{{ mk }}</span>
          </div>
        </button>
      </div>
    </section>

    <!-- Pillar 2: Functional Modules with Explicit Dependencies & Data Preservation -->
    <section class="ec-section">
      <header class="ec-section-head">
        <div>
          <span class="ec-kicker">02 · {{ 'workspaces.enterpriseConfig.pillar_module' | translate }}</span>
          <h2>{{ 'workspaces.enterpriseConfig.modules_title' | translate }}</h2>
          <p>{{ 'workspaces.enterpriseConfig.modules_desc' | translate }}</p>
        </div>
      </header>

      <div class="ec-module-groups">
        <div class="module-group" *ngFor="let grp of moduleGroups()">
          <h3>{{ grp.title }}</h3>
          <div class="module-list">
            <article class="module-row" *ngFor="let m of grp.items" [class.disabled]="!m.enabled">
              <div class="module-info">
                <div class="module-title-row">
                  <strong>{{ m.label }}</strong>
                  <span class="mod-key mono">{{ m.key }}</span>
                  <span class="mod-lock" *ngIf="m.coreLocked">{{ 'workspaces.enterpriseConfig.core_required' | translate }}</span>
                </div>
                <p>{{ m.description }}</p>
                <div class="module-meta">
                  <span *ngIf="m.dependsOn.length">
                    {{ 'workspaces.enterpriseConfig.depends_on' | translate }}: <b class="mono">{{ m.dependsOn.join(', ') }}</b>
                  </span>
                  <span *ngIf="m.preservedRecordCount > 0">
                    {{ m.preservedRecordCount }} {{ 'workspaces.enterpriseConfig.records_preserved' | translate }}
                  </span>
                </div>
              </div>

              <button
                type="button"
                class="toggle-btn"
                [class.on]="m.enabled"
                [disabled]="saving() || m.coreLocked || !config.hasPermission('config.manage')"
                (click)="toggleModule(m)"
                [attr.aria-pressed]="m.enabled"
              >
                {{ m.enabled ? ('workspaces.enterpriseConfig.active' | translate) : ('workspaces.enterpriseConfig.inactive' | translate) }}
              </button>
            </article>
          </div>
        </div>
      </div>
    </section>

    <!-- Pillar 3: Permissions Matrix (Independent of Profile & Module) -->
    <section class="ec-section">
      <header class="ec-section-head">
        <div>
          <span class="ec-kicker">03 · {{ 'workspaces.enterpriseConfig.pillar_permission' | translate }}</span>
          <h2>{{ 'workspaces.enterpriseConfig.permissions_title' | translate }}</h2>
          <p>{{ 'workspaces.enterpriseConfig.permissions_desc' | translate }}</p>
        </div>
      </header>

      <div class="perm-table">
        <div class="perm-row head">
          <span>{{ 'workspaces.enterpriseConfig.col_permission' | translate }}</span>
          <span>Key</span>
          <span>ADMIN</span>
          <span>AGENT</span>
        </div>
        <div class="perm-row" *ngFor="let p of config.permissionsMatrix()">
          <strong>{{ p.label }}</strong>
          <span class="mono perm-key">{{ p.key }}</span>
          <span class="perm-check" [class.ok]="p.roles.includes('ADMIN')">{{ p.roles.includes('ADMIN') ? '✓' : '—' }}</span>
          <span class="perm-check" [class.ok]="p.roles.includes('AGENT')">{{ p.roles.includes('AGENT') ? '✓' : '—' }}</span>
        </div>
      </div>
    </section>
  `,
  styles: [`
    :host { display: grid; gap: 16px; }
    .ec-alert { padding: 9px 12px; border-radius: var(--smp-radius-sm); font-size: .8rem; font-weight: 650; border: 1px solid transparent; }
    .ec-alert.error { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: var(--smp-danger-border); }
    .ec-alert.success { background: var(--smp-success-soft); color: var(--smp-success); border-color: var(--smp-success-border); }

    .ec-layers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .ec-layer {
      display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 10px; align-items: start;
      padding: 12px; border-radius: var(--smp-radius-md); background: var(--smp-surface);
      border: 1px solid var(--smp-border); box-shadow: var(--smp-shadow-sm);
    }
    .ec-layer b { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 7px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .78rem; }
    .ec-layer strong { display: block; font-size: .84rem; font-weight: 750; color: var(--smp-text); }
    .ec-layer span { font-size: .72rem; color: var(--smp-muted); line-height: 1.35; display: block; margin-top: 2px; }

    .ec-section {
      padding: 16px 18px; border-radius: var(--smp-radius-md); background: var(--smp-surface);
      border: 1px solid var(--smp-border); box-shadow: var(--smp-shadow-sm); display: grid; gap: 14px;
    }
    .ec-section-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; }
    .ec-kicker { font-size: .68rem; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; color: var(--smp-primary); }
    .ec-section-head h2 { margin: 2px 0; font-size: 1.05rem; font-weight: 750; color: var(--smp-text); }
    .ec-section-head p { margin: 0; font-size: .8rem; color: var(--smp-muted); }

    .ec-profiles-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .profile-card {
      text-align: start; padding: 13px; border-radius: var(--smp-radius-md);
      border: 1px solid var(--smp-border); background: var(--smp-surface-soft);
      display: grid; gap: 8px; cursor: pointer; transition: all var(--smp-transition-fast);
    }
    .profile-card:hover { border-color: var(--smp-border-strong); }
    .profile-card.active { background: var(--smp-primary-soft); border-color: var(--smp-primary); }
    .profile-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .profile-top strong { font-size: .9rem; font-weight: 750; color: var(--smp-text); }
    .profile-state { padding: 2px 7px; border-radius: 999px; font-size: .66rem; font-weight: 750; background: var(--smp-muted-soft); color: var(--smp-muted); }
    .profile-card.active .profile-state { background: var(--smp-primary); color: #fff; }
    .profile-card p { margin: 0; font-size: .75rem; color: var(--smp-text-secondary); line-height: 1.38; }
    .profile-mods { display: flex; flex-wrap: wrap; gap: 4px; }
    .profile-mods span { padding: 2px 5px; border-radius: 4px; font-size: .6rem; font-weight: 700; background: var(--smp-surface); color: var(--smp-muted); border: 1px solid var(--smp-border-soft); }

    .ec-module-groups { display: grid; gap: 14px; }
    .module-group h3 { margin: 0 0 8px; font-size: .76rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: var(--smp-muted); }
    .module-list { display: grid; gap: 7px; }
    .module-row {
      display: flex; align-items: center; justify-content: space-between; gap: 14px;
      padding: 11px 13px; border-radius: var(--smp-radius-sm);
      border: 1px solid var(--smp-border-soft); background: var(--smp-surface-soft);
    }
    .module-row.disabled { opacity: .78; }
    .module-info { min-width: 0; display: grid; gap: 3px; }
    .module-title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
    .module-title-row strong { font-size: .86rem; color: var(--smp-text); }
    .mod-key { font-size: .66rem; color: var(--smp-muted); }
    .mod-lock { padding: 1px 6px; border-radius: 4px; font-size: .64rem; font-weight: 750; background: var(--smp-muted-soft); color: var(--smp-text-secondary); }
    .module-info p { margin: 0; font-size: .76rem; color: var(--smp-text-secondary); }
    .module-meta { display: flex; flex-wrap: wrap; gap: 12px; font-size: .7rem; color: var(--smp-muted); }

    .toggle-btn {
      flex: 0 0 auto; min-width: 82px; height: 30px; padding: 0 12px;
      border-radius: var(--smp-radius-xs); border: 1px solid var(--smp-border);
      background: var(--smp-surface); color: var(--smp-muted); font-size: .74rem; font-weight: 750; cursor: pointer;
    }
    .toggle-btn.on { background: var(--smp-success-soft); border-color: var(--smp-success-border); color: var(--smp-success); }
    .toggle-btn:disabled { opacity: .55; cursor: not-allowed; }

    .perm-table { border: 1px solid var(--smp-border-soft); border-radius: var(--smp-radius-sm); overflow: hidden; }
    .perm-row {
      display: grid; grid-template-columns: minmax(180px, 1.5fr) minmax(150px, 1fr) 80px 80px;
      gap: 10px; align-items: center; padding: 9px 12px; border-bottom: 1px solid var(--smp-border-soft); font-size: .8rem;
    }
    .perm-row:last-child { border-bottom: none; }
    .perm-row.head { background: var(--smp-surface-soft); font-size: .68rem; font-weight: 800; text-transform: uppercase; color: var(--smp-muted); }
    .perm-key { font-size: .72rem; color: var(--smp-muted); }
    .perm-check { font-weight: 800; color: var(--smp-muted); text-align: center; }
    .perm-check.ok { color: var(--smp-success); }

    .btn-primary-sm { height: 32px; padding: 0 13px; border: 1px solid var(--smp-primary); border-radius: var(--smp-radius-xs); background: var(--smp-primary); color: #fff; font-size: .76rem; font-weight: 700; cursor: pointer; }
    .btn-primary-sm:disabled { opacity: .5; cursor: not-allowed; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }

    @media (max-width: 1120px) {
      .ec-layers, .ec-profiles-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 680px) {
      .ec-layers, .ec-profiles-grid { grid-template-columns: 1fr; }
      .module-row { flex-direction: column; align-items: flex-start; }
      .perm-row { grid-template-columns: 1fr auto auto; }
      .perm-key, .perm-row.head > span:nth-child(2) { display: none; }
    }
  `],
})
export class EnterpriseConfigPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly config = inject(EnterpriseConfigService);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);

  readonly moduleGroups = computed(() => {
    const mods = this.config.modules();
    return [
      { title: 'Core Business', items: mods.filter((m) => m.layer === 'CORE') },
      { title: 'Business Modules', items: mods.filter((m) => m.layer === 'BUSINESS') },
      { title: 'Industry Extensions', items: mods.filter((m) => m.layer === 'EXTENSION') },
    ].filter((g) => g.items.length > 0);
  });

  ngOnInit(): void {
    this.config.ensureLoaded(true);
  }

  toggleProfile(pr: EnterpriseProfile): void {
    const active = this.config.profiles()
      .filter((p) => (p.key === pr.key ? !pr.active : p.active))
      .map((p) => p.key);
    this.persistProfiles(active, false);
  }

  applyRecommended(): void {
    const active = this.config.activeProfiles().map((p) => p.key);
    this.persistProfiles(active, true);
  }

  toggleModule(mod: EnterpriseModule): void {
    this.clear();
    this.saving.set(true);
    this.config.toggleModule(mod.key, !mod.enabled).subscribe({
      next: () => {
        this.feedback.set(this.translate.instant('workspaces.enterpriseConfig.updated_ok'));
        this.saving.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error ?? this.translate.instant('common.error'));
        this.saving.set(false);
      },
    });
  }

  profileLabel(key: EnterpriseProfileKey): string {
    return this.translate.instant(`workspaces.enterpriseConfig.profile_${key.toLowerCase()}`);
  }

  private persistProfiles(activeKeys: EnterpriseProfileKey[], applyRecommended: boolean): void {
    this.clear();
    this.saving.set(true);
    this.config.saveProfiles(activeKeys, applyRecommended).subscribe({
      next: () => {
        this.feedback.set(this.translate.instant('workspaces.enterpriseConfig.updated_ok'));
        this.saving.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error ?? this.translate.instant('common.error'));
        this.saving.set(false);
      },
    });
  }

  private clear(): void {
    this.error.set(null);
    this.feedback.set(null);
  }
}
