import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { SetupRepository } from '../../../core/repositories/setup.repository';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { DigitalStampService } from '../../../core/services/digital-stamp/digital-stamp.service';
import { ToastService } from '../../../core/services/toast.service';
import { COUNTRY_CURRENCY_MAP, CURRENCIES, getCurrency } from '../../../core/config/geo-currency.registry';
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { SmpNumberInputComponent } from '../../../shared/ui/smp-number-input.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';
import { DigitalStampConfigComponent } from '../components/digital-stamp-config.component';

type CompanySection = 'identity' | 'contact' | 'commercial' | 'legal' | 'documents';

interface CompanyFormModel {
  companyName: string;
  storeName: string;
  address: string;
  phone: string;
  email: string;
  country: string;
  currency: string | null;
  language: string;
  vatRate: number;
}

const LANGUAGES = ['fr', 'en', 'ar'];
const COUNTRY_CODES = Object.keys(COUNTRY_CURRENCY_MAP).sort();

@Component({
  selector: 'app-company-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    SmpDocumentActionBarComponent,
    SmpFieldComponent,
    SmpNumberInputComponent,
    SmpButtonComponent,
    StatusBadgeComponent,
    DigitalStampConfigComponent,
  ],
  template: `
    <div class="company-workspace">
      <app-smp-document-action-bar
        [label]="'settings.company_pill' | translate"
        [reference]="model.companyName || ('settings.company_title' | translate)"
        [statusLabel]="(isDirty() ? 'settings.company_workspace.status_unsaved' : 'settings.company_workspace.status_saved') | translate"
        [statusTone]="isDirty() ? 'warning' : 'success'"
        [hint]="'settings.company_workspace.bar_hint' | translate"
        [ariaLabel]="'settings.company_title' | translate"
      >
        <a smpButton variant="ghost" size="sm" routerLink="/app/entreprise/configuration">
          {{ 'settings.company_workspace.link_platform' | translate }}
        </a>
        <a smpButton variant="secondary" size="sm" routerLink="/app/settings">
          {{ 'common.back' | translate }}
        </a>
      </app-smp-document-action-bar>

      <div class="preview-memory-banner" *ngIf="isInMemoryPreview()" role="note">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        <span>{{ 'settings.company_workspace.preview_memory_note' | translate }}</span>
      </div>

      <div class="company-alert error" *ngIf="errorMessage() as err" role="alert">{{ err }}</div>
      <div class="company-alert success" *ngIf="saveSuccess()" role="status">{{ 'settings.company_save_success' | translate }}</div>

      <div class="company-layout">
        <!-- Left section navigation -->
        <nav class="company-nav smp-card" [attr.aria-label]="'settings.company_title' | translate">
          <span class="nav-kicker">{{ 'settings.company_workspace.nav_title' | translate }}</span>
          <button
            *ngFor="let item of navItems"
            type="button"
            class="nav-item"
            [class.active]="activeSection() === item.key"
            (click)="activeSection.set(item.key)"
          >
            <strong>{{ item.labelKey | translate }}</strong>
            <small>{{ item.hintKey | translate }}</small>
          </button>
        </nav>

        <!-- Center editable form / section panel -->
        <form #companyForm="ngForm" (ngSubmit)="save()" class="company-main">
          <!-- Section 1: Identity -->
          <section class="smp-card section-panel" *ngIf="activeSection() === 'identity'">
            <header class="panel-head">
              <div>
                <span class="panel-kicker">01 · {{ 'settings.company_workspace.sec_identity' | translate }}</span>
                <h2>{{ 'settings.company_workspace.sec_identity_title' | translate }}</h2>
                <p>{{ 'settings.company_workspace.sec_identity_desc' | translate }}</p>
              </div>
              <app-status-badge [label]="'settings.company_workspace.scope_backend' | translate" tone="primary" />
            </header>

            <div class="form-grid">
              <app-smp-field [label]="'settings.company_workspace.field_company_name' | translate" [required]="true" class="span-2">
                <input
                  [(ngModel)]="model.companyName"
                  (ngModelChange)="markChanged()"
                  name="companyName"
                  [placeholder]="'settings.company_name_ph' | translate"
                  required
                />
              </app-smp-field>

              <app-smp-field [label]="'setup_wizard.step_1_store_label' | translate" class="span-2">
                <input
                  [(ngModel)]="model.storeName"
                  (ngModelChange)="markChanged()"
                  name="storeName"
                  [placeholder]="'settings.company_store_ph' | translate"
                />
              </app-smp-field>
            </div>

            <div class="usage-note">
              <strong>{{ 'settings.company_workspace.where_used_label' | translate }}</strong>
              <span>{{ 'settings.company_workspace.where_used_identity' | translate }}</span>
            </div>
          </section>

          <!-- Section 2: Contact & address -->
          <section class="smp-card section-panel" *ngIf="activeSection() === 'contact'">
            <header class="panel-head">
              <div>
                <span class="panel-kicker">02 · {{ 'settings.company_workspace.sec_contact' | translate }}</span>
                <h2>{{ 'settings.company_workspace.sec_contact_title' | translate }}</h2>
                <p>{{ 'settings.company_workspace.sec_contact_desc' | translate }}</p>
              </div>
              <app-status-badge [label]="'settings.company_workspace.scope_backend' | translate" tone="primary" />
            </header>

            <div class="form-grid">
              <app-smp-field [label]="'setup_wizard.step_1_phone_label' | translate">
                <input
                  [(ngModel)]="model.phone"
                  (ngModelChange)="markChanged()"
                  name="phone"
                  type="tel"
                  [placeholder]="'settings.company_phone_ph' | translate"
                />
              </app-smp-field>

              <app-smp-field [label]="'settings.company_email_label' | translate">
                <input
                  type="email"
                  [(ngModel)]="model.email"
                  (ngModelChange)="markChanged()"
                  name="email"
                  [placeholder]="'settings.company_email_ph' | translate"
                />
              </app-smp-field>

              <app-smp-field [label]="'setup_wizard.step_1_address_label' | translate" class="span-2">
                <textarea
                  [(ngModel)]="model.address"
                  (ngModelChange)="markChanged()"
                  name="address"
                  rows="3"
                  [placeholder]="'settings.company_address_ph' | translate"
                ></textarea>
              </app-smp-field>
            </div>

            <div class="usage-note">
              <strong>{{ 'settings.company_workspace.where_used_label' | translate }}</strong>
              <span>{{ 'settings.company_workspace.where_used_contact' | translate }}</span>
            </div>
          </section>

          <!-- Section 3: Commercial & localization -->
          <section class="smp-card section-panel" *ngIf="activeSection() === 'commercial'">
            <header class="panel-head">
              <div>
                <span class="panel-kicker">03 · {{ 'settings.company_workspace.sec_commercial' | translate }}</span>
                <h2>{{ 'settings.company_workspace.sec_commercial_title' | translate }}</h2>
                <p>{{ 'settings.company_workspace.sec_commercial_desc' | translate }}</p>
              </div>
              <app-status-badge [label]="'settings.company_workspace.scope_backend' | translate" tone="primary" />
            </header>

            <div class="form-grid">
              <app-smp-field [label]="'settings.company_workspace.field_country' | translate">
                <select [(ngModel)]="model.country" (ngModelChange)="markChanged()" name="country">
                  <option value="">—</option>
                  <option *ngFor="let code of countryCodes" [value]="code">{{ code }} — {{ countryCurrency(code) }}</option>
                </select>
              </app-smp-field>

              <app-smp-field [label]="'settings.company_currency_label' | translate" [required]="true">
                <select [(ngModel)]="model.currency" (ngModelChange)="markChanged()" name="currency" required>
                  <option [ngValue]="null" disabled>{{ 'settings.company_currency_label' | translate }}</option>
                  <option *ngFor="let c of currencies" [value]="c.code">{{ c.code }} — {{ c.label }} ({{ c.decimals }} déc.)</option>
                </select>
              </app-smp-field>

              <app-smp-field [label]="'settings.company_language_label' | translate">
                <select [(ngModel)]="model.language" (ngModelChange)="markChanged()" name="language">
                  <option *ngFor="let l of languages" [value]="l">
                    {{ l === 'fr' ? 'Français' : l === 'en' ? 'English' : 'العربية' }}
                  </option>
                </select>
              </app-smp-field>

              <app-smp-field [label]="'settings.company_vat_label' | translate">
                <app-smp-number-input
                  [value]="model.vatRate"
                  [min]="0"
                  [max]="100"
                  [step]="0.5"
                  [unit]="'%'"
                  (valueChange)="onVatChange($event)"
                />
              </app-smp-field>
            </div>

            <div class="meta-strip">
              <div>
                <span>{{ 'settings.company_workspace.field_decimals' | translate }}</span>
                <strong class="tabular">{{ selectedCurrencyDecimals() }}</strong>
              </div>
              <div>
                <span>{{ 'settings.company_workspace.field_symbol' | translate }}</span>
                <strong>{{ selectedCurrencySymbol() }}</strong>
              </div>
            </div>

            <div class="usage-note warning">
              <strong>{{ 'settings.company_workspace.sensitive_note_title' | translate }}</strong>
              <span>{{ 'settings.company_workspace.sensitive_currency_note' | translate }}</span>
            </div>
          </section>

          <!-- Section 4: Legal, tax, logo & digital stamp -->
          <section class="smp-card section-panel" *ngIf="activeSection() === 'legal'">
            <header class="panel-head">
              <div>
                <span class="panel-kicker">04 · {{ 'settings.company_workspace.sec_legal' | translate }}</span>
                <h2>{{ 'settings.company_workspace.sec_legal_title' | translate }}</h2>
                <p>{{ 'settings.company_workspace.sec_legal_desc' | translate }}</p>
              </div>
              <app-status-badge [label]="'settings.company_workspace.scope_local' | translate" tone="warning" />
            </header>

            <div class="usage-note">
              <strong>{{ 'settings.company_workspace.scope_local_note_title' | translate }}</strong>
              <span>{{ 'settings.company_workspace.scope_local_note_desc' | translate }}</span>
            </div>

            <app-digital-stamp-config />
          </section>

          <!-- Section 5: Document presentation matrix -->
          <section class="smp-card section-panel" *ngIf="activeSection() === 'documents'">
            <header class="panel-head">
              <div>
                <span class="panel-kicker">05 · {{ 'settings.company_workspace.sec_documents' | translate }}</span>
                <h2>{{ 'settings.company_workspace.sec_documents_title' | translate }}</h2>
                <p>{{ 'settings.company_workspace.sec_documents_desc' | translate }}</p>
              </div>
            </header>

            <div class="doc-matrix">
              <div class="dm-row dm-head">
                <span>{{ 'settings.company_workspace.dm_field' | translate }}</span>
                <span>{{ 'settings.company_workspace.dm_invoice' | translate }}</span>
                <span>{{ 'settings.company_workspace.dm_receipt' | translate }}</span>
                <span>{{ 'settings.company_workspace.dm_reports' | translate }}</span>
                <span>{{ 'settings.company_workspace.dm_source' | translate }}</span>
              </div>
              <div class="dm-row" *ngFor="let row of documentMatrix">
                <strong>{{ row.fieldKey | translate }}</strong>
                <span class="dm-check" [class.ok]="row.invoice">{{ row.invoice ? '✓' : '—' }}</span>
                <span class="dm-check" [class.ok]="row.receipt">{{ row.receipt ? '✓' : '—' }}</span>
                <span class="dm-check" [class.ok]="row.reports">{{ row.reports ? '✓' : '—' }}</span>
                <small class="dm-src">{{ row.sourceKey | translate }}</small>
              </div>
            </div>
          </section>

          <!-- Shared save / cancel action footer for backend-persisted sections -->
          <div class="save-bar smp-card" *ngIf="activeSection() !== 'legal' && activeSection() !== 'documents'">
            <span class="save-state" [class.dirty]="isDirty()">
              {{ (isDirty() ? 'settings.company_workspace.status_unsaved' : 'settings.company_workspace.status_saved') | translate }}
            </span>
            <div class="save-bar-actions">
              <button
                smpButton
                variant="secondary"
                type="button"
                [disabled]="saving() || !isDirty()"
                (click)="resetDraft()"
              >
                {{ 'common.cancel' | translate }}
              </button>
              <button
                smpButton
                variant="primary"
                type="submit"
                [loading]="saving()"
                [disabled]="companyForm.invalid || !isDirty()"
              >
                {{ 'common.save' | translate }}
              </button>
            </div>
          </div>
        </form>

        <!-- Right sticky live document identity preview -->
        <aside class="smp-card preview-card" [attr.aria-label]="'settings.company_workspace.preview_title' | translate">
          <div class="preview-head">
            <span>{{ 'settings.company_workspace.preview_title' | translate }}</span>
            <small>{{ 'settings.company_workspace.preview_sub' | translate }}</small>
          </div>

          <div class="doc-mock">
            <div class="doc-mock-top">
              <div class="doc-mock-logo" *ngIf="stampConfig()?.logoUrl; else initialsLogo">
                <img [src]="stampConfig()!.logoUrl" [alt]="model.companyName" />
              </div>
              <ng-template #initialsLogo>
                <div class="doc-mock-initials">{{ companyInitials() }}</div>
              </ng-template>
              <div class="doc-mock-brand">
                <strong>{{ model.companyName || ('settings.company_name_ph' | translate) }}</strong>
                <span *ngIf="model.storeName">{{ model.storeName }}</span>
                <small *ngIf="model.address">{{ model.address }}</small>
              </div>
            </div>

            <div class="doc-mock-meta">
              <span *ngIf="model.phone">Tél. {{ model.phone }}</span>
              <span *ngIf="model.email">{{ model.email }}</span>
              <span *ngIf="stampConfig()?.taxId">MF: {{ stampConfig()!.taxId }}</span>
              <span *ngIf="stampConfig()?.vatNumber">TVA: {{ stampConfig()!.vatNumber }}</span>
            </div>

            <div class="doc-mock-body">
              <div class="doc-mock-line">
                <span>{{ 'settings.company_workspace.preview_sample_doc' | translate }}</span>
                <strong class="tabular">FAC-2026-0001</strong>
              </div>
              <div class="doc-mock-line">
                <span>{{ 'settings.company_vat_label' | translate }}</span>
                <strong class="tabular">{{ model.vatRate }}%</strong>
              </div>
              <div class="doc-mock-line total">
                <span>{{ 'settings.company_workspace.preview_sample_total' | translate }}</span>
                <strong class="tabular">{{ sampleAmount() }}</strong>
              </div>
            </div>

            <div class="doc-mock-footer">
              <span *ngIf="stampConfig()?.bankIban">IBAN: {{ stampConfig()!.bankIban }}</span>
              <small>{{ stampConfig()?.footerText || ('settings.company_workspace.preview_footer_default' | translate) }}</small>
            </div>
          </div>

          <div class="preview-meta-tags">
            <span class="tag">{{ model.country || '—' }}</span>
            <span class="tag">{{ model.currency || '—' }}</span>
            <span class="tag">{{ model.language.toUpperCase() }}</span>
          </div>
        </aside>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .company-workspace { display: grid; gap: 12px; min-width: 0; }

    .preview-memory-banner {
      display: flex; align-items: center; gap: 8px; padding: 8px 12px;
      border: 1px solid color-mix(in srgb, var(--smp-info, #2563eb) 28%, var(--smp-border));
      border-radius: 8px; background: color-mix(in srgb, var(--smp-info, #2563eb) 8%, var(--smp-surface));
      color: var(--smp-text-secondary); font-size: .76rem; font-weight: 600;
    }
    .preview-memory-banner svg { flex-shrink: 0; color: var(--smp-info, #2563eb); }

    .company-alert { padding: 9px 13px; border-radius: 8px; font-size: .82rem; font-weight: 650; border: 1px solid transparent; }
    .company-alert.error { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: color-mix(in srgb, var(--smp-danger) 30%, transparent); }
    .company-alert.success { background: var(--smp-success-soft); color: var(--smp-success); border-color: color-mix(in srgb, var(--smp-success) 30%, transparent); }

    .company-layout {
      display: grid;
      grid-template-columns: 230px minmax(0, 1fr) 310px;
      gap: 14px;
      align-items: start;
      min-width: 0;
    }

    .company-nav {
      position: sticky; inset-block-start: 10px;
      padding: 10px; display: grid; gap: 4px;
    }
    .nav-kicker {
      font-size: .66rem; font-weight: 800; text-transform: uppercase;
      letter-spacing: .05em; color: var(--smp-muted); padding: 4px 8px 6px;
    }
    .nav-item {
      text-align: start; display: grid; gap: 2px; padding: 9px 10px;
      border: 1px solid transparent; border-radius: 8px;
      background: transparent; color: var(--smp-text); cursor: pointer;
      transition: background .12s ease, border-color .12s ease;
    }
    .nav-item:hover { background: var(--smp-surface-soft); }
    .nav-item.active {
      background: var(--smp-primary-soft);
      border-color: color-mix(in srgb, var(--smp-primary) 30%, transparent);
    }
    .nav-item strong { font-size: .82rem; font-weight: 700; color: var(--smp-text); }
    .nav-item.active strong { color: var(--smp-primary); }
    .nav-item small { font-size: .7rem; color: var(--smp-muted); line-height: 1.3; }

    .company-main { display: grid; gap: 12px; min-width: 0; }
    .section-panel { padding: 18px; display: grid; gap: 16px; min-width: 0; }
    .panel-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid var(--smp-border-soft); }
    .panel-kicker { font-size: .68rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: var(--smp-primary); }
    .panel-head h2 { margin: 2px 0 4px; font-size: 1.05rem; font-weight: 800; color: var(--smp-text); }
    .panel-head p { margin: 0; font-size: .8rem; color: var(--smp-muted); line-height: 1.4; }

    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .span-2 { grid-column: 1 / -1; }
    textarea, select {
      width: 100%; padding: 8px 10px; border: 1px solid var(--smp-border-strong);
      border-radius: 8px; font: inherit; font-size: .84rem;
      background: var(--smp-surface); color: var(--smp-text);
    }
    textarea { resize: vertical; min-height: 76px; }
    textarea:focus, select:focus { outline: none; border-color: var(--smp-primary); box-shadow: 0 0 0 3px var(--smp-primary-soft); }

    .meta-strip {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
      padding: 10px 12px; border: 1px solid var(--smp-border-soft);
      border-radius: 8px; background: var(--smp-surface-soft);
    }
    .meta-strip > div { display: grid; gap: 2px; }
    .meta-strip span { font-size: .7rem; font-weight: 600; color: var(--smp-muted); }
    .meta-strip strong { font-size: .92rem; color: var(--smp-text); font-weight: 800; }

    .usage-note {
      display: grid; gap: 3px; padding: 10px 12px; border-radius: 8px;
      border: 1px solid var(--smp-border-soft); background: var(--smp-surface-soft);
      font-size: .76rem; color: var(--smp-text-secondary); line-height: 1.4;
    }
    .usage-note strong { color: var(--smp-text); font-size: .74rem; }
    .usage-note.warning {
      background: var(--smp-warning-soft);
      border-color: color-mix(in srgb, var(--smp-warning) 35%, transparent);
    }

    .save-bar {
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
      gap: 10px; padding: 11px 16px;
    }
    .save-state { font-size: .76rem; font-weight: 700; color: var(--smp-success); }
    .save-state.dirty { color: var(--smp-warning-deep, #b45309); }
    .save-bar-actions { display: flex; gap: 8px; align-items: center; }

    .doc-matrix { border: 1px solid var(--smp-border-soft); border-radius: 8px; overflow-x: auto; }
    .dm-row {
      display: grid; grid-template-columns: minmax(140px, 1.4fr) 68px 68px 68px minmax(110px, 1fr);
      gap: 8px; align-items: center; padding: 9px 12px; min-width: 480px;
      border-bottom: 1px solid var(--smp-border-soft); font-size: .78rem;
    }
    .dm-row:last-child { border-bottom: 0; }
    .dm-head { background: var(--smp-surface-soft); font-size: .68rem; font-weight: 800; text-transform: uppercase; color: var(--smp-muted); }
    .dm-check { text-align: center; font-weight: 800; color: var(--smp-muted); }
    .dm-check.ok { color: var(--smp-success); }
    .dm-src { font-size: .7rem; color: var(--smp-muted); }

    /* Live Document Preview */
    .preview-card { position: sticky; inset-block-start: 10px; padding: 14px; display: grid; gap: 12px; min-width: 0; }
    .preview-head { display: grid; gap: 2px; }
    .preview-head span { font-size: .76rem; font-weight: 800; color: var(--smp-text); }
    .preview-head small { font-size: .7rem; color: var(--smp-muted); }
    .doc-mock {
      border: 1px solid var(--smp-border-strong); border-radius: 8px;
      background: var(--smp-surface); padding: 12px; display: grid; gap: 10px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, .05);
    }
    .doc-mock-top { display: flex; gap: 10px; align-items: flex-start; }
    .doc-mock-logo img { width: 42px; height: 42px; object-fit: contain; border-radius: 6px; border: 1px solid var(--smp-border-soft); }
    .doc-mock-initials {
      width: 42px; height: 42px; flex-shrink: 0; border-radius: 8px;
      display: grid; place-items: center; background: var(--smp-primary-soft);
      color: var(--smp-primary); font-weight: 800; font-size: .86rem;
    }
    .doc-mock-brand { display: grid; gap: 1px; min-width: 0; }
    .doc-mock-brand strong { font-size: .84rem; color: var(--smp-text); overflow-wrap: anywhere; }
    .doc-mock-brand span { font-size: .72rem; color: var(--smp-primary); font-weight: 600; }
    .doc-mock-brand small { font-size: .68rem; color: var(--smp-muted); line-height: 1.3; overflow-wrap: anywhere; }
    .doc-mock-meta {
      display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: .66rem; color: var(--smp-muted);
      padding-top: 8px; border-top: 1px dashed var(--smp-border);
    }
    .doc-mock-body { display: grid; gap: 5px; padding: 8px; border-radius: 6px; background: var(--smp-surface-soft); }
    .doc-mock-line { display: flex; justify-content: space-between; gap: 8px; font-size: .72rem; color: var(--smp-muted); }
    .doc-mock-line strong { color: var(--smp-text); }
    .doc-mock-line.total { padding-top: 5px; border-top: 1px solid var(--smp-border-soft); font-weight: 700; color: var(--smp-text); }
    .doc-mock-line.total strong { color: var(--smp-primary); font-size: .84rem; }
    .doc-mock-footer { display: grid; gap: 2px; font-size: .64rem; color: var(--smp-muted); text-align: center; padding-top: 6px; border-top: 1px solid var(--smp-border-soft); }
    .preview-meta-tags { display: flex; flex-wrap: wrap; gap: 6px; }
    .tag { font-size: .68rem; font-weight: 700; padding: 2px 7px; border-radius: 5px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border-soft); color: var(--smp-muted); }
    .tabular { font-variant-numeric: tabular-nums; }

    @media (max-width: 1240px) {
      .company-layout { grid-template-columns: 210px minmax(0, 1fr); }
      .preview-card { grid-column: 1 / -1; position: static; }
    }
    @media (max-width: 820px) {
      .company-layout { grid-template-columns: 1fr; }
      .company-nav { position: static; display: flex; overflow-x: auto; gap: 6px; padding: 8px; }
      .nav-kicker { display: none; }
      .nav-item { flex: 0 0 auto; white-space: nowrap; }
      .nav-item small { display: none; }
      .form-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class CompanyPage {
  private readonly setup = inject(SetupRepository);
  private readonly configService = inject(LocalConfigService);
  private readonly stampService = inject(DigitalStampService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(ApiUrlService);
  private readonly destroyRef = inject(DestroyRef);

  readonly currencies = CURRENCIES;
  readonly languages = LANGUAGES;
  readonly countryCodes = COUNTRY_CODES;

  readonly activeSection = signal<CompanySection>('identity');
  readonly saving = signal(false);
  readonly saveSuccess = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isInMemoryPreview = signal(false);
  private readonly revision = signal(0);
  private snapshot = '';

  readonly stampConfig = toSignal(this.stampService.config$, { initialValue: this.stampService.getConfig() });

  readonly navItems: Array<{ key: CompanySection; labelKey: string; hintKey: string }> = [
    { key: 'identity', labelKey: 'settings.company_workspace.sec_identity', hintKey: 'settings.company_workspace.sec_identity_hint' },
    { key: 'contact', labelKey: 'settings.company_workspace.sec_contact', hintKey: 'settings.company_workspace.sec_contact_hint' },
    { key: 'commercial', labelKey: 'settings.company_workspace.sec_commercial', hintKey: 'settings.company_workspace.sec_commercial_hint' },
    { key: 'legal', labelKey: 'settings.company_workspace.sec_legal', hintKey: 'settings.company_workspace.sec_legal_hint' },
    { key: 'documents', labelKey: 'settings.company_workspace.sec_documents', hintKey: 'settings.company_workspace.sec_documents_hint' },
  ];

  readonly documentMatrix = [
    { fieldKey: 'settings.company_workspace.field_company_name', invoice: true, receipt: true, reports: true, sourceKey: 'settings.company_workspace.scope_backend' },
    { fieldKey: 'setup_wizard.step_1_store_label', invoice: true, receipt: true, reports: true, sourceKey: 'settings.company_workspace.scope_backend' },
    { fieldKey: 'setup_wizard.step_1_address_label', invoice: true, receipt: true, reports: false, sourceKey: 'settings.company_workspace.scope_backend' },
    { fieldKey: 'setup_wizard.step_1_phone_label', invoice: true, receipt: true, reports: false, sourceKey: 'settings.company_workspace.scope_backend' },
    { fieldKey: 'settings.company_email_label', invoice: true, receipt: false, reports: false, sourceKey: 'settings.company_workspace.scope_backend' },
    { fieldKey: 'settings.company_currency_label', invoice: true, receipt: true, reports: true, sourceKey: 'settings.company_workspace.scope_backend' },
    { fieldKey: 'settings.company_vat_label', invoice: true, receipt: true, reports: true, sourceKey: 'settings.company_workspace.scope_backend' },
    { fieldKey: 'settings.stamp_tax_id_label', invoice: true, receipt: false, reports: false, sourceKey: 'settings.company_workspace.scope_local' },
    { fieldKey: 'settings.stamp_iban_label', invoice: true, receipt: false, reports: false, sourceKey: 'settings.company_workspace.scope_local' },
  ];

  model: CompanyFormModel = {
    companyName: '',
    storeName: '',
    address: '',
    phone: '',
    email: '',
    country: '',
    currency: null,
    language: 'fr',
    vatRate: 19,
  };

  readonly isDirty = computed(() => {
    this.revision();
    return this.snapshot !== '' && JSON.stringify(this.model) !== this.snapshot;
  });

  constructor() {
    this.snapshot = JSON.stringify(this.model);

    this.http.get<{ dbStatus?: string }>(this.apiUrl.url('/system/health')).pipe(
      catchError(() => of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((health) => {
      if (health?.dbStatus === 'IN_MEMORY_STUB') {
        this.isInMemoryPreview.set(true);
      }
    });

    this.setup.getCompanyAdmin().pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(() => of(null)),
    ).subscribe((company) => {
      if (company) {
        this.model = {
          companyName: company.companyName ?? '',
          storeName: company.storeName ?? '',
          address: company.address ?? '',
          phone: company.phone ?? '',
          email: company.email ?? '',
          country: company.country ?? '',
          currency: company.currency ?? null,
          language: company.language ?? 'fr',
          vatRate: company.vatRate ?? 19,
        };
        this.snapshot = JSON.stringify(this.model);
        this.revision.update((n) => n + 1);
      }
    });
  }

  markChanged(): void {
    this.errorMessage.set(null);
    this.saveSuccess.set(false);
    this.revision.update((n) => n + 1);
  }

  onVatChange(value: number): void {
    this.model.vatRate = value;
    this.markChanged();
  }

  resetDraft(): void {
    if (!this.snapshot) return;
    this.model = JSON.parse(this.snapshot) as CompanyFormModel;
    this.errorMessage.set(null);
    this.saveSuccess.set(false);
    this.revision.update((n) => n + 1);
  }

  countryCurrency(code: string): string {
    return COUNTRY_CURRENCY_MAP[code] ?? '—';
  }

  selectedCurrencyDecimals(): number {
    return getCurrency(this.model.currency)?.decimals ?? 3;
  }

  selectedCurrencySymbol(): string {
    return getCurrency(this.model.currency)?.symbol ?? this.model.currency ?? '—';
  }

  companyInitials(): string {
    const clean = (this.model.companyName || '').trim();
    if (!clean) return 'SM';
    const parts = clean.split(/\s+/);
    return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : clean.slice(0, 2).toUpperCase();
  }

  sampleAmount(): string {
    const decimals = this.selectedCurrencyDecimals();
    const symbol = this.selectedCurrencySymbol();
    const vat = Number(this.model.vatRate) || 0;
    const total = (100 * (1 + vat / 100)).toFixed(decimals);
    return `${total} ${symbol}`;
  }

  save(): void {
    if (!this.model.companyName.trim() || !this.model.currency || !getCurrency(this.model.currency)) {
      this.errorMessage.set(this.translate.instant('settings.company_save_error'));
      return;
    }

    this.saving.set(true);
    this.saveSuccess.set(false);
    this.errorMessage.set(null);

    this.setup
      .updateCompanyAdmin({
        companyName: this.model.companyName.trim(),
        storeName: this.model.storeName.trim() || undefined,
        address: this.model.address.trim() || undefined,
        phone: this.model.phone.trim() || undefined,
        email: this.model.email.trim() || undefined,
        country: this.model.country || undefined,
        currency: this.model.currency,
        language: this.model.language || undefined,
        vatRate: this.model.vatRate,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.snapshot = JSON.stringify(this.model);
          this.revision.update((n) => n + 1);
          this.configService.updatePartial({
            country: this.model.country || undefined,
            currency: this.model.currency ?? undefined,
            language: this.model.language,
            vatRate: this.model.vatRate,
          });
          this.saveSuccess.set(true);
          this.toast.success(this.translate.instant('settings.company_save_success'));
          setTimeout(() => this.saveSuccess.set(false), 3500);
        },
        error: (err) => {
          const msg = err?.status === 501
            ? this.translate.instant('settings.company_workspace.save_unavailable_501')
            : (err?.error?.message || this.translate.instant('settings.company_save_error'));
          this.errorMessage.set(msg);
        },
      });
  }
}
