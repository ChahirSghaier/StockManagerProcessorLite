import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import {
  EnterpriseConfigService,
  EnterpriseModule,
  EnterpriseProfile,
  EnterpriseProfileKey,
} from '../../../core/services/enterprise-config.service';
import { TranslationService } from '../../../core/services/translation.service';
import { SmpTheme, ThemeService } from '../../../core/services/theme.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';

type PlatformDomain =
  | 'general'
  | 'profiles'
  | 'modules'
  | 'permissions'
  | 'sales'
  | 'stock'
  | 'numbering'
  | 'appearance'
  | 'integrations'
  | 'exchange'
  | 'system';

interface DomainLinkCard {
  titleKey: string;
  descKey: string;
  route: string;
}

@Component({
  selector: 'app-enterprise-config-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    TranslatePipe,
    SmpDocumentActionBarComponent,
    SmpButtonComponent,
    StatusBadgeComponent,
    ConfirmModalComponent,
  ],
  template: `
    <div class="platform-workspace">
      <app-smp-document-action-bar
        [label]="'workspaces.enterpriseConfig.eyebrow' | translate"
        [reference]="'workspaces.enterpriseConfig.platform_title' | translate"
        [statusLabel]="headerStatusLabel()"
        statusTone="primary"
        [hint]="'workspaces.enterpriseConfig.platform_hint' | translate"
        [ariaLabel]="'workspaces.enterpriseConfig.platform_title' | translate"
      >
        <a smpButton variant="secondary" size="sm" routerLink="/app/settings/company">
          {{ 'workspaces.enterpriseConfig.link_company' | translate }}
        </a>
        <a smpButton variant="primary" size="sm" routerLink="/app/products/universal">
          {{ 'workspaces.stock.nav.universalCatalog' | translate }}
        </a>
      </app-smp-document-action-bar>

      <div class="preview-memory-banner" *ngIf="isInMemoryPreview()" role="note">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        <span>{{ 'workspaces.enterpriseConfig.preview_memory_note' | translate }}</span>
      </div>

      <div class="ec-alert error" *ngIf="error() as err" role="alert">{{ err }}</div>
      <div class="ec-alert success" *ngIf="feedback() as msg" role="status">{{ msg }}</div>

      <div class="platform-layout">
        <!-- Left Domain Navigation -->
        <nav class="platform-nav smp-card" [attr.aria-label]="'workspaces.enterpriseConfig.platform_title' | translate">
          <div class="nav-group" *ngFor="let grp of navGroups">
            <span class="nav-group-label">{{ grp.labelKey | translate }}</span>
            <button
              *ngFor="let item of grp.items"
              type="button"
              class="nav-item"
              [class.active]="activeDomain() === item.key"
              (click)="activeDomain.set(item.key)"
            >
              <span>{{ item.labelKey | translate }}</span>
              <small *ngIf="item.key === 'profiles'" class="nav-count tabular">{{ config.activeProfiles().length }}</small>
              <small *ngIf="item.key === 'modules'" class="nav-count tabular">{{ enabledModulesCount() }}/{{ config.modules().length }}</small>
            </button>
          </div>
        </nav>

        <!-- Active Domain Content -->
        <main class="platform-main">
          <!-- 1. General -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'general'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">{{ 'workspaces.enterpriseConfig.dom_general' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.general_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.general_desc' | translate }}</p>
              </div>
            </header>

            <div class="ec-pillar-strip">
              <article class="pillar-card" *ngFor="let layer of config.layers(); let i = index">
                <b>{{ i + 1 }}</b>
                <div>
                  <strong>{{ layer.label }}</strong>
                  <span>{{ layer.description }}</span>
                </div>
              </article>
            </div>

            <div class="link-grid">
              <a class="domain-link-card" routerLink="/app/settings/company">
                <strong>{{ 'settings.company_title' | translate }}</strong>
                <span>{{ 'workspaces.enterpriseConfig.general_card_company' | translate }}</span>
              </a>
              <a class="domain-link-card" routerLink="/app/settings">
                <strong>{{ 'workspaces.enterpriseConfig.general_card_local_title' | translate }}</strong>
                <span>{{ 'workspaces.enterpriseConfig.general_card_local_desc' | translate }}</span>
              </a>
              <button type="button" class="domain-link-card btn-card" (click)="activeDomain.set('profiles')">
                <strong>{{ 'workspaces.enterpriseConfig.profiles_title' | translate }}</strong>
                <span>{{ config.activeProfiles().length }} {{ 'workspaces.enterpriseConfig.active' | translate }}</span>
              </button>
              <button type="button" class="domain-link-card btn-card" (click)="activeDomain.set('modules')">
                <strong>{{ 'workspaces.enterpriseConfig.modules_title' | translate }}</strong>
                <span>{{ enabledModulesCount() }} / {{ config.modules().length }} {{ 'workspaces.enterpriseConfig.active' | translate }}</span>
              </button>
            </div>
          </section>

          <!-- 2. Industry Profiles -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'profiles'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">01 · {{ 'workspaces.enterpriseConfig.pillar_profile' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.profiles_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.profiles_desc' | translate }}</p>
              </div>
              <button
                smpButton
                variant="primary"
                size="sm"
                type="button"
                [disabled]="saving() || !canManage()"
                (click)="confirmApplyRecommended()"
              >
                {{ 'workspaces.enterpriseConfig.apply_recommended' | translate }}
              </button>
            </header>

            <div class="ec-profiles-grid" *ngIf="config.profiles().length; else loadingConfig">
              <button
                *ngFor="let pr of config.profiles()"
                type="button"
                class="profile-card"
                [class.active]="pr.active"
                [disabled]="saving() || !canManage()"
                (click)="toggleProfile(pr)"
              >
                <div class="profile-top">
                  <strong>{{ profileLabel(pr.key) }}</strong>
                  <app-status-badge
                    [label]="(pr.active ? 'workspaces.enterpriseConfig.active' : 'workspaces.enterpriseConfig.inactive') | translate"
                    [tone]="pr.active ? 'primary' : 'secondary'"
                  />
                </div>
                <p>{{ pr.description }}</p>
                <div class="profile-mods">
                  <span *ngFor="let mk of pr.recommendedModules" class="mono">{{ mk }}</span>
                </div>
              </button>
            </div>
          </section>

          <!-- 3. Functional Modules -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'modules'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">02 · {{ 'workspaces.enterpriseConfig.pillar_module' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.modules_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.modules_desc' | translate }}</p>
              </div>
            </header>

            <div class="ec-module-groups" *ngIf="moduleGroups().length; else loadingConfig">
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
                        <span *ngIf="m.blockingActiveDependents.length" class="dep-warning">
                          {{ 'workspaces.enterpriseConfig.blocking_dependents' | translate }}: <b class="mono">{{ m.blockingActiveDependents.join(', ') }}</b>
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
                      [disabled]="saving() || m.coreLocked || !canManage() || (m.enabled && m.blockingActiveDependents.length > 0)"
                      (click)="requestToggleModule(m)"
                      [attr.aria-pressed]="m.enabled"
                    >
                      {{ (m.enabled ? 'workspaces.enterpriseConfig.active' : 'workspaces.enterpriseConfig.inactive') | translate }}
                    </button>
                  </article>
                </div>
              </div>
            </div>
          </section>

          <!-- 4. Users & Permissions -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'permissions'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">03 · {{ 'workspaces.enterpriseConfig.pillar_permission' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.permissions_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.permissions_desc' | translate }}</p>
              </div>
              <a smpButton variant="secondary" size="sm" routerLink="/app/users">
                {{ 'workspaces.enterpriseConfig.manage_users_btn' | translate }}
              </a>
            </header>

            <div class="perm-table" *ngIf="config.permissionsMatrix().length; else loadingConfig">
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

          <!-- 5. Sales & Billing -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'sales'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">{{ 'workspaces.enterpriseConfig.dom_sales' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.sales_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.sales_desc' | translate }}</p>
              </div>
            </header>
            <div class="link-grid">
              <a class="domain-link-card" *ngFor="let c of salesLinks" [routerLink]="c.route">
                <strong>{{ c.titleKey | translate }}</strong>
                <span>{{ c.descKey | translate }}</span>
              </a>
            </div>
          </section>

          <!-- 6. Stock -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'stock'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">{{ 'workspaces.enterpriseConfig.dom_stock' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.stock_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.stock_desc' | translate }}</p>
              </div>
            </header>
            <div class="link-grid">
              <a class="domain-link-card" *ngFor="let c of stockLinks" [routerLink]="c.route">
                <strong>{{ c.titleKey | translate }}</strong>
                <span>{{ c.descKey | translate }}</span>
              </a>
            </div>
          </section>

          <!-- 7. Document Numbering -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'numbering'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">{{ 'workspaces.enterpriseConfig.dom_numbering' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.numbering_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.numbering_desc' | translate }}</p>
              </div>
              <app-status-badge [label]="'workspaces.enterpriseConfig.readonly_badge' | translate" tone="secondary" />
            </header>
            <div class="info-callout">
              <strong>FAC-YYYY-XXXX</strong>
              <p>{{ 'workspaces.enterpriseConfig.numbering_info' | translate }}</p>
            </div>
          </section>

          <!-- 8. Appearance & Language -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'appearance'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">{{ 'workspaces.enterpriseConfig.dom_appearance' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.appearance_title' | translate }}</h2>
                <p>{{ 'settings.theme_desc' | translate }}</p>
              </div>
            </header>

            <div class="sub-block">
              <h3>{{ 'settings.theme_title' | translate }}</h3>
              <div class="choice-row">
                <button
                  *ngFor="let mode of themeModes"
                  type="button"
                  class="choice-btn"
                  [class.active]="theme.theme() === mode"
                  (click)="theme.setTheme(mode)"
                >
                  {{ 'settings.theme_mode_' + mode | translate }}
                </button>
              </div>
            </div>

            <div class="sub-block">
              <h3>{{ 'settings.company_language_label' | translate }}</h3>
              <div class="choice-row">
                <button
                  *ngFor="let lang of languages"
                  type="button"
                  class="choice-btn"
                  [class.active]="activeLang() === lang.code"
                  (click)="setLanguage(lang.code)"
                >
                  {{ lang.label }}
                </button>
              </div>
            </div>
          </section>

          <!-- 9. Integrations & Sage -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'integrations'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">{{ 'workspaces.enterpriseConfig.dom_integrations' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.integrations_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.integrations_desc' | translate }}</p>
              </div>
            </header>
            <div class="link-grid">
              <a class="domain-link-card" *ngFor="let c of integrationLinks" [routerLink]="c.route">
                <strong>{{ c.titleKey | translate }}</strong>
                <span>{{ c.descKey | translate }}</span>
              </a>
            </div>
          </section>

          <!-- 10. Import / Export -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'exchange'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">{{ 'workspaces.enterpriseConfig.dom_exchange' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.exchange_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.exchange_desc' | translate }}</p>
              </div>
            </header>
            <div class="link-grid">
              <a class="domain-link-card" *ngFor="let c of exchangeLinks" [routerLink]="c.route">
                <strong>{{ c.titleKey | translate }}</strong>
                <span>{{ c.descKey | translate }}</span>
              </a>
            </div>
          </section>

          <!-- 11. Backup & System -->
          <section class="smp-card ec-section" *ngIf="activeDomain() === 'system'">
            <header class="ec-section-head">
              <div>
                <span class="ec-kicker">{{ 'workspaces.enterpriseConfig.dom_system' | translate }}</span>
                <h2>{{ 'workspaces.enterpriseConfig.system_title' | translate }}</h2>
                <p>{{ 'workspaces.enterpriseConfig.system_desc' | translate }}</p>
              </div>
              <app-status-badge
                [label]="healthSnapshot()?.status || '—'"
                [tone]="healthSnapshot()?.status === 'UP' ? 'success' : 'secondary'"
              />
            </header>

            <div class="sys-stats" *ngIf="healthSnapshot() as h">
              <div><span>{{ 'workspaces.enterpriseConfig.sys_db' | translate }}</span><strong class="mono">{{ h.dbStatus }}</strong></div>
              <div><span>{{ 'workspaces.enterpriseConfig.sys_runtime' | translate }}</span><strong class="mono">{{ h.jvmVersion }}</strong></div>
              <div><span>{{ 'workspaces.enterpriseConfig.sys_uptime' | translate }}</span><strong class="tabular">{{ h.uptimeSeconds }}s</strong></div>
            </div>

            <div class="link-grid">
              <a class="domain-link-card" *ngFor="let c of systemLinks" [routerLink]="c.route">
                <strong>{{ c.titleKey | translate }}</strong>
                <span>{{ c.descKey | translate }}</span>
              </a>
            </div>
          </section>

          <ng-template #loadingConfig>
            <p class="loading-note">{{ 'workspaces.enterpriseConfig.loading' | translate }}</p>
          </ng-template>
        </main>
      </div>

      <app-confirm-modal
        [isOpen]="confirmModal().isOpen"
        [title]="confirmModal().title"
        [message]="confirmModal().message"
        [tone]="confirmModal().tone"
        (confirm)="onConfirmAction()"
        (cancel)="closeConfirmModal()"
      />
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .platform-workspace { display: grid; gap: 12px; min-width: 0; }

    .preview-memory-banner {
      display: flex; align-items: center; gap: 8px; padding: 8px 12px;
      border: 1px solid color-mix(in srgb, var(--smp-info, #2563eb) 28%, var(--smp-border));
      border-radius: 8px; background: color-mix(in srgb, var(--smp-info, #2563eb) 8%, var(--smp-surface));
      color: var(--smp-text-secondary); font-size: .76rem; font-weight: 600;
    }
    .preview-memory-banner svg { flex-shrink: 0; color: var(--smp-info, #2563eb); }

    .ec-alert { padding: 9px 12px; border-radius: 8px; font-size: .8rem; font-weight: 650; border: 1px solid transparent; }
    .ec-alert.error { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: color-mix(in srgb, var(--smp-danger) 30%, transparent); }
    .ec-alert.success { background: var(--smp-success-soft); color: var(--smp-success); border-color: color-mix(in srgb, var(--smp-success) 30%, transparent); }

    .platform-layout {
      display: grid;
      grid-template-columns: 240px minmax(0, 1fr);
      gap: 14px;
      align-items: start;
      min-width: 0;
    }

    .platform-nav {
      position: sticky; inset-block-start: 10px;
      padding: 10px; display: grid; gap: 12px;
    }
    .nav-group { display: grid; gap: 2px; }
    .nav-group-label {
      font-size: .64rem; font-weight: 800; text-transform: uppercase;
      letter-spacing: .05em; color: var(--smp-muted); padding: 2px 8px 4px;
    }
    .nav-item {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      text-align: start; padding: 7px 10px; border: 1px solid transparent;
      border-radius: 7px; background: transparent; color: var(--smp-text);
      font: inherit; font-size: .8rem; font-weight: 600; cursor: pointer;
    }
    .nav-item:hover { background: var(--smp-surface-soft); }
    .nav-item.active {
      background: var(--smp-primary-soft);
      border-color: color-mix(in srgb, var(--smp-primary) 28%, transparent);
      color: var(--smp-primary); font-weight: 700;
    }
    .nav-count {
      font-size: .66rem; font-weight: 700; padding: 1px 6px; border-radius: 999px;
      background: var(--smp-surface-soft); color: var(--smp-muted);
    }
    .nav-item.active .nav-count { background: var(--smp-primary); color: #fff; }

    .platform-main { min-width: 0; }
    .ec-section { padding: 18px; display: grid; gap: 16px; min-width: 0; }
    .ec-section-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--smp-border-soft); }
    .ec-kicker { font-size: .68rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: var(--smp-primary); }
    .ec-section-head h2 { margin: 2px 0 3px; font-size: 1.05rem; font-weight: 800; color: var(--smp-text); }
    .ec-section-head p { margin: 0; font-size: .8rem; color: var(--smp-muted); line-height: 1.4; }

    .ec-pillar-strip { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .pillar-card {
      display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 10px; align-items: start;
      padding: 12px; border-radius: 8px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border-soft);
    }
    .pillar-card b { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 6px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .78rem; }
    .pillar-card strong { display: block; font-size: .84rem; color: var(--smp-text); }
    .pillar-card span { display: block; font-size: .74rem; color: var(--smp-muted); margin-top: 2px; line-height: 1.35; }

    .ec-profiles-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .profile-card {
      text-align: start; padding: 14px; border-radius: 9px;
      border: 1px solid var(--smp-border); background: var(--smp-surface-soft);
      display: grid; gap: 8px; cursor: pointer;
    }
    .profile-card:hover:not(:disabled) { border-color: var(--smp-border-strong); }
    .profile-card.active { background: var(--smp-primary-soft); border-color: var(--smp-primary); }
    .profile-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .profile-top strong { font-size: .92rem; font-weight: 800; color: var(--smp-text); }
    .profile-card p { margin: 0; font-size: .76rem; color: var(--smp-text-secondary); line-height: 1.4; }
    .profile-mods { display: flex; flex-wrap: wrap; gap: 4px; }
    .profile-mods span { padding: 2px 6px; border-radius: 4px; font-size: .62rem; font-weight: 700; background: var(--smp-surface); color: var(--smp-muted); border: 1px solid var(--smp-border-soft); }

    .ec-module-groups { display: grid; gap: 14px; }
    .module-group h3 { margin: 0 0 8px; font-size: .74rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: var(--smp-muted); }
    .module-list { display: grid; gap: 7px; }
    .module-row {
      display: flex; align-items: center; justify-content: space-between; gap: 14px;
      padding: 12px 14px; border-radius: 8px;
      border: 1px solid var(--smp-border-soft); background: var(--smp-surface-soft);
    }
    .module-row.disabled { opacity: .82; }
    .module-info { min-width: 0; display: grid; gap: 3px; }
    .module-title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
    .module-title-row strong { font-size: .86rem; color: var(--smp-text); }
    .mod-key { font-size: .66rem; color: var(--smp-muted); }
    .mod-lock { padding: 1px 6px; border-radius: 4px; font-size: .64rem; font-weight: 700; background: var(--smp-surface); border: 1px solid var(--smp-border); color: var(--smp-text-secondary); }
    .module-info p { margin: 0; font-size: .76rem; color: var(--smp-text-secondary); }
    .module-meta { display: flex; flex-wrap: wrap; gap: 10px 14px; font-size: .7rem; color: var(--smp-muted); }
    .dep-warning { color: var(--smp-warning-deep, #b45309); }

    .toggle-btn {
      flex: 0 0 auto; min-width: 82px; height: 32px; padding: 0 12px;
      border-radius: 7px; border: 1px solid var(--smp-border-strong);
      background: var(--smp-surface); color: var(--smp-muted); font-size: .74rem; font-weight: 700; cursor: pointer;
    }
    .toggle-btn.on { background: var(--smp-success-soft); border-color: color-mix(in srgb, var(--smp-success) 35%, transparent); color: var(--smp-success); }
    .toggle-btn:disabled { opacity: .52; cursor: not-allowed; }

    .perm-table { border: 1px solid var(--smp-border-soft); border-radius: 8px; overflow-x: auto; }
    .perm-row {
      display: grid; grid-template-columns: minmax(180px, 1.5fr) minmax(150px, 1fr) 76px 76px;
      gap: 10px; align-items: center; padding: 9px 12px; min-width: 480px;
      border-bottom: 1px solid var(--smp-border-soft); font-size: .8rem;
    }
    .perm-row:last-child { border-bottom: 0; }
    .perm-row.head { background: var(--smp-surface-soft); font-size: .68rem; font-weight: 800; text-transform: uppercase; color: var(--smp-muted); }
    .perm-key { font-size: .72rem; color: var(--smp-muted); }
    .perm-check { font-weight: 800; color: var(--smp-muted); text-align: center; }
    .perm-check.ok { color: var(--smp-success); }

    .link-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .domain-link-card {
      text-decoration: none; text-align: start; color: inherit;
      padding: 14px; border-radius: 9px; border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft); display: grid; gap: 4px;
      transition: border-color .14s ease, background .14s ease;
    }
    .domain-link-card:hover { border-color: var(--smp-primary); background: var(--smp-primary-soft); }
    .domain-link-card strong { font-size: .86rem; color: var(--smp-text); }
    .domain-link-card span { font-size: .75rem; color: var(--smp-muted); line-height: 1.4; }
    .btn-card { cursor: pointer; font: inherit; }

    .info-callout {
      padding: 14px; border-radius: 8px; background: var(--smp-surface-soft);
      border: 1px solid var(--smp-border); display: grid; gap: 6px;
    }
    .info-callout strong { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .96rem; color: var(--smp-primary); }
    .info-callout p { margin: 0; font-size: .78rem; color: var(--smp-text-secondary); line-height: 1.45; }

    .sub-block { display: grid; gap: 8px; }
    .sub-block h3 { margin: 0; font-size: .84rem; font-weight: 700; color: var(--smp-text); }
    .choice-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .choice-btn {
      padding: 10px 12px; border-radius: 8px; border: 1px solid var(--smp-border-strong);
      background: var(--smp-surface-soft); color: var(--smp-text); font: inherit;
      font-size: .82rem; font-weight: 700; cursor: pointer;
    }
    .choice-btn.active { background: var(--smp-primary); border-color: var(--smp-primary); color: #fff; }

    .sys-stats {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;
      padding: 12px; border-radius: 8px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border-soft);
    }
    .sys-stats > div { display: grid; gap: 2px; min-width: 0; }
    .sys-stats span { font-size: .68rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; }
    .sys-stats strong { font-size: .82rem; color: var(--smp-text); overflow-wrap: anywhere; }

    .loading-note { margin: 0; font-size: .82rem; color: var(--smp-muted); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .tabular { font-variant-numeric: tabular-nums; }

    @media (max-width: 960px) {
      .platform-layout { grid-template-columns: 1fr; }
      .platform-nav { position: static; display: flex; overflow-x: auto; gap: 8px; padding: 8px; }
      .nav-group { display: flex; gap: 4px; flex: 0 0 auto; }
      .nav-group-label { display: none; }
      .nav-item { white-space: nowrap; flex: 0 0 auto; }
      .ec-pillar-strip, .ec-profiles-grid, .link-grid, .sys-stats, .choice-row { grid-template-columns: 1fr; }
      .module-row { flex-direction: column; align-items: flex-start; }
    }
  `],
})
export class EnterpriseConfigPage implements OnInit {
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(ApiUrlService);
  private readonly destroyRef = inject(DestroyRef);
  readonly config = inject(EnterpriseConfigService);
  readonly theme = inject(ThemeService);
  readonly translation = inject(TranslationService);

  readonly activeLang = signal<'fr' | 'en' | 'ar'>(this.translation.getCurrentLanguage());
  readonly activeDomain = signal<PlatformDomain>('general');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);
  readonly isInMemoryPreview = signal(false);
  readonly healthSnapshot = signal<{ status: string; dbStatus: string; jvmVersion: string; uptimeSeconds: number } | null>(null);

  readonly themeModes: SmpTheme[] = ['system', 'light', 'dark'];
  readonly languages = [
    { code: 'fr' as const, label: 'Français' },
    { code: 'en' as const, label: 'English' },
    { code: 'ar' as const, label: 'العربية' },
  ];

  readonly navGroups: Array<{ labelKey: string; items: Array<{ key: PlatformDomain; labelKey: string }> }> = [
    {
      labelKey: 'workspaces.enterpriseConfig.grp_core',
      items: [
        { key: 'general', labelKey: 'workspaces.enterpriseConfig.dom_general' },
        { key: 'profiles', labelKey: 'workspaces.enterpriseConfig.dom_profiles' },
        { key: 'modules', labelKey: 'workspaces.enterpriseConfig.dom_modules' },
        { key: 'permissions', labelKey: 'workspaces.enterpriseConfig.dom_permissions' },
      ],
    },
    {
      labelKey: 'workspaces.enterpriseConfig.grp_operations',
      items: [
        { key: 'sales', labelKey: 'workspaces.enterpriseConfig.dom_sales' },
        { key: 'stock', labelKey: 'workspaces.enterpriseConfig.dom_stock' },
        { key: 'numbering', labelKey: 'workspaces.enterpriseConfig.dom_numbering' },
        { key: 'appearance', labelKey: 'workspaces.enterpriseConfig.dom_appearance' },
      ],
    },
    {
      labelKey: 'workspaces.enterpriseConfig.grp_data',
      items: [
        { key: 'integrations', labelKey: 'workspaces.enterpriseConfig.dom_integrations' },
        { key: 'exchange', labelKey: 'workspaces.enterpriseConfig.dom_exchange' },
        { key: 'system', labelKey: 'workspaces.enterpriseConfig.dom_system' },
      ],
    },
  ];

  readonly salesLinks: DomainLinkCard[] = [
    { titleKey: 'workspaces.enterpriseConfig.lnk_services_t', descKey: 'workspaces.enterpriseConfig.lnk_services_d', route: '/app/admin/services' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_promos_t', descKey: 'workspaces.enterpriseConfig.lnk_promos_d', route: '/app/admin/promotions' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_stamp_t', descKey: 'workspaces.enterpriseConfig.lnk_stamp_d', route: '/app/settings/stamp' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_printer_t', descKey: 'workspaces.enterpriseConfig.lnk_printer_d', route: '/app/settings/printer' },
  ];

  readonly stockLinks: DomainLinkCard[] = [
    { titleKey: 'workspaces.enterpriseConfig.lnk_catalog_t', descKey: 'workspaces.enterpriseConfig.lnk_catalog_d', route: '/app/products/universal' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_stock_t', descKey: 'workspaces.enterpriseConfig.lnk_stock_d', route: '/app/stock' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_consistency_t', descKey: 'workspaces.enterpriseConfig.lnk_consistency_d', route: '/app/admin/stock/consistency' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_stockinfo_t', descKey: 'workspaces.enterpriseConfig.lnk_stockinfo_d', route: '/app/stock-info' },
  ];

  readonly integrationLinks: DomainLinkCard[] = [
    { titleKey: 'workspaces.enterpriseConfig.lnk_sage_t', descKey: 'workspaces.enterpriseConfig.lnk_sage_d', route: '/app/data-exchange/sage' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_scanner_t', descKey: 'workspaces.enterpriseConfig.lnk_scanner_d', route: '/app/settings/scanner' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_printer_t', descKey: 'workspaces.enterpriseConfig.lnk_printer_d', route: '/app/settings/printer' },
  ];

  readonly exchangeLinks: DomainLinkCard[] = [
    { titleKey: 'workspaces.enterpriseConfig.lnk_import_t', descKey: 'workspaces.enterpriseConfig.lnk_import_d', route: '/app/data-exchange/import' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_export_t', descKey: 'workspaces.enterpriseConfig.lnk_export_d', route: '/app/data-exchange/export' },
  ];

  readonly systemLinks: DomainLinkCard[] = [
    { titleKey: 'workspaces.enterpriseConfig.lnk_backups_t', descKey: 'workspaces.enterpriseConfig.lnk_backups_d', route: '/app/data-exchange/backups' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_database_t', descKey: 'workspaces.enterpriseConfig.lnk_database_d', route: '/app/data-exchange/database' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_health_t', descKey: 'workspaces.enterpriseConfig.lnk_health_d', route: '/app/admin/health' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_sys_t', descKey: 'workspaces.enterpriseConfig.lnk_sys_d', route: '/app/settings/system' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_diag_t', descKey: 'workspaces.enterpriseConfig.lnk_diag_d', route: '/app/admin/diagnostic' },
    { titleKey: 'workspaces.enterpriseConfig.lnk_offline_t', descKey: 'workspaces.enterpriseConfig.lnk_offline_d', route: '/app/admin/offline-settings' },
  ];

  readonly confirmModal = signal<{ isOpen: boolean; title: string; message: string; tone: 'warning' | 'info' }>({
    isOpen: false,
    title: '',
    message: '',
    tone: 'warning',
  });
  private pendingAction: (() => void) | null = null;

  readonly enabledModulesCount = computed(() => this.config.modules().filter((m) => m.enabled).length);
  readonly canManage = computed(() => this.config.hasPermission('config.manage'));

  readonly headerStatusLabel = computed(() => {
    const p = this.config.activeProfiles().length;
    const m = this.enabledModulesCount();
    return `${p} · ${m}/${this.config.modules().length}`;
  });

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
    this.http.get<{ status: string; dbStatus: string; jvmVersion: string; uptimeSeconds: number }>(
      this.apiUrl.url('/system/health'),
    ).pipe(
      catchError(() => of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((health) => {
      if (health) {
        this.healthSnapshot.set(health);
        if (health.dbStatus === 'IN_MEMORY_STUB') {
          this.isInMemoryPreview.set(true);
        }
      }
    });
  }

  toggleProfile(pr: EnterpriseProfile): void {
    const active = this.config.profiles()
      .filter((p) => (p.key === pr.key ? !pr.active : p.active))
      .map((p) => p.key);
    this.persistProfiles(active, false);
  }

  confirmApplyRecommended(): void {
    this.pendingAction = () => {
      const active = this.config.activeProfiles().map((p) => p.key);
      this.persistProfiles(active, true);
    };
    this.confirmModal.set({
      isOpen: true,
      title: this.translate.instant('workspaces.enterpriseConfig.apply_recommended'),
      message: this.translate.instant('workspaces.enterpriseConfig.confirm_recommended_msg'),
      tone: 'info',
    });
  }

  requestToggleModule(mod: EnterpriseModule): void {
    if (mod.enabled) {
      this.pendingAction = () => this.executeToggleModule(mod);
      this.confirmModal.set({
        isOpen: true,
        title: mod.label,
        message: this.translate.instant('workspaces.enterpriseConfig.confirm_disable_module_msg', { name: mod.label }),
        tone: 'warning',
      });
      return;
    }
    this.executeToggleModule(mod);
  }

  onConfirmAction(): void {
    const fn = this.pendingAction;
    this.closeConfirmModal();
    if (fn) fn();
  }

  closeConfirmModal(): void {
    this.pendingAction = null;
    this.confirmModal.set({ isOpen: false, title: '', message: '', tone: 'warning' });
  }

  setLanguage(code: 'fr' | 'en' | 'ar'): void {
    this.translation.setLanguage(code);
    this.activeLang.set(code);
  }

  profileLabel(key: EnterpriseProfileKey): string {
    return this.translate.instant(`workspaces.enterpriseConfig.profile_${key.toLowerCase()}`);
  }

  private executeToggleModule(mod: EnterpriseModule): void {
    this.clear();
    this.saving.set(true);
    this.config.toggleModule(mod.key, !mod.enabled).subscribe({
      next: () => {
        const msg = this.translate.instant('workspaces.enterpriseConfig.updated_ok');
        this.feedback.set(msg);
        this.toast.success(msg);
        this.saving.set(false);
      },
      error: (err) => {
        const msg = err?.status === 501
          ? this.translate.instant('workspaces.enterpriseConfig.save_unavailable_501')
          : (err?.error?.error ?? err?.error?.message ?? this.translate.instant('common.error'));
        this.error.set(msg);
        this.saving.set(false);
      },
    });
  }

  private persistProfiles(activeKeys: EnterpriseProfileKey[], applyRecommended: boolean): void {
    this.clear();
    this.saving.set(true);
    this.config.saveProfiles(activeKeys, applyRecommended).subscribe({
      next: () => {
        const msg = this.translate.instant('workspaces.enterpriseConfig.updated_ok');
        this.feedback.set(msg);
        this.toast.success(msg);
        this.saving.set(false);
      },
      error: (err) => {
        const msg = err?.status === 501
          ? this.translate.instant('workspaces.enterpriseConfig.save_unavailable_501')
          : (err?.error?.error ?? err?.error?.message ?? this.translate.instant('common.error'));
        this.error.set(msg);
        this.saving.set(false);
      },
    });
  }

  private clear(): void {
    this.error.set(null);
    this.feedback.set(null);
  }
}
