import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DigitalStampService } from '../../../core/services/digital-stamp/digital-stamp.service';
import { DigitalStampConfig } from '../../../core/services/digital-stamp/digital-stamp.model';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';

@Component({
  selector: 'app-digital-stamp-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, ConfirmModalComponent],
  template: `
    <article class="stamp-config">
      <div class="stamp-config-body">
        <section class="stamp-group">
          <img src="assets/config/icon_cachet.ico" class="group-icon" alt="" />
          <div class="group-head">
            <h4>{{ 'settings.stamp_group_company' | translate }}</h4>
            <p>{{ 'settings.stamp_group_company_desc' | translate }}</p>
          </div>
          <div class="group-fields">
            <label>
              <span>{{ 'settings.stamp_company_name_label' | translate }}</span>
              <input [(ngModel)]="config.companyName" name="companyName" (input)="onChange()" [placeholder]="'settings.stamp_company_name_ph' | translate" />
            </label>
            <label>
              <span>{{ 'settings.stamp_address_label' | translate }}</span>
              <input [(ngModel)]="config.companyAddress" name="companyAddress" (input)="onChange()" [placeholder]="'settings.stamp_address_ph' | translate" />
            </label>
            <div class="field-row">
              <label>
                <span>{{ 'settings.stamp_phone_label' | translate }}</span>
                <input [(ngModel)]="config.companyPhone" name="companyPhone" (input)="onChange()" [placeholder]="'settings.stamp_phone_ph' | translate" />
              </label>
              <label>
                <span>{{ 'settings.stamp_email_label' | translate }}</span>
                <input [(ngModel)]="config.companyEmail" name="companyEmail" (input)="onChange()" [placeholder]="'settings.stamp_email_ph' | translate" />
              </label>
            </div>
          </div>
        </section>

        <section class="stamp-group">
          <span class="group-icon">📋</span>
          <div class="group-head">
            <h4>{{ 'settings.stamp_group_tax' | translate }}</h4>
            <p>{{ 'settings.stamp_group_tax_desc' | translate }}</p>
          </div>
          <div class="group-fields">
            <div class="field-row triple">
              <label>
                <span>{{ 'settings.stamp_tax_id_label' | translate }}</span>
                <input [(ngModel)]="config.taxId" name="taxId" (input)="onChange()" [placeholder]="'settings.stamp_tax_id_ph' | translate" />
              </label>
              <label>
                <span>{{ 'settings.stamp_siret_label' | translate }}</span>
                <input [(ngModel)]="config.siret" name="siret" (input)="onChange()" [placeholder]="'settings.stamp_siret_ph' | translate" />
              </label>
              <label>
                <span>{{ 'settings.stamp_vat_number_label' | translate }}</span>
                <input [(ngModel)]="config.vatNumber" name="vatNumber" (input)="onChange()" [placeholder]="'settings.stamp_vat_number_ph' | translate" />
              </label>
            </div>
          </div>
        </section>

        <section class="stamp-group">
          <span class="group-icon">🏦</span>
          <div class="group-head">
            <h4>{{ 'settings.stamp_group_bank' | translate }}</h4>
            <p>{{ 'settings.stamp_group_bank_desc' | translate }}</p>
          </div>
          <div class="group-fields">
            <div class="field-row">
              <label>
                <span>{{ 'settings.stamp_bank_name_label' | translate }}</span>
                <input [(ngModel)]="config.bankName" name="bankName" (input)="onChange()" [placeholder]="'settings.stamp_bank_name_ph' | translate" />
              </label>
              <label>
                <span>{{ 'settings.stamp_bic_label' | translate }}</span>
                <input [(ngModel)]="config.bankBic" name="bankBic" (input)="onChange()" [placeholder]="'settings.stamp_bic_ph' | translate" />
              </label>
            </div>
            <label>
              <span>{{ 'settings.stamp_iban_label' | translate }}</span>
              <input [(ngModel)]="config.bankIban" name="bankIban" (input)="onChange()" [placeholder]="'settings.stamp_iban_ph' | translate" />
            </label>
          </div>
        </section>

        <section class="stamp-group">
          <span class="group-icon">🎨</span>
          <div class="group-head">
            <h4>{{ 'settings.stamp_group_display' | translate }}</h4>
            <p>{{ 'settings.stamp_group_display_desc' | translate }}</p>
          </div>
          <div class="group-fields">
            <div class="field-row triple">
              <label>
                <span>{{ 'settings.stamp_position_label' | translate }}</span>
                <select [(ngModel)]="config.stampPosition" name="stampPosition" (change)="onChange()">
                  <option value="top-left">{{ 'settings.stamp_pos_top_left' | translate }}</option>
                  <option value="top-right">{{ 'settings.stamp_pos_top_right' | translate }}</option>
                  <option value="bottom-left">{{ 'settings.stamp_pos_bottom_left' | translate }}</option>
                  <option value="bottom-right">{{ 'settings.stamp_pos_bottom_right' | translate }}</option>
                  <option value="center">{{ 'settings.stamp_pos_center' | translate }}</option>
                </select>
              </label>
              <label>
                <span>{{ 'settings.stamp_size_label' | translate }}</span>
                <select [(ngModel)]="config.stampSize" name="stampSize" (change)="onChange()">
                  <option value="small">{{ 'settings.stamp_size_small' | translate }}</option>
                  <option value="medium">{{ 'settings.stamp_size_medium' | translate }}</option>
                  <option value="large">{{ 'settings.stamp_size_large' | translate }}</option>
                </select>
              </label>
              <label>
                <span>{{ 'settings.stamp_opacity_label' | translate }}</span>
                <div class="range-wrap">
                  <input type="range" [(ngModel)]="config.stampOpacity" name="stampOpacity" min="0.1" max="1" step="0.1" (input)="onChange()" />
                  <output>{{ (config.stampOpacity * 100) | number:'1.0-0' }}%</output>
                </div>
              </label>
            </div>
            <div class="field-row">
              <label class="toggle-row">
                <input type="checkbox" [(ngModel)]="config.includeQrCode" name="includeQrCode" (change)="onChange()" />
                <span>{{ 'settings.stamp_include_qr' | translate }}</span>
              </label>
              <label class="toggle-row">
                <input type="checkbox" [(ngModel)]="config.includeBarcode" name="includeBarcode" (change)="onChange()" />
                <span>{{ 'settings.stamp_include_barcode' | translate }}</span>
              </label>
            </div>
            <label>
              <span>{{ 'settings.stamp_custom_text_label' | translate }}</span>
              <input [(ngModel)]="config.customText" name="customText" (input)="onChange()" [placeholder]="'settings.stamp_custom_text_ph' | translate" />
            </label>
            <label>
              <span>{{ 'settings.stamp_footer_text_label' | translate }}</span>
              <input [(ngModel)]="config.footerText" name="footerText" (input)="onChange()" [placeholder]="'settings.stamp_footer_text_ph' | translate" />
            </label>
          </div>
        </section>
      </div>

      <aside class="stamp-preview-panel">
        <div class="preview-head">
          <span class="smp-pill">{{ 'settings.stamp_preview' | translate }}</span>
          <button type="button" class="smp-action-secondary tight" (click)="toggleEnabled()">
            {{ (config.enabled ? 'settings.stamp_active' : 'settings.stamp_inactive') | translate }}
          </button>
        </div>
        <div class="preview-stage" [class.disabled]="!config.enabled">
          <div class="preview-canvas">
            @if (config.enabled) {
              <div class="digital-stamp {{ previewPositionClass }} {{ previewSizeClass }}" [style.opacity]="config.stampOpacity">
                <img *ngIf="config.logoUrl" [src]="config.logoUrl" alt="Logo" class="stamp-logo" />
                <div class="stamp-content">
                  <h4>{{ config.companyName || 'Company' }}</h4>
                  <p *ngIf="config.companyAddress">{{ config.companyAddress }}</p>
                  <p *ngIf="config.companyPhone">Tel: {{ config.companyPhone }}</p>
                  <p *ngIf="config.companyEmail">Email: {{ config.companyEmail }}</p>
                  <p *ngIf="config.taxId">Matricule fiscale: {{ config.taxId }}</p>
                  <p *ngIf="config.siret">SIRET: {{ config.siret }}</p>
                  <p *ngIf="config.vatNumber">TVA: {{ config.vatNumber }}</p>
                  <p *ngIf="config.customText" class="custom-text">{{ config.customText }}</p>
                </div>
                <img *ngIf="config.signatureUrl" [src]="config.signatureUrl" alt="Signature" class="stamp-signature" />
                <p *ngIf="config.footerText" class="footer-text">{{ config.footerText }}</p>
              </div>
            }
          </div>
        </div>
        <div class="preview-actions">
          <button class="smp-action-secondary" type="button" (click)="reset()">{{ 'settings.stamp_reset_btn' | translate }}</button>
          <span class="dirty-badge" *ngIf="dirty()">{{ 'settings.stamp_dirty_label' | translate }}</span>
          <button class="smp-action-primary" type="button" [disabled]="!dirty()" (click)="save()">{{ 'settings.stamp_save_btn' | translate }}</button>
        </div>
      </aside>

      @if (showResetConfirm()) {
        <app-confirm-modal
          [isOpen]="showResetConfirm()"
          [title]="'settings.stamp_reset_confirm_title' | translate"
          [message]="'settings.stamp_reset_confirm_msg' | translate"
          [confirmLabel]="'settings.stamp_reset_btn' | translate"
          tone="danger"
          (confirm)="doReset()"
          (cancel)="showResetConfirm.set(false)"
        />
      }
    </article>
  `,
  styles: [`
    .stamp-config { display:grid; grid-template-columns:1fr 320px; gap:var(--smp-space-5); align-items:start; }
    .stamp-config-body { display:grid; gap:var(--smp-space-4); }
    .stamp-group { display:grid; grid-template-columns:auto 1fr; gap:var(--smp-space-3); border:1px solid var(--smp-border); border-radius:18px; background:var(--smp-surface-soft); padding:var(--smp-space-4); }
    .group-icon { width:40px; height:40px; object-fit:contain; border-radius:13px; background:var(--smp-primary-soft); padding:var(--smp-space-2); }
    .group-head h4 { margin:0 0 4px; font-size:1.05rem; letter-spacing:-.03em; color:var(--smp-text); }
    .group-head p { margin:0; color:var(--smp-muted); font-size:.82rem; line-height:1.4; }
    .group-fields { grid-column:1 / -1; display:grid; gap:11px; padding-top:6px; }
    .field-row { display:grid; grid-template-columns:1fr 1fr; gap:11px; }
    .field-row.triple { grid-template-columns:1fr 1fr 1fr; }
    label { display:grid; gap:6px; font-weight:850; color:var(--smp-text); }
    label span { color:var(--smp-muted); font-size:.8rem; }
    input, select { width:100%; border:1px solid var(--smp-border); background:var(--smp-surface); color:var(--smp-text); border-radius:13px; padding:10px 11px; outline:0; font-weight:800; font-size:.85rem; }
    input:focus, select:focus { border-color:var(--smp-primary); box-shadow:0 0 0 3px var(--smp-primary-soft); }
    .range-wrap { display:grid; grid-template-columns:1fr auto; gap:var(--smp-space-2); align-items:center; }
    .range-wrap input { padding:0; }
    .range-wrap output { min-width:38px; text-align:center; font-weight:900; color:var(--smp-primary); }
    .toggle-row { display:grid; grid-template-columns:auto 1fr; align-items:center; gap:10px; padding:var(--smp-space-3); border:1px solid var(--smp-border); border-radius:13px; background:var(--smp-surface); cursor:pointer; }
    .toggle-row input { width:auto; }
    .stamp-preview-panel { display:grid; gap:14px; position:sticky; top:16px; }
    .preview-head { display:flex; justify-content:space-between; align-items:center; gap:10px; }
    .preview-stage { border:1px solid var(--smp-border); border-radius:18px; background:white; min-height:260px; padding:var(--smp-space-5); position:relative; overflow:hidden; }
    .preview-stage.disabled { opacity:.3; }
    .preview-canvas { position:relative; width:100%; height:100%; min-height:220px; }
    :host ::ng-deep .preview-canvas .digital-stamp { max-width:100% !important; position:relative !important; top:auto !important; inset-inline-start:auto !important; bottom:auto !important; inset-inline-end:auto !important; transform:none !important; }
    .preview-actions { display:flex; gap:10px; justify-content:flex-end; }
    .tight { padding:6px 10px; font-size:var(--smp-text-sm); }
    .dirty-badge { align-self:center; border-radius:999px; padding:5px 10px; font-size:var(--smp-text-xs); font-weight:900; background:var(--smp-warning-soft); color:var(--smp-warning); }
    @media(max-width:1180px) { .stamp-config { grid-template-columns:1fr; } .field-row, .field-row.triple { grid-template-columns:1fr; } .stamp-preview-panel { position:static; } }
  `]
})
export class DigitalStampConfigComponent {
  private readonly stampService = inject(DigitalStampService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  readonly trackByIndex = (i: number) => i;

  config: DigitalStampConfig = { ...this.stampService.getConfig() };
  private savedSnapshot = JSON.stringify(this.config);
  readonly dirty = signal(false);
  readonly showResetConfirm = signal(false);

  onChange(): void {
    this.dirty.set(JSON.stringify(this.config) !== this.savedSnapshot);
  }

  previewPositionClass(): string {
    return this.stampService.getPositionClass(this.config.stampPosition);
  }

  previewSizeClass(): string {
    return this.stampService.getSizeClass(this.config.stampSize);
  }

  toggleEnabled(): void {
    this.config.enabled = !this.config.enabled;
    this.persist();
  }

  save(): void {
    this.persist();
    this.toast.success(this.translate.instant('settings.stamp_saved_title'));
  }

  reset(): void {
    this.showResetConfirm.set(true);
  }

  doReset(): void {
    this.showResetConfirm.set(false);
    this.stampService.resetConfig();
    this.config = { ...this.stampService.getConfig() };
    this.savedSnapshot = JSON.stringify(this.config);
    this.dirty.set(false);
    this.toast.success(this.translate.instant('settings.stamp_reset_success'));
  }

  private persist(): void {
    this.stampService.setConfig(this.config);
    this.savedSnapshot = JSON.stringify(this.config);
    this.dirty.set(false);
  }
}

