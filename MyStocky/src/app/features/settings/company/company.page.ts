import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { SetupRepository } from '../../../core/repositories/setup.repository';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { SmpNumberInputComponent } from '../../../shared/ui/smp-number-input.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { CURRENCIES, getCurrency } from '../../../core/config/geo-currency.registry';

const LANGUAGES = ['fr', 'en', 'ar'];

@Component({
  selector: 'app-company-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, SmpFieldComponent, SmpNumberInputComponent, SmpButtonComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'settings.company_pill' | translate"
      [title]="'settings.company_title' | translate"
      [description]="'settings.company_desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/settings">{{ 'common.back' | translate }}</a>
    </app-page-header>

    <article class="smp-card">
      <form #companyForm="ngForm" (ngSubmit)="save()" class="company-form">
        <div class="form-grid">
          <app-smp-field [label]="'settings.company_title' | translate" [required]="true">
            <input
              [(ngModel)]="model.companyName"
              name="companyName"
              [placeholder]="'settings.company_name_ph' | translate"
              required
              #companyNameField="ngModel"
            />
          </app-smp-field>

          <app-smp-field [label]="'setup_wizard.step_1_store_label' | translate">
            <input
              [(ngModel)]="model.storeName"
              name="storeName"
              [placeholder]="'settings.company_store_ph' | translate"
            />
          </app-smp-field>

          <app-smp-field [label]="'setup_wizard.step_1_address_label' | translate">
            <textarea
              [(ngModel)]="model.address"
              name="address"
              [placeholder]="'settings.company_address_ph' | translate"
              rows="3"
            ></textarea>
          </app-smp-field>

          <app-smp-field [label]="'setup_wizard.step_1_phone_label' | translate">
            <input
              [(ngModel)]="model.phone"
              name="phone"
              [placeholder]="'settings.company_phone_ph' | translate"
            />
          </app-smp-field>

          <app-smp-field [label]="'settings.company_email_label' | translate">
            <input
              type="email"
              [(ngModel)]="model.email"
              name="email"
              [placeholder]="'settings.company_email_ph' | translate"
            />
          </app-smp-field>

          <app-smp-field [label]="'settings.company_currency_label' | translate">
            <select [(ngModel)]="model.currency" name="currency" required>
              <option [ngValue]="null" disabled>{{ 'settings.company_currency_label' | translate }}</option>
              <option *ngFor="let c of currencies" [value]="c.code">{{ c.code }}</option>
            </select>
          </app-smp-field>

          <app-smp-field [label]="'settings.company_language_label' | translate">
            <select [(ngModel)]="model.language" name="language">
              <option *ngFor="let l of languages" [value]="l">{{ l === 'fr' ? 'Français' : l === 'en' ? 'English' : 'العربية' }}</option>
            </select>
          </app-smp-field>

          <app-smp-field [label]="'settings.company_vat_label' | translate">
            <app-smp-number-input
              [value]="model.vatRate ?? 19"
              [min]="0"
              [max]="100"
              [step]="0.5"
              [unit]="'%'"
              (valueChange)="model.vatRate = $event"
            />
          </app-smp-field>
        </div>

        <div class="form-actions">
          <span class="save-feedback" [class.visible]="saveSuccess()">{{ 'settings.company_save_success' | translate }}</span>
          <span class="save-feedback error" [class.visible]="saveError()">{{ 'settings.company_save_error' | translate }}</span>
          <button
            smpButton
            variant="primary"
            type="submit"
            [loading]="saving()"
            [disabled]="companyForm.invalid"
          >
            {{ 'common.save' | translate }}
          </button>
        </div>
      </form>
    </article>
  `,
  styles: [
    `
      .company-form { display: grid; gap: 24px; padding: 20px; }
      .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
      .form-actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding-top: 8px; border-top: 1px solid var(--smp-border); }
      .save-feedback { font-size: var(--smp-text-sm); color: var(--smp-success); opacity: 0; transition: opacity 0.3s; }
      .save-feedback.visible { opacity: 1; }
      .save-feedback.error { color: var(--smp-danger); }
      textarea { width: 100%; padding: 8px 10px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius); font-family: inherit; font-size: var(--smp-text-sm); background: var(--smp-surface); resize: vertical; min-height: 60px; }
      textarea:focus { outline: none; border-color: var(--smp-primary); box-shadow: 0 0 0 2px var(--smp-primary-alpha); }
      @media (max-width: 640px) { .form-grid { grid-template-columns: 1fr; } }
    `,
  ],
})
export class CompanyPage {
  private readonly setup = inject(SetupRepository);
  private readonly configService = inject(LocalConfigService);
  private readonly destroyRef = inject(DestroyRef);

  readonly currencies = CURRENCIES;
  readonly languages = LANGUAGES;

  readonly saving = signal(false);
  readonly saveSuccess = signal(false);
  readonly saveError = signal(false);

  model: {
    companyName: string;
    storeName?: string;
    address?: string;
    phone?: string;
    email?: string;
    currency: string | null;
    language?: string;
    vatRate?: number;
  } = {
    companyName: '',
    storeName: '',
    address: '',
    phone: '',
    email: '',
    currency: null,
    language: 'fr',
    vatRate: 19,
  };

  constructor() {
    this.setup.getCompanyAdmin().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((company) => {
      if (company) {
        this.model.companyName = company.companyName ?? '';
        this.model.storeName = company.storeName ?? '';
        this.model.address = company.address ?? '';
        this.model.phone = company.phone ?? '';
        this.model.email = company.email ?? '';
        this.model.currency = company.currency ?? null;
        this.model.language = company.language ?? 'fr';
        this.model.vatRate = company.vatRate ?? 19;
      }
    });
  }

  save(): void {
    if (!this.model.companyName?.trim() || !this.model.currency || !getCurrency(this.model.currency)) {
      this.saveError.set(true);
      return;
    }

    this.saving.set(true);
    this.saveSuccess.set(false);
    this.saveError.set(false);

    this.setup
      .updateCompanyAdmin({
        companyName: this.model.companyName.trim(),
        storeName: this.model.storeName || undefined,
        address: this.model.address || undefined,
        phone: this.model.phone || undefined,
        email: this.model.email || undefined,
        currency: this.model.currency,
        language: this.model.language || undefined,
        vatRate: this.model.vatRate ?? undefined,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.configService.updatePartial({
            currency: this.model.currency ?? undefined,
            language: this.model.language,
            vatRate: this.model.vatRate,
          });
          this.saveSuccess.set(true);
          setTimeout(() => this.saveSuccess.set(false), 3000);
        },
        error: () => {
          this.saveError.set(true);
          setTimeout(() => this.saveError.set(false), 5000);
        },
      });
  }
}
