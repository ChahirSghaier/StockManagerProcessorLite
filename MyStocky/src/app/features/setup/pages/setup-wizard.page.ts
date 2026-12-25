import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm, NgModel } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { SetupRepository } from '../../../core/repositories/setup.repository';
import { BackendHealthService, BackendHealthState } from '../../../core/services/backend-health.service';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { TranslationService } from '../../../core/services/translation.service';
import { fadeSlideRight, fadeSlideUp, expandCollapse } from '../../../shared/animations/dashboard.animations';
import { currencyForCountry, getCurrency, vatForCountry } from '../../../core/config/geo-currency.registry';
import { flagForCountry } from '../../../core/config/country-flags';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';

type WizardStep = 1 | 2 | 3 | 4;

const DRAFT_KEY = 'smp.setup.draft.v2';

interface SetupDraft {
  step: WizardStep;
  companyName: string;
  storeName: string;
  address: string;
  phone: string;
  vatRate: number;
  country: string;
  currency?: string;
  language: string;
  adminName: string;
  adminUsername: string;
  storeLocationName: string;
  aisles: string[];
}

@Component({
  selector: 'app-setup-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, SmpFieldComponent],
  animations: [fadeSlideUp, fadeSlideRight, expandCollapse],
  template: `
    <div class="setup-screen">
      <div class="setup-page">
        <section class="hero">
          <span class="smp-pill">{{ 'setup_wizard.page_pill' | translate }}</span>
          <h1>{{ stepTitle() }}</h1>
          <p>{{ stepDesc() }}</p>
          <div class="step-indicator">
            <div class="step-dots">
              <span class="step-dot" *ngFor="let s of [1,2,3,4]" [class.completed]="s < currentStep()" [class.current]="s === currentStep()">{{ s < currentStep() ? '✓' : s }}</span>
            </div>
            <div class="step-progress-track">
              <div class="step-progress-fill" [style.width.%]="stepProgressPct"></div>
            </div>
            <span class="step-progress-label">{{ 'setup_wizard.step_of' | translate:{ current: currentStep(), total: 4 } }}</span>
          </div>
        </section>

        <form #setupForm="ngForm" class="wizard smp-card" (ngSubmit)="onFormSubmit(setupForm)">
          <!-- STEP 1: Boutique -->
          <div class="panel" *ngIf="currentStep() === 1" @fadeSlideRight>
            <div class="panel-head">
              <span class="smp-pill">{{ 'setup_wizard.step_1_pill' | translate }}</span>
              <h2>{{ 'setup_wizard.step_1_title' | translate }}</h2>
              <p class="smp-muted">{{ 'setup_wizard.step_1_desc' | translate }}</p>
            </div>
            <app-smp-field
              [label]="'setup_wizard.step_1_company_label' | translate"
              [required]="true"
              errorId="setup-company-error"
              [error]="fieldErrorMessage('company', companyControl, setupForm)">
              <input
                id="setup-company-name"
                name="companyName"
                [(ngModel)]="companyName"
                #companyControl="ngModel"
                required
                [attr.aria-invalid]="isFieldInvalid('company', companyControl, setupForm) ? 'true' : null"
                [attr.aria-describedby]="fieldErrorMessage('company', companyControl, setupForm) ? 'setup-company-error' : null"
                (input)="clearFieldError('company')"
                autofocus />
            </app-smp-field>
            <div class="grid two">
              <app-smp-field
                [label]="'setup_wizard.step_1_country_label' | translate"
                [required]="true"
                errorId="setup-country-error"
                [error]="fieldErrorMessage('country', countryControl, setupForm)">
                <span icon class="flag-badge" aria-hidden="true">{{ flagForCountry(country) }}</span>
                <select
                  id="setup-country"
                  name="country"
                  [(ngModel)]="country"
                  #countryControl="ngModel"
                  required
                  [attr.aria-invalid]="isFieldInvalid('country', countryControl, setupForm) ? 'true' : null"
                  [attr.aria-describedby]="fieldErrorMessage('country', countryControl, setupForm) ? 'setup-country-error' : null"
                  (ngModelChange)="onCountryChange($event)">
                  <option *ngFor="let c of countries; trackBy: trackByIndex" [value]="c.code">{{ c.flag }} {{ c.name }}</option>
                </select>
              </app-smp-field>
              <app-smp-field
                [label]="'setup_wizard.step_1_language_label' | translate"
                [required]="true"
                errorId="setup-language-error"
                [error]="fieldErrorMessage('language', languageControl, setupForm)">
                <select
                  id="setup-language"
                  name="language"
                  [(ngModel)]="language"
                  #languageControl="ngModel"
                  required
                  [attr.aria-invalid]="isFieldInvalid('language', languageControl, setupForm) ? 'true' : null"
                  [attr.aria-describedby]="fieldErrorMessage('language', languageControl, setupForm) ? 'setup-language-error' : null">
                  <option value="fr">Fran\u00e7ais</option>
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </app-smp-field>
            </div>
            <app-smp-field [label]="'setup_wizard.step_1_store_label' | translate">
              <input id="setup-display-name" name="displayName" [(ngModel)]="storeName" />
            </app-smp-field>
            <div class="grid two">
              <app-smp-field [label]="'setup_wizard.step_1_address_label' | translate">
                <input id="setup-address" name="address" [(ngModel)]="address" />
              </app-smp-field>
              <app-smp-field [label]="'setup_wizard.step_1_phone_label' | translate">
                <input id="setup-phone" name="phone" [(ngModel)]="phone" type="tel" />
              </app-smp-field>
            </div>
            <app-smp-field
              [label]="'setup_wizard.step_1_vat_label' | translate"
              errorId="setup-vat-rate-error"
              [error]="fieldErrorMessage('vatRate', vatControl, setupForm)">
              <span class="vat-wrap">
                <input
                  id="setup-vat-rate"
                  name="vatRate"
                  [(ngModel)]="vatRate"
                  #vatControl="ngModel"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  [attr.aria-invalid]="isFieldInvalid('vatRate', vatControl, setupForm) ? 'true' : null"
                  [attr.aria-describedby]="fieldErrorMessage('vatRate', vatControl, setupForm) ? 'setup-vat-rate-error' : null" />
                <span class="vat-suffix" aria-hidden="true">%</span>
              </span>
            </app-smp-field>
            <div class="actions">
              <button class="smp-action-primary" type="submit" [disabled]="loading() || !backendReady()">
                <svg *ngIf="loading()" class="spinner" viewBox="0 0 24 24" fill="none" width="18" height="18"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-dasharray="31.4 31.4" stroke-linecap="round"/></svg>
                {{ loading() ? ('setup_wizard.loading' | translate) : ('common.next' | translate) }}
              </button>
            </div>
          </div>

          <!-- STEP 2: Administrateur -->
          <div class="panel" *ngIf="currentStep() === 2" @fadeSlideRight>
            <div class="panel-head">
              <span class="smp-pill">{{ 'setup_wizard.step_2_pill' | translate }}</span>
              <h2>{{ 'setup_wizard.step_2_title' | translate }}</h2>
              <p class="smp-muted">{{ 'setup_wizard.step_2_desc' | translate }}</p>
            </div>
            <div class="grid two">
              <label class="smp-field">
                <span>{{ 'setup_wizard.step_2_name_label' | translate }}</span>
                <input name="adminName" [(ngModel)]="adminName" autofocus />
              </label>
              <label class="smp-field" [class.has-error]="fieldError('username')">
                <span>{{ 'setup_wizard.step_2_username_label' | translate }} <span class="required-badge">*</span></span>
                <input name="adminUsername" [(ngModel)]="adminUsername" (input)="clearFieldError('username')" />
                <span class="field-error" *ngIf="fieldError('username')">{{ fieldError('username') }}</span>
              </label>
            </div>
            <label class="smp-field" [class.has-error]="fieldError('password')">
              <span>{{ 'setup_wizard.step_2_password_label' | translate }} <span class="required-badge">*</span></span>
              <div class="password-wrap">
                <input name="adminPassword" [type]="passwordVisible ? 'text' : 'password'" [(ngModel)]="adminPassword" (input)="clearFieldError('password')" autocomplete="new-password" />
                <button class="eye-btn" type="button" (click)="passwordVisible = !passwordVisible" [attr.aria-label]="passwordVisible ? ('common.hide_password' | translate) : ('common.show_password' | translate)">
                  <svg *ngIf="!passwordVisible" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                  </svg>
                  <svg *ngIf="passwordVisible" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                </button>
              </div>
              <span class="field-error" *ngIf="fieldError('password')">{{ fieldError('password') }}</span>
              <div class="strength-meter" *ngIf="adminPassword.length > 0">
                <div class="strength-bar">
                  <div class="strength-fill" [class.weak]="passwordStrength === 'weak'" [class.medium]="passwordStrength === 'medium'" [class.strong]="passwordStrength === 'strong'" [style.width.%]="passwordStrengthPct"></div>
                </div>
                <span class="strength-label" [class.weak]="passwordStrength === 'weak'" [class.medium]="passwordStrength === 'medium'" [class.strong]="passwordStrength === 'strong'">{{ passwordStrengthLabel }}</span>
              </div>
            </label>
            <div class="actions">
              <button class="smp-action-secondary" type="button" (click)="prevStep()">{{ 'common.back' | translate }}</button>
              <button class="smp-action-primary" type="submit" [disabled]="loading() || !backendReady()">
                <svg *ngIf="loading()" class="spinner" viewBox="0 0 24 24" fill="none" width="18" height="18"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-dasharray="31.4 31.4" stroke-linecap="round"/></svg>
                {{ loading() ? ('setup_wizard.loading' | translate) : ('common.next' | translate) }}
              </button>
            </div>
          </div>

          <!-- STEP 3: Emplacements -->
          <div class="panel" *ngIf="currentStep() === 3" @fadeSlideRight>
            <div class="panel-head">
              <span class="smp-pill">{{ 'setup_wizard.step_3_pill' | translate }}</span>
              <h2>{{ 'setup_wizard.step_3_title' | translate }}</h2>
              <p class="smp-muted">{{ 'setup_wizard.step_3_desc' | translate }}</p>
            </div>

            <div class="location-card">
              <div class="location-card-head">
                <span class="smp-pill location-badge">{{ 'setup_wizard.location_store_badge' | translate }}</span>
              </div>
              <label class="smp-field" [class.has-error]="fieldError('storeLocation')">
                <span class="location-card-title">{{ 'setup_wizard.location_store_label' | translate }} <span class="required-badge">*</span></span>
                <input name="storeLocationName" [(ngModel)]="storeLocationName" (input)="clearFieldError('storeLocation')" [placeholder]="companyName" />
                <span class="field-error" *ngIf="fieldError('storeLocation')">{{ fieldError('storeLocation') }}</span>
              </label>
              <p class="smp-muted location-hint">{{ 'setup_wizard.location_store_hint' | translate }}</p>

              <div class="aisle-head">
                <span>{{ 'setup_wizard.location_aisles_label' | translate }}</span>
              </div>
              <div class="aisle-list" *ngIf="aisles.length > 0">
                <div class="aisle-row" *ngFor="let aisle of aisles; trackBy: trackByIndex; index as i">
                  <span class="aisle-mark" aria-hidden="true"></span>
                  <input [attr.name]="'aisle-' + i" [ngModelOptions]="{ name: 'aisle-' + i }" [(ngModel)]="aisle.label" (input)="updateAisles()" [attr.aria-label]="'setup_wizard.location_aisle_placeholder' | translate" [placeholder]="'setup_wizard.location_aisle_placeholder' | translate" />
                  <button class="aisle-remove" type="button" (click)="removeAisle(i)" [attr.aria-label]="'setup_wizard.location_remove_aisle' | translate">✕</button>
                </div>
              </div>
              <p class="smp-muted location-hint" *ngIf="aisles.length === 0">{{ 'setup_wizard.location_aisle_empty' | translate }}</p>
              <button class="smp-action-tertiary" type="button" (click)="addAisle()">＋ {{ 'setup_wizard.location_add_aisle' | translate }}</button>
            </div>

            <div class="location-card home-card">
              <div class="location-card-head">
                <span class="smp-pill location-badge home-badge">{{ 'setup_wizard.location_home_badge' | translate }}</span>
                <span class="location-card-title">{{ 'setup_wizard.location_home_label' | translate }}</span>
              </div>
              <p class="smp-muted location-hint">{{ 'setup_wizard.location_home_hint' | translate }}</p>
            </div>

            <div class="actions">
              <button class="smp-action-secondary" type="button" (click)="prevStep()">{{ 'common.back' | translate }}</button>
              <button class="smp-action-primary" type="submit" [disabled]="loading()">
                {{ 'common.next' | translate }}
              </button>
            </div>
          </div>

          <!-- STEP 4: Résumé / Aperçu de composition -->
          <div class="panel" *ngIf="currentStep() === 4" @fadeSlideRight>
            <div class="panel-head">
              <span class="smp-pill">{{ 'setup_wizard.step_4_pill' | translate }}</span>
              <h2>{{ 'setup_wizard.step_4_title' | translate }}</h2>
              <p class="smp-muted">{{ 'setup_wizard.step_4_desc' | translate }}</p>
            </div>
            <div class="summary smp-card">
              <div class="summary-section-label">{{ 'setup_wizard.company_section_title' | translate }}</div>
              <div class="summary-row"><span class="summary-label">{{ 'setup_wizard.step_1_company_label' | translate }}</span><strong>{{ companyName }}</strong></div>
              <div class="summary-row"><span class="summary-label">{{ 'setup_wizard.step_1_country_label' | translate }}</span><strong><span class="summary-flag">{{ flagForCountry(country) }}</span> {{ countryName(country) }}</strong></div>
              <div class="summary-row"><span class="summary-label">{{ 'setup_wizard.step_1_language_label' | translate }}</span><strong>{{ language === 'fr' ? 'Fran\u00e7ais' : language === 'ar' ? 'العربية' : 'English' }}</strong></div>
              <div class="summary-row" *ngIf="storeName"><span class="summary-label">{{ 'setup_wizard.step_1_store_label' | translate }}</span><strong>{{ storeName }}</strong></div>
              <div class="summary-row" *ngIf="address"><span class="summary-label">{{ 'setup_wizard.step_1_address_label' | translate }}</span><strong>{{ address }}</strong></div>
              <div class="summary-row" *ngIf="phone"><span class="summary-label">{{ 'setup_wizard.step_1_phone_label' | translate }}</span><strong>{{ phone }}</strong></div>
              <div class="summary-row"><span class="summary-label">{{ 'setup_wizard.step_1_vat_label' | translate }}</span><strong>{{ vatRate }}%</strong></div>
              <hr class="summary-divider" />
              <div class="summary-section-label">{{ 'setup_wizard.admin_section_title' | translate }}</div>
              <div class="summary-row"><span class="summary-label">{{ 'setup_wizard.step_2_username_label' | translate }}</span><strong>{{ adminUsername }}</strong></div>
              <hr class="summary-divider" />
              <div class="summary-section-label">{{ 'setup_wizard.preview_location_tree_title' | translate }}</div>
              <div class="location-tree">
                <div class="tree-root"><img src="assets/files/magasin.svg" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" /><strong>{{ displayStoreName }}</strong></div>
                <div class="tree-children" *ngIf="aisles.length > 0">
                  <div class="tree-child" *ngFor="let aisle of aisles; trackBy: trackByIndex"><span class="tree-connector"></span><span>{{ aisle.label }}</span></div>
                </div>
                <div class="tree-child" *ngIf="aisles.length === 0"><span class="tree-connector"></span><span class="smp-muted">{{ 'setup_wizard.preview_aisles_empty' | translate }}</span></div>
                <div class="tree-root home"><img src="assets/files/domicile.svg" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" /><strong>{{ 'setup_wizard.location_home_label' | translate }}</strong></div>
                <div class="tree-child"><span class="tree-connector"></span><span class="smp-muted">{{ 'setup_wizard.location_home_hint' | translate }}</span></div>
              </div>
            </div>
            <div class="actions">
              <button class="smp-action-secondary" type="button" (click)="prevStep()">{{ 'common.back' | translate }}</button>
              <button class="smp-action-primary" type="submit" [disabled]="loading() || !backendReady()">
                <svg *ngIf="loading()" class="spinner" viewBox="0 0 24 24" fill="none" width="18" height="18"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-dasharray="31.4 31.4" stroke-linecap="round"/></svg>
                {{ loading() ? ('setup_wizard.loading' | translate) : ('setup_wizard.finalize_btn' | translate) }}
              </button>
            </div>
          </div>


          <p class="waiting" *ngIf="backendConnecting()" @fadeSlideUp>{{ 'setup_wizard.waiting_backend' | translate }}</p>
          <p class="error" *ngIf="backendOffline()" @fadeSlideUp>{{ 'setup_wizard.backend_offline' | translate }}</p>
          <p class="error" *ngIf="error()" @expandCollapse>{{ error() }}</p>
        </form>
      </div>
    </div>
  `,
  styles: [
    `
      .setup-screen { height:100dvh; overflow-y:auto; overflow-x:hidden; background:var(--smp-bg); }
      .setup-page { min-height:100%; display:grid; grid-template-columns:.82fr 1.18fr; gap:28px; padding:42px; align-items:start; background:radial-gradient(circle at top right, rgba(29,78,216,.16), transparent 36%), var(--smp-bg); }
      .hero { position:sticky; top:32px; display:grid; gap:18px; }
      .hero h1 { margin:0; font-size:clamp(2rem,4vw,3.2rem); line-height:.92; letter-spacing:-.075em; }
      .hero p { color:var(--smp-muted); font-size:1.05rem; max-width:560px; line-height:1.55; }
      .step-indicator { display:flex; flex-direction:column; gap:8px; padding:16px 0; }
      .step-dots { display:flex; align-items:center; gap:0; }
      .step-dot { width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:.75rem; font-weight:800; border:2px solid var(--smp-border); color:var(--smp-muted); background:var(--smp-surface); transition:all .2s; }
      .step-dot.current { border-color:var(--smp-primary); color:#fff; background:var(--smp-primary); box-shadow:0 0 0 4px var(--smp-primary-soft); }
      .step-dot.completed { border-color:var(--smp-success); color:#fff; background:var(--smp-success); }
      .step-progress-track { height:4px; border-radius:999px; background:var(--smp-border); overflow:hidden; }
      .step-progress-fill { height:100%; border-radius:inherit; background:linear-gradient(90deg,var(--smp-primary),var(--smp-primary-light)); transition:width .35s ease; }
      .step-progress-label { font-size:.8rem; font-weight:800; color:var(--smp-muted); white-space:nowrap; }
      .wizard { padding:var(--smp-space-6); display:grid; gap:18px; }
      .panel { display:grid; gap:var(--smp-space-4); }
      .panel-head h2 { margin:8px 0 4px; font-size:1.55rem; letter-spacing:-.045em; }
      .panel-head p { margin:0; line-height:1.5; }
      .grid { display:grid; gap:var(--smp-space-3); }
      .two { grid-template-columns:repeat(2,minmax(0,1fr)); }
      .smp-field { display:grid; gap:6px; color:var(--smp-text); font-weight:800; font-size:.85rem; }
      .field-head { display:flex; align-items:center; gap:8px; }
      .flag-badge { font-size:1.4rem; line-height:1; filter:drop-shadow(0 1px 2px rgba(0,0,0,.15)); }
      .smp-field input, .smp-field select { border:1px solid var(--smp-border); border-radius:10px; padding:11px 12px; background:var(--smp-surface-soft); color:var(--smp-text); font-weight:700; outline:0; font-size:.9rem; transition:border-color .2s, box-shadow .2s; cursor:pointer; -webkit-appearance:none; appearance:none; background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23666'/%3E%3C/svg%3E"); background-repeat:no-repeat; background-position:right 14px center; background-size:10px 6px; padding-inline-end:36px; }
      :host-context(html[dir="rtl"]) .smp-field select { background-position:left 14px center; }
      .smp-field input:focus, .smp-field select:focus { border-color:var(--smp-primary); box-shadow:0 0 0 3px var(--smp-primary-soft); }
      .smp-field.has-error input, .smp-field.has-error select { border-color:var(--smp-danger); box-shadow:0 0 0 3px var(--smp-danger-soft); }
      .field-error { font-size:.78rem; font-weight:700; color:var(--smp-danger); display:flex; align-items:center; gap:4px; }
      .vat-wrap { position:relative; display:flex; align-items:center; }
      .vat-wrap input { width:100%; padding-inline-end:32px; -webkit-appearance:none; appearance:none; background-image:none; }
      .vat-suffix { position:absolute; inset-inline-end:12px; font-weight:800; font-size:.9rem; color:var(--smp-muted); pointer-events:none; }
      .password-wrap { position:relative; display:flex; align-items:center; }
      .password-wrap input { width:100%; padding-inline-end:44px; -webkit-appearance:none; appearance:none; background-image:none; }
      .eye-btn { position:absolute; inset-inline-end:10px; background:none; border:none; color:var(--smp-muted); cursor:pointer; padding:6px; border-radius:8px; display:flex; align-items:center; justify-content:center; transition:all .15s; }
      .eye-btn:hover { color:var(--smp-text); background:var(--smp-surface); }
      .strength-meter { display:flex; align-items:center; gap:8px; }
      .strength-bar { flex:1; height:4px; border-radius:999px; background:var(--smp-border); overflow:hidden; }
      .strength-fill { height:100%; border-radius:inherit; background:var(--smp-danger); transition:width .3s, background .3s; }
      .strength-fill.medium { background:var(--smp-warning); }
      .strength-fill.strong { background:var(--smp-success); }
      .strength-label { font-size:.75rem; font-weight:700; color:var(--smp-danger); white-space:nowrap; }
      .strength-label.medium { color:var(--smp-warning); }
      .strength-label.strong { color:var(--smp-success); }
      .smp-field option { font-weight:600; padding:8px; }
      .actions { display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap; }
      .required-badge { color:var(--smp-danger); font-size:.75rem; vertical-align:super; }
      .summary { padding:16px; display:grid; gap:10px; background:var(--smp-surface-soft); border-radius:14px; }
      .summary-row { display:flex; justify-content:space-between; font-size:.95rem; }
      .summary-row span { color:var(--smp-text-secondary); }
      .summary-row strong { color:var(--smp-text); }
      .summary-section-label { font-size:.82rem; font-weight:900; color:var(--smp-primary); text-transform:uppercase; letter-spacing:.06em; }
      .summary-divider { border:none; border-top:1px solid var(--smp-border); margin:4px 0; }
      .summary-flag { font-size:1.25rem; line-height:1; vertical-align:middle; margin-inline-end:4px; }
      .location-card { display:grid; gap:12px; padding:16px; border:1px solid var(--smp-border); border-radius:16px; background:var(--smp-surface-soft); }
      .location-card-head { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
      .location-card-title { font-weight:900; font-size:.9rem; color:var(--smp-text); }
      .location-badge { font-size:.7rem; text-transform:uppercase; letter-spacing:.05em; }
      .home-card { border-style:dashed; background:transparent; }
      .home-badge { color:var(--smp-text-secondary); }
      .location-hint { margin:0; font-size:.82rem; }
      .aisle-head { font-weight:900; font-size:.85rem; color:var(--smp-text); margin-top:2px; }
      .aisle-list { display:grid; gap:8px; }
      .aisle-row { display:grid; grid-template-columns:auto 1fr auto; gap:8px; align-items:center; }
      .aisle-row .smp-field, .aisle-row input { width:100%; }
      .aisle-mark { width:8px; height:8px; border-radius:999px; background:var(--smp-primary); box-shadow:0 0 0 3px var(--smp-primary-soft); }
      .aisle-remove { background:var(--smp-danger-soft); color:var(--smp-danger); border:none; width:30px; height:30px; border-radius:10px; cursor:pointer; font-size:.85rem; display:flex; align-items:center; justify-content:center; transition:all .15s; }
      .aisle-remove:hover { background:var(--smp-danger); color:#fff; }
      .smp-action-tertiary { align-self:flex-start; background:transparent; border:1px dashed var(--smp-primary); color:var(--smp-primary); border-radius:12px; padding:8px 14px; font-weight:800; cursor:pointer; transition:all .15s; }
      .smp-action-tertiary:hover { background:var(--smp-primary-soft); }
      .location-tree { display:grid; gap:6px; }
      .tree-root { display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:12px; background:var(--smp-surface); border:1px solid var(--smp-border); }
      .tree-root.home { border-style:dashed; }
      .tree-children { display:grid; gap:4px; padding-inline-start:10px; }
      .tree-child { display:flex; align-items:center; gap:8px; padding:4px 10px; color:var(--smp-text); font-weight:700; font-size:.9rem; }
      .tree-connector { width:14px; height:1px; background:var(--smp-border); display:inline-block; flex:none; }
      .error { color:var(--smp-danger); background:var(--smp-danger-soft); border-radius:10px; padding:10px 12px; font-weight:850; }
      .waiting { color:var(--smp-primary); background:var(--smp-primary-soft); border-radius:10px; padding:10px 12px; font-weight:850; text-align:center; }
      .spinner { animation:spin .6s linear infinite; display:inline-block; vertical-align:middle; margin-inline-end:6px; }
      @keyframes spin { to { transform:rotate(360deg); } }
      :host-context(html.rtl) .setup-page { grid-template-columns:1.18fr .82fr; background:radial-gradient(circle at top left, rgba(29,78,216,.16), transparent 36%), var(--smp-bg); }
      :host-context(html.rtl) .hero { order:2; }
      :host-context(html.rtl) .wizard { order:1; }
      @media (max-width: 980px) { .setup-page { grid-template-columns:1fr; padding:22px; } .hero { position:static; } .two { grid-template-columns:1fr; } }
    `,
  ],
})
export class SetupWizardPage implements OnInit {
  readonly flagForCountry = flagForCountry;
  readonly trackByIndex = (i: number) => i;
  private readonly configService = inject(LocalConfigService);
  private readonly setup = inject(SetupRepository);
  private readonly health = inject(BackendHealthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);
  private readonly translationService = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly currentStep = signal<WizardStep>(1);
  readonly backendReady = this.health.isConnected;
  readonly backendConnecting = computed(() => !this.backendReady() && !this.health.isOffline());
  readonly backendOffline = computed(() => !this.backendReady() && this.health.isOffline());

  private lastHealthState: BackendHealthState = 'UNKNOWN';

  private readonly healthEffect = effect(() => {
    const s = this.health.state();
    if ((this.lastHealthState === 'FAILED' || this.lastHealthState === 'UNKNOWN') && s === 'READY') {
      this.error.set(null);
    }
    this.lastHealthState = s;
  }, { allowSignalWrites: true });

  readonly countries: { code: string; name: string; flag: string }[] = [
    { code: 'TN', name: 'Tunisie', flag: flagForCountry('TN') },
    { code: 'DZ', name: 'Algérie', flag: flagForCountry('DZ') },
    { code: 'MA', name: 'Maroc', flag: flagForCountry('MA') },
    { code: 'LY', name: 'Libye', flag: flagForCountry('LY') },
    { code: 'EG', name: 'Égypte', flag: flagForCountry('EG') },
    { code: 'MR', name: 'Mauritanie', flag: flagForCountry('MR') },
    { code: 'FR', name: 'France', flag: flagForCountry('FR') },
    { code: 'BE', name: 'Belgique', flag: flagForCountry('BE') },
    { code: 'CH', name: 'Suisse', flag: flagForCountry('CH') },
    { code: 'CA', name: 'Canada', flag: flagForCountry('CA') },
    { code: 'US', name: 'États-Unis', flag: flagForCountry('US') },
    { code: 'GB', name: 'Royaume-Uni', flag: flagForCountry('GB') },
    { code: 'DE', name: 'Allemagne', flag: flagForCountry('DE') },
    { code: 'IT', name: 'Italie', flag: flagForCountry('IT') },
    { code: 'ES', name: 'Espagne', flag: flagForCountry('ES') },
    { code: 'SA', name: 'Arabie saoudite', flag: flagForCountry('SA') },
    { code: 'AE', name: 'Émirats arabes unis', flag: flagForCountry('AE') },
    { code: 'QA', name: 'Qatar', flag: flagForCountry('QA') },
    { code: 'KW', name: 'Koweït', flag: flagForCountry('KW') },
    { code: 'SN', name: 'Sénégal', flag: flagForCountry('SN') },
    { code: 'CI', name: 'Côte d\'Ivoire', flag: flagForCountry('CI') },
    { code: 'CM', name: 'Cameroun', flag: flagForCountry('CM') },
    { code: 'NG', name: 'Nigeria', flag: flagForCountry('NG') },
    { code: 'ZA', name: 'Afrique du Sud', flag: flagForCountry('ZA') },
  ];

  companyName = '';
  storeName = '';
  address = '';
  phone = '';
  vatRate = 19;
  country = 'TN';
  language = 'fr';

  adminName = '';
  adminUsername = '';
  adminPassword = '';
  passwordVisible = false;

  storeLocationName = '';
  aisles: { label: string }[] = [];

  get displayStoreName(): string {
    return this.storeLocationName.trim() || this.storeName.trim() || this.companyName.trim() || 'MAGASIN';
  }

  get passwordStrength(): 'weak' | 'medium' | 'strong' {
    const pwd = this.adminPassword;
    if (pwd.length < 6) return 'weak';
    if (pwd.length >= 10 && /[a-z]/.test(pwd) && /[A-Z]/.test(pwd) && /\d/.test(pwd)) return 'strong';
    if (pwd.length >= 8 && /[a-zA-Z]/.test(pwd) && /\d/.test(pwd)) return 'medium';
    return 'weak';
  }

  get passwordStrengthPct(): number {
    const pwd = this.adminPassword;
    if (pwd.length === 0) return 0;
    if (pwd.length >= 10 && /[a-z]/.test(pwd) && /[A-Z]/.test(pwd) && /\d/.test(pwd)) return 100;
    if (pwd.length >= 8 && /[a-zA-Z]/.test(pwd) && /\d/.test(pwd)) return 66;
    if (pwd.length >= 6) return 33;
    return 10;
  }

  get passwordStrengthLabel(): string {
    const pwd = this.adminPassword;
    switch (this.passwordStrength) {
      case 'strong': return this.translate.instant('setup_wizard.password_strong');
      case 'medium': return this.translate.instant('setup_wizard.password_medium');
      default: return pwd.length < 6 ? this.translate.instant('setup_wizard.password_too_short') : this.translate.instant('setup_wizard.password_weak');
    }
  }

  constructor() {
    this.restoreDraft();
  }

  ngOnInit(): void {
    this.restoreDraft();
  }

  stepTitle(): string {
    const titles: Record<WizardStep, string> = {
      1: this.translate.instant('setup_wizard.step_1_page_title'),
      2: this.translate.instant('setup_wizard.step_2_page_title'),
      3: this.translate.instant('setup_wizard.step_3_page_title'),
      4: this.translate.instant('setup_wizard.step_4_page_title'),
    };
    return titles[this.currentStep()];
  }

  stepDesc(): string {
    const descs: Record<WizardStep, string> = {
      1: this.translate.instant('setup_wizard.step_1_page_desc'),
      2: this.translate.instant('setup_wizard.step_2_page_desc'),
      3: this.translate.instant('setup_wizard.step_3_page_desc'),
      4: this.translate.instant('setup_wizard.step_4_page_desc'),
    };
    return descs[this.currentStep()];
  }

  onCountryChange(countryCode: string): void {
    const matched = currencyForCountry(countryCode);
    this.currency = matched ?? '';
    this.vatRate = vatForCountry(countryCode);
  }

  currency: string = currencyForCountry(this.country) ?? 'TND';

  get stepProgressPct(): number {
    return (this.currentStep() / 4) * 100;
  }

  prevStep(): void {
    if (this.loading()) return;
    this.currentStep.update(s => Math.max(1, s - 1) as WizardStep);
    this.error.set(null);
    this.fieldErrors.set({});
  }

  clearFieldError(field: string): void {
    this.fieldErrors.update(e => { const c = { ...e }; delete c[field]; return c; });
  }

  fieldError(field: string): string | undefined {
    return this.fieldErrors()[field];
  }

  isFieldInvalid(field: string, control: NgModel, form: NgForm): boolean {
    return !!this.fieldError(field) || (control.invalid === true && (control.touched || form.submitted));
  }

  fieldErrorMessage(field: string, control: NgModel, form: NgForm): string | null {
    const explicitError = this.fieldError(field);
    if (explicitError) return explicitError;
    if (!control.invalid || (!control.touched && !form.submitted)) return null;
    if (control.errors?.['required']) {
      const key = field === 'company' ? 'setup_wizard.error_company' : 'form.error.required';
      return this.translate.instant(key);
    }
    return this.translate.instant('form.error.invalid');
  }

  countryName(code: string): string {
    return this.countries.find(c => c.code === code)?.name ?? code;
  }

  onFormSubmit(form: NgForm): void {
    if (this.loading() || (this.currentStep() !== 3 && !this.backendReady())) return;
    if (this.currentStep() === 1 && form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    if (this.currentStep() === 1) this.submitStep1();
    else if (this.currentStep() === 2) this.submitStep2();
    else if (this.currentStep() === 3) this.submitStep3();
    else this.submitStep4();
  }

  addAisle(): void {
    this.aisles = [...this.aisles, { label: '' }];
  }

  removeAisle(index: number): void {
    if (this.loading()) return;
    this.aisles = this.aisles.filter((_, i) => i !== index);
  }

  updateAisles(): void {
    // ngModel mute la référence des objets ; on force la détection OnPush
    this.aisles = [...this.aisles];
  }

  private aisleLabels(): string[] {
    return this.aisles
      .map(a => a.label.trim())
      .filter(l => l.length > 0);
  }

  submitStep1(): void {
    if (this.loading()) return;
    if (!this.backendReady()) {
      this.error.set(this.translate.instant('setup_wizard.waiting_backend'));
      return;
    }
    if (!this.companyName.trim()) {
      this.fieldErrors.set({ company: this.translate.instant('setup_wizard.error_company') });
      return;
    }
    if (!this.currency || !getCurrency(this.currency)) {
      this.error.set(this.translate.instant('setup_wizard.error_currency'));
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    this.setup.setupCompany({
      companyName: this.companyName.trim(),
      storeName: this.storeName.trim() || undefined,
      address: this.address.trim() || undefined,
      phone: this.phone.trim() || undefined,
      vatRate: this.vatRate,
      country: this.country,
      currency: this.currency,
      language: this.language,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: () => {
        this.translationService.setLanguage(this.language);
        this.currentStep.set(2);
        this.saveDraft();
      },
      error: (err) => this.error.set(err?.error?.message || err.message || this.translate.instant('error.default_title')),
    });
  }

  submitStep2(): void {
    if (this.loading()) return;
    if (!this.backendReady()) {
      this.error.set(this.translate.instant('setup_wizard.waiting_backend'));
      return;
    }
    if (!this.adminUsername.trim()) {
      this.fieldErrors.set({ username: this.translate.instant('setup_wizard.error_username') });
      return;
    }
    if (!this.adminPassword.trim() || this.adminPassword.length < 6) {
      this.fieldErrors.set({ password: this.translate.instant('setup_wizard.error_password') });
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    this.setup.setupAdmin({
      username: this.adminUsername.trim(),
      password: this.adminPassword,
      fullName: this.adminName.trim() || undefined,
      preferredLanguage: this.language,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: () => {
        this.currentStep.set(3);
        this.saveDraft();
      },
      error: (err) => this.error.set(err?.error?.message || err.message || this.translate.instant('error.default_title')),
    });
  }

  submitStep3(): void {
    if (this.loading()) return;
    if (!this.displayStoreName.trim()) {
      this.fieldErrors.set({ storeLocation: this.translate.instant('setup_wizard.error_store_location') });
      return;
    }
    this.error.set(null);
    this.fieldErrors.set({});
    this.currentStep.set(4);
    this.saveDraft();
  }

  submitStep4(): void {
    if (this.loading()) return;
    if (!this.backendReady()) {
      this.error.set(this.translate.instant('setup_wizard.waiting_backend'));
      return;
    }
    if (!this.currency || !getCurrency(this.currency)) {
      this.error.set(this.translate.instant('setup_wizard.error_currency'));
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.setup.setupLocation({
      locationType: 'MAGASIN',
      storeName: this.displayStoreName,
      aisles: this.aisleLabels(),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.setup.finalizeSetup().pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.loading.set(false)),
        ).subscribe({
          next: () => {
            this.configService.markSetupCompleted({
              country: this.country,
              currency: this.currency,
              language: this.language,
              vatRate: this.vatRate,
            });
            localStorage.setItem('smp.welcome.company', this.companyName.trim());
            localStorage.removeItem(DRAFT_KEY);
            void this.router.navigate(['/login']);
          },
          error: (err) => this.error.set(err?.error?.message || err.message || this.translate.instant('error.default_title')),
        });
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || err.message || this.translate.instant('error.default_title'));
      },
    });
  }

  private saveDraft(): void {
    const draft: SetupDraft = {
      step: this.currentStep(),
      companyName: this.companyName,
      storeName: this.storeName,
      address: this.address,
      phone: this.phone,
      vatRate: this.vatRate,
      country: this.country,
      currency: this.currency,
      language: this.language,
      adminName: this.adminName,
      adminUsername: this.adminUsername,
      storeLocationName: this.storeLocationName,
      aisles: this.aisleLabels(),
    };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch { /* quota exceeded — non-fatal */ }
  }

  private restoreDraft(): void {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const draft: SetupDraft = JSON.parse(raw);
      this.companyName = draft.companyName || '';
      this.storeName = draft.storeName || '';
      this.address = draft.address || '';
      this.phone = draft.phone || '';
      this.vatRate = draft.vatRate ?? 19;
      this.country = draft.country || 'TN';
      if (draft.currency !== undefined && draft.currency !== null) {
        this.currency = draft.currency;
      } else {
        this.currency = draft.country ? (currencyForCountry(draft.country) ?? '') : (currencyForCountry(this.country) ?? '');
      }
      this.language = draft.language || 'fr';
      this.adminName = draft.adminName || '';
      this.adminUsername = draft.adminUsername || '';
      this.storeLocationName = draft.storeLocationName || this.storeName || this.companyName;
      if (Array.isArray(draft.aisles)) {
        this.aisles = draft.aisles.filter((a: string) => typeof a === 'string').map((a: string) => ({ label: a }));
      }
      if (draft.step >= 1 && draft.step <= 4) {
        // Migration v2 → v3 : l'ancien step 3 (Résumé) devient le step 4 (Aperçu/Finalisation)
        const migrated = draft.step === 3 ? 4 : draft.step;
        this.currentStep.set(migrated as WizardStep);
      }
    } catch { /* invalid draft — ignore */ }
  }
}
