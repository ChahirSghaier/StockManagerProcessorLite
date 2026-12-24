import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { ToastService } from '../../../core/services/toast.service';
import { ReceivingService } from '../../stock/services/receiving.service';
import { SupplierResponse } from '../../stock/models/receiving.model';
import { isValidTaxId, normalizeTaxId, taxIdErrorKey } from '../../../shared/business-validation/tax-id.rules';

interface SupplierEdit {
  id?: string;
  name: string;
  code: string;
  matriculeFiscal: string;
  contactEmail: string;
  phone: string;
  active: boolean;
}

@Component({
  selector: 'app-admin-suppliers-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, PageHeaderComponent, SkeletonListComponent, EmptyStateComponent, ErrorStateComponent, ConfirmModalComponent, TranslatePipe],
  template: `
    <div class="supplier-page">
    <app-page-header
      [eyebrow]="'admin.suppliers.eyebrow' | translate"
      [title]="'admin.suppliers.title' | translate"
      [description]="'admin.suppliers.description' | translate"
    >
      <button class="smp-action-primary new-supplier-cta" type="button" (click)="startNew()" [disabled]="editing()">
        <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>
        {{ 'admin.suppliers.add_btn' | translate }}
      </button>
    </app-page-header>

    <app-error-state
      *ngIf="error() as err"
      [title]="'admin.suppliers.error_title' | translate"
      [description]="err"
      [retryLabel]="'admin.suppliers.retry_btn' | translate"
      (retry)="load()"
    />

    <ng-container *ngIf="!error()">
    <!-- FILTER BAR -->
    <section class="supplier-toolbar smp-card" *ngIf="!editing()">
      <div class="toolbar-intro">
        <h2><img src="assets/files/fournisseur.svg" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" />{{ 'admin.suppliers.title' | translate }}</h2>
        <strong class="filter-count">{{ totalElements() }} <span>{{ 'admin.suppliers.total' | translate }}</span></strong>
      </div>
      <div class="filter-bar">
      <div class="filter-group">
        <button type="button" class="filter-chip" [class.active]="activeFilter() === null" [attr.aria-pressed]="activeFilter() === null" (click)="setActiveFilter(null)">
          {{ 'admin.suppliers.filter_all' | translate }}
        </button>
        <button type="button" class="filter-chip" [class.active]="activeFilter() === true" [attr.aria-pressed]="activeFilter() === true" (click)="setActiveFilter(true)">
          {{ 'admin.suppliers.filter_active' | translate }}
        </button>
        <button type="button" class="filter-chip" [class.active]="activeFilter() === false" [attr.aria-pressed]="activeFilter() === false" (click)="setActiveFilter(false)">
          {{ 'admin.suppliers.filter_inactive' | translate }}
        </button>
      </div>
      </div>
    </section>

    <!-- FORM -->
    <section class="supplier-form smp-card" *ngIf="editing() as edit">
      <div class="form-heading">
        <span class="form-heading-mark" aria-hidden="true">{{ edit.id ? '↗' : '+' }}</span>
        <div>
          <span class="form-kicker">{{ 'admin.suppliers.eyebrow' | translate }}</span>
          <h3><img src="assets/files/fournisseur.svg" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" />{{ edit.id ? ('admin.suppliers.edit_title' | translate) : ('admin.suppliers.new_title' | translate) }}</h3>
        </div>
      </div>

      <!-- SECTION: Required -->
      <div class="form-section">
        <span class="form-section-label">{{ 'admin.suppliers.section_required' | translate }}</span>
        <div class="form-grid">
          <label class="field-required"><span>{{ 'admin.suppliers.name' | translate }} *</span>
            <input type="text" [(ngModel)]="edit.name" name="name" required
              [attr.aria-invalid]="!edit.name.trim()" autocomplete="organization" /></label>
          <label class="field-required"><span>{{ 'admin.suppliers.code' | translate }} *</span>
            <input type="text" [(ngModel)]="edit.code" name="code" required
              [attr.aria-invalid]="!edit.code.trim()" autocomplete="off" /></label>
          <label class="tax-id-field field-required"><span>{{ 'admin.suppliers.tax_id' | translate }} *</span>
            <input type="text" [(ngModel)]="edit.matriculeFiscal" name="matriculeFiscal" [attr maxlength]="32"
              [class.input-valid]="taxIdValid(edit.matriculeFiscal)"
              [class.input-invalid]="edit.matriculeFiscal !== undefined && edit.matriculeFiscal !== '' && !taxIdValid(edit.matriculeFiscal)"
              [attr.aria-invalid]="edit.matriculeFiscal !== undefined && edit.matriculeFiscal !== '' && !taxIdValid(edit.matriculeFiscal)"
              [attr.aria-describedby]="'tax-id-hint tax-id-rules'"
              placeholder="1234567A" autocomplete="off" />
            <small class="field-hint" id="tax-id-hint">{{ 'admin.suppliers.tax_id_hint' | translate }}</small>
            <small class="field-format" id="tax-id-rules">{{ 'admin.suppliers.tax_id_format' | translate }}</small>
            <small class="field-error" *ngIf="edit.matriculeFiscal !== undefined && edit.matriculeFiscal !== '' && !taxIdValid(edit.matriculeFiscal)" role="alert">{{ taxIdError(edit.matriculeFiscal) | translate }}</small>
            <small class="field-success" *ngIf="taxIdValid(edit.matriculeFiscal)">{{ 'admin.suppliers.tax_id_valid' | translate }}</small>
            <small class="field-normalized" *ngIf="edit.matriculeFiscal && needsNormalization(edit.matriculeFiscal)">
              {{ 'admin.suppliers.tax_id_will_normalize' | translate }}: <strong>{{ normalizeTaxId(edit.matriculeFiscal) }}</strong>
            </small>
            <small class="field-warning" *ngIf="edit.id && originalTaxId() && edit.matriculeFiscal && edit.matriculeFiscal.trim().toUpperCase() !== originalTaxId()">
              {{ 'admin.suppliers.tax_id_changed' | translate }}
            </small>
          </label>
        </div>
      </div>

      <!-- SECTION: Contact -->
      <div class="form-section">
        <span class="form-section-label">{{ 'admin.suppliers.section_contact' | translate }}</span>
        <div class="form-grid form-grid-2">
          <label><span>{{ 'admin.suppliers.email' | translate }}</span>
            <input type="email" [(ngModel)]="edit.contactEmail" name="contactEmail" autocomplete="email" /></label>
          <label><span>{{ 'admin.suppliers.phone' | translate }}</span>
            <input type="tel" [(ngModel)]="edit.phone" name="phone" autocomplete="tel" /></label>
        </div>
      </div>

      <!-- SECTION: State -->
      <div class="form-section">
        <span class="form-section-label">{{ 'admin.suppliers.section_state' | translate }}</span>
        <label class="checkbox-label">
          <input type="checkbox" [(ngModel)]="edit.active" name="active" />
          <span>{{ 'admin.suppliers.active' | translate }}</span>
        </label>
      </div>

      <div class="form-actions">
        <button class="smp-action-secondary" type="button" (click)="promptCancelEdit()">{{ 'admin.suppliers.cancel' | translate }}</button>
        <button class="smp-action-primary" type="button" (click)="save()" [disabled]="saving() || !canSave(edit)">
          <span *ngIf="!saving() && canSave(edit)">✓ </span>{{ saving() ? ('admin.suppliers.saving' | translate) : ('admin.suppliers.save_btn' | translate) }}
        </button>
      </div>
    </section>

    <!-- LIST -->
    <section class="supplier-list smp-card" *ngIf="!editing()">
      <app-skeleton-list *ngIf="loading()" variant="table-row" [rows]="6" />
      <app-empty-state *ngIf="!loading() && suppliers().length === 0"
        icon="box" [title]="'admin.suppliers.empty_title' | translate"
        [description]="'admin.suppliers.empty_desc' | translate">
        <button class="smp-action-primary new-supplier-cta" type="button" (click)="startNew()">
          <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>
          {{ 'admin.suppliers.add_btn' | translate }}
        </button>
      </app-empty-state>

      <!-- TABLE HEADER -->
      <div class="supplier-table" *ngIf="!loading() && suppliers().length > 0">
        <div class="supplier-row head">
          <span>{{ 'admin.suppliers.col_name' | translate }}</span>
          <span>{{ 'admin.suppliers.col_code' | translate }}</span>
          <span>{{ 'admin.suppliers.col_tax_id' | translate }}</span>
          <span>{{ 'admin.suppliers.col_phone' | translate }}</span>
          <span>{{ 'admin.suppliers.col_status' | translate }}</span>
          <span></span>
        </div>

        <div *ngFor="let s of suppliers(); trackBy: trackById" class="supplier-row" [class.inactive]="!s.active">
          <span class="supplier-name"><strong>{{ s.name }}</strong><small>{{ s.code }}</small></span>
          <span class="supplier-code"><small class="mobile-field-label">{{ 'admin.suppliers.col_code' | translate }}</small>{{ s.code }}</span>
          <span class="supplier-tax"><small class="mobile-field-label">{{ 'admin.suppliers.col_tax_id' | translate }}</small>{{ s.matriculeFiscal || '—' }}</span>
          <span class="supplier-phone"><small class="mobile-field-label">{{ 'admin.suppliers.col_phone' | translate }}</small>{{ s.phone || '—' }}</span>
          <span class="supplier-status">
            <small class="mobile-field-label">{{ 'admin.suppliers.col_status' | translate }}</small>
            <span *ngIf="s.active" class="status-badge active">{{ 'admin.suppliers.status_active' | translate }}</span>
            <span *ngIf="!s.active" class="status-badge inactive">{{ 'admin.suppliers.status_inactive' | translate }}</span>
          </span>
          <div class="supplier-actions">
            <button class="smp-action-ghost sm" (click)="editSupplier(s)" [disabled]="editing()">{{ 'admin.suppliers.edit' | translate }}</button>
            <button class="smp-action-ghost sm" [class.deactivate]="s.active" [class.activate]="!s.active"
              (click)="confirmToggleActivation(s)" [disabled]="editing()">
              {{ s.active ? ('admin.suppliers.deactivate' | translate) : ('admin.suppliers.activate' | translate) }}
            </button>
          </div>
        </div>
      </div>

      <!-- PAGINATION -->
      <div class="pagination" *ngIf="totalPages() > 1">
        <button type="button" class="smp-action-ghost sm" (click)="changePage(page() - 1)" [disabled]="page() === 0">
          {{ 'admin.suppliers.prev' | translate }}
        </button>
        <span class="page-info">{{ page() + 1 }} / {{ totalPages() }}</span>
        <button type="button" class="smp-action-ghost sm" (click)="changePage(page() + 1)" [disabled]="!hasNext()">
          {{ 'admin.suppliers.next' | translate }}
        </button>
      </div>
    </section>
    </ng-container>

    <!-- DISCARD MODAL -->
    <app-confirm-modal
      [isOpen]="showDiscardModal()"
      [title]="'admin.suppliers.discard_title' | translate"
      [message]="'admin.suppliers.discard_desc' | translate"
      tone="warning"
      [confirmLabel]="'admin.suppliers.discard_yes' | translate"
      [cancelLabel]="'admin.suppliers.discard_no' | translate"
      (confirm)="confirmDiscardEdit()"
      (cancel)="showDiscardModal.set(false)"
    />

    <!-- ACTIVATION MODAL -->
    <app-confirm-modal
      [isOpen]="!!togglingActivation()"
      [title]="togglingActivation()?.active ? ('admin.suppliers.deactivate_title' | translate) : ('admin.suppliers.activate_title' | translate)"
      [message]="activationMessage()"
      [tone]="togglingActivation()?.active ? 'warning' : 'success'"
      [confirmLabel]="togglingActivation()?.active ? ('admin.suppliers.deactivate_confirm' | translate) : ('admin.suppliers.activate_confirm' | translate)"
      [cancelLabel]="'admin.suppliers.cancel' | translate"
      [processing]="saving()"
      (confirm)="doToggleActivation()"
      (cancel)="togglingActivation.set(null)"
    />
    </div>
  `,
  styles: [`
    .filter-bar{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px}
    .filter-group{display:flex;gap:6px}
    .filter-chip{padding:6px 14px;border-radius:6px;border:1px solid var(--smp-border);background:var(--smp-surface);color:var(--smp-text);font-size:.8rem;cursor:pointer;transition:background .15s,border-color .15s}
    .filter-chip.active{background:var(--smp-primary);color:#fff;border-color:var(--smp-primary)}
    .filter-chip:focus-visible,.supplier-actions button:focus-visible,.pagination button:focus-visible{outline:3px solid var(--smp-focus-ring,var(--smp-primary));outline-offset:2px}
    .filter-count{font-size:.8rem;color:var(--smp-muted)}
    .supplier-form{display:grid;gap:18px;margin-bottom:24px}
    .form-section{display:grid;gap:10px;padding:14px 0;border-bottom:1px solid var(--smp-border)}
    .form-section:last-of-type{border-bottom:none}
    .form-section-label{font-size:.72rem;font-weight:900;text-transform:uppercase;letter-spacing:.06em;color:var(--smp-muted)}
    .form-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}
    .form-grid-2{grid-template-columns:repeat(2,1fr)}
    .form-grid label{display:grid;gap:5px}
    .form-grid label span{font-size:.8rem;font-weight:850;color:var(--smp-muted)}
    .form-grid input,.form-grid select{padding:8px 11px;border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface);font-size:.9rem}
    .field-required label span{color:var(--smp-danger)}
    .checkbox-label{flex-direction:row;align-items:center;gap:10px}
    .checkbox-label input{width:20px;height:20px}
    .form-actions{display:flex;gap:12px;justify-content:flex-end;padding-top:8px}
    .tax-id-field{grid-column:1/-1}
    .field-hint{font-size:.75rem;color:var(--smp-muted);margin-top:2px}
    .field-format{font-size:.72rem;color:var(--smp-muted);opacity:.8;margin-top:1px}
    .field-error{font-size:.75rem;color:var(--smp-danger);font-weight:600;margin-top:4px}
    .field-success{font-size:.75rem;color:var(--smp-success);font-weight:600;margin-top:4px}
    .field-normalized{font-size:.72rem;color:var(--smp-primary);margin-top:2px;font-style:italic}
    .field-warning{font-size:.75rem;color:var(--smp-warning);font-weight:600;margin-top:4px}
    .input-valid{border-color:var(--smp-success)!important}
    .input-invalid{border-color:var(--smp-danger)!important}
    .supplier-list{display:grid;gap:0}
    .supplier-table{display:grid;gap:0}
    .supplier-row{display:grid;grid-template-columns:minmax(160px,1.5fr) minmax(90px,.8fr) minmax(125px,1fr) minmax(110px,.8fr) minmax(90px,.7fr) auto;align-items:center;padding:12px 15px;border-bottom:1px solid var(--smp-border);gap:10px;transition:background .15s}
    .supplier-row.head{font-size:.72rem;font-weight:900;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted);border-bottom:2px solid var(--smp-border)}
    .supplier-row:not(.head):hover{background:var(--smp-surface-soft)}
    .supplier-row.inactive{opacity:.55}
    .supplier-name{font-size:.9rem;min-width:0;overflow-wrap:anywhere}.supplier-code,.supplier-tax,.supplier-phone{font-size:.82rem;color:var(--smp-muted);min-width:0;overflow-wrap:anywhere}
    .mobile-field-label{display:none}
    .status-badge{font-size:.68rem;font-weight:850;padding:2px 10px;border-radius:999px;display:inline-block}
    .status-badge.active{background:var(--smp-success-soft);color:var(--smp-success)}
    .status-badge.inactive{background:var(--smp-warning-soft);color:var(--smp-warning)}
    .supplier-actions{display:flex;align-items:center;gap:6px;justify-content:flex-end}
    button.deactivate{color:var(--smp-warning)}button.deactivate:hover{background:var(--smp-warning-soft)}
    button.activate{color:var(--smp-success)}button.activate:hover{background:var(--smp-success-soft)}
    .pagination{display:flex;align-items:center;justify-content:center;gap:16px;padding:14px 0}
    .page-info{font-size:.85rem;color:var(--smp-muted)}
    :host-context(html[dir="rtl"]) .supplier-row{direction:rtl}:host-context(html[dir="rtl"]) .supplier-form{direction:rtl}:host-context(html[dir="rtl"]) .form-actions{justify-content:flex-start}:host-context(html[dir="rtl"]) .supplier-actions{justify-content:flex-start}
    @media(max-width:768px){
      .supplier-row.head{display:none}
      .supplier-row:not(.head){grid-template-columns:minmax(0,1fr);align-items:start;padding:14px;gap:10px}
      .supplier-row:not(.head) > span{display:grid;grid-template-columns:minmax(100px,.35fr) minmax(0,1fr);gap:12px;align-items:baseline}
      .supplier-row .supplier-name{font-size:1rem}
      .mobile-field-label{display:block;color:var(--smp-muted);font-size:.72rem;font-weight:750}
      .supplier-actions{justify-content:flex-start;flex-wrap:wrap;padding-top:4px}
      .filter-bar{flex-direction:column;align-items:stretch}
      .filter-group{overflow-x:auto;padding:2px}
    }
    @media(max-width:600px){.form-grid-2{grid-template-columns:1fr}}
    .supplier-page{display:grid;gap:16px;min-width:0}
    .action-icon{width:17px;height:17px;flex:0 0 17px}
    .new-supplier-cta{display:inline-flex;align-items:center;justify-content:center;gap:9px}
    .supplier-toolbar{display:grid;grid-template-columns:minmax(180px,.65fr) minmax(0,1.35fr);align-items:center;gap:16px;padding:18px 22px;border-radius:var(--smp-radius-md)}
    .toolbar-intro{display:grid;gap:4px}
    .toolbar-intro h2{display:flex;align-items:center;gap:8px;margin:0;color:var(--smp-text);font-size:.85rem;font-weight:850}
    .filter-count{display:flex;align-items:baseline;gap:7px;color:var(--smp-text);font-size:1.35rem;font-variant-numeric:tabular-nums}
    .filter-count span{color:var(--smp-muted);font-size:.8rem;font-weight:650}
    .filter-bar{justify-content:flex-end;margin:0}
    .filter-group{gap:4px;padding:4px;border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface-soft)}
    .filter-chip{min-height:36px;padding:7px 14px;border-color:transparent;border-radius:9px;background:transparent;color:var(--smp-muted);font-weight:750}
    .filter-chip.active{border-color:var(--smp-border);background:var(--smp-surface);color:var(--smp-primary)}
    .supplier-form{gap:12px;padding:0;overflow:hidden;border-radius:var(--smp-radius-md)}
    .form-heading{display:flex;align-items:center;gap:14px;padding:20px 24px;border-bottom:1px solid var(--smp-border-soft);background:var(--smp-surface-soft)}
    .form-heading-mark{display:grid;place-items:center;width:42px;height:42px;border-radius:13px;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:1.35rem;font-weight:800}
    .form-kicker{color:var(--smp-muted);font-size:.68rem;font-weight:850;letter-spacing:.06em;text-transform:uppercase}
    .form-heading h3{display:flex;align-items:center;gap:8px;margin:3px 0 0;color:var(--smp-text);font-size:1.18rem}
    .form-section{gap:14px;margin:0 24px;padding:16px 0;border-color:var(--smp-border-soft)}
    .form-section-label{display:flex;align-items:center;gap:9px;color:var(--smp-text);font-size:.78rem}
    .form-section-label::before{content:'';width:3px;height:15px;border-radius:999px;background:var(--smp-primary)}
    .form-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    .form-grid-2{grid-template-columns:repeat(2,minmax(0,1fr))}
    .form-grid label{gap:7px;min-width:0}
    .form-grid label span{color:var(--smp-muted);font-size:.82rem}
    .form-grid input,.form-grid select{width:100%;min-height:42px;padding:9px 12px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-text);font:inherit}
    .form-grid input:focus-visible,.form-grid select:focus-visible{outline:3px solid var(--smp-primary-soft);border-color:var(--smp-primary)}
    .checkbox-label{display:flex;width:max-content;padding:9px 13px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft)}
    .checkbox-label input{accent-color:var(--smp-primary)}
    .form-actions{position:sticky;bottom:0;z-index:1;padding:14px 24px;border-top:1px solid var(--smp-border);background:var(--smp-surface)}
    .supplier-list{padding:0;overflow:hidden;border-radius:var(--smp-radius-md)}
    .supplier-table{padding:0 12px}
    .supplier-row{grid-template-columns:minmax(150px,1.3fr) minmax(90px,.7fr) minmax(130px,1fr) minmax(115px,.85fr) minmax(100px,.65fr) auto;gap:12px;padding:15px 12px;border-color:var(--smp-border-soft)}
    .supplier-row.head{padding-block:13px;border-bottom:1px solid var(--smp-border);background:var(--smp-surface-soft);font-size:.68rem}
    .supplier-row.inactive{background:color-mix(in srgb,var(--smp-warning-soft) 18%,transparent)}
    .supplier-row:last-child{border-bottom:0}
    .supplier-name{display:grid;gap:3px}
    .supplier-name strong{color:var(--smp-text);font-size:.92rem;font-weight:850}
    .supplier-name>small{display:none}
    .supplier-code,.supplier-tax,.supplier-phone{color:var(--smp-text);font-size:.81rem;font-variant-numeric:tabular-nums}
    .status-badge{padding:5px 11px;border:1px solid transparent;font-size:.69rem}
    .status-badge.active{border-color:color-mix(in srgb,var(--smp-success) 25%,transparent);color:var(--smp-success-deep)}
    .status-badge.inactive{border-color:color-mix(in srgb,var(--smp-warning) 25%,transparent);color:var(--smp-warning-deep)}
    .pagination{border-top:1px solid var(--smp-border-soft);background:var(--smp-surface-soft)}
    @media(max-width:1000px){
      .supplier-row{grid-template-columns:minmax(130px,1.2fr) minmax(110px,1fr) minmax(100px,.8fr) auto}
      .supplier-row.head>span:nth-child(2),.supplier-row:not(.head)>.supplier-code{display:none}
      .supplier-name>small{display:block;color:var(--smp-muted);font-size:.74rem}
    }
    @media(max-width:768px){
      .supplier-toolbar{grid-template-columns:1fr;gap:12px;padding:16px}
      .filter-bar{justify-content:flex-start}
      .filter-group{width:100%;overflow-x:auto}
      .filter-chip{flex:1 0 auto}
      .supplier-table{display:grid;gap:10px;padding:12px}
      .supplier-row:not(.head){grid-template-columns:minmax(0,1fr) auto;gap:10px 12px;padding:14px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface)}
      .supplier-name{grid-column:1/-1;padding-bottom:9px;border-bottom:1px solid var(--smp-border-soft)}
      .supplier-name strong{font-size:1rem}
      .supplier-name>small{display:none}
      .supplier-row:not(.head)>span:not(.supplier-name){display:grid;grid-template-columns:minmax(0,1fr);gap:3px;align-content:start}
      .supplier-row:not(.head)>.supplier-code{display:grid}
      .mobile-field-label{display:block;color:var(--smp-muted);font-size:.67rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase}
      .supplier-status{justify-self:end}
      .supplier-actions{grid-column:1/-1;justify-content:flex-start;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--smp-border-soft)}
      .supplier-actions button{flex:1 1 120px}
      .form-heading{padding:16px}
      .form-section{margin-inline:16px}
      .form-actions{padding:12px 16px}
    }
    @media(max-width:560px){
      .form-grid,.form-grid-2{grid-template-columns:1fr}
      .tax-id-field{grid-column:auto}
      .form-actions{display:grid;grid-template-columns:1fr 1fr}
      .form-actions button{width:100%}
    }
  `],
})
export class AdminSuppliersPage implements OnInit {
  private readonly receivingService = inject(ReceivingService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly suppliers = signal<SupplierResponse[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly editing = signal<SupplierEdit | null>(null);
  readonly deleting = signal<SupplierResponse | null>(null);
  readonly togglingActivation = signal<SupplierResponse | null>(null);
  readonly showDiscardModal = signal(false);
  readonly originalTaxId = signal('');
  readonly activeFilter = signal<boolean | null>(null);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly hasNext = signal(false);
  readonly PAGE_SIZE = 20;

  ngOnInit(): void { this.load(); }

  readonly activationMessage = computed(() => {
    const s = this.togglingActivation();
    if (!s) return '';
    return s.active
      ? this.translate.instant('admin.suppliers.deactivate_desc') + ' ' + s.name + ' ?'
      : this.translate.instant('admin.suppliers.activate_desc') + ' ' + s.name + ' ?';
  });

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    const q: Record<string, unknown> = { page: this.page(), pageSize: this.PAGE_SIZE };
    const af = this.activeFilter();
    if (af !== null) q['active'] = af;

    this.receivingService.listSuppliers(q as any).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (r) => {
        this.suppliers.set(r.content);
        this.totalElements.set(r.totalElements);
        this.totalPages.set(r.totalPages);
        this.hasNext.set(r.hasNext);
      },
      error: () => this.error.set(this.translate.instant('admin.suppliers.load_error')),
    });
  }

  setActiveFilter(value: boolean | null): void {
    this.activeFilter.set(value);
    this.page.set(0);
    this.load();
  }

  changePage(p: number): void {
    this.page.set(p);
    this.load();
  }

  startNew(): void {
    this.originalTaxId.set('');
    this.editing.set({ name: '', code: '', matriculeFiscal: '', contactEmail: '', phone: '', active: true });
  }

  editSupplier(s: SupplierResponse): void {
    this.originalTaxId.set(normalizeTaxId(s.matriculeFiscal));
    this.editing.set({
      id: s.id,
      name: s.name,
      code: s.code,
      matriculeFiscal: s.matriculeFiscal || '',
      contactEmail: s.contactEmail || '',
      phone: s.phone || '',
      active: s.active,
    });
  }

  taxIdValid(value?: string): boolean { return isValidTaxId(value); }
  taxIdError(value?: string): string { return taxIdErrorKey(value) ?? ''; }
  normalizeTaxId(value?: string): string { return normalizeTaxId(value); }
  needsNormalization(value?: string): boolean {
    const code = (value ?? '').trim();
    return code !== '' && code !== code.toUpperCase();
  }

  canSave(edit: SupplierEdit | null): boolean {
    if (!edit) return false;
    if (!edit.name?.trim()) return false;
    if (!edit.code?.trim()) return false;
    return isValidTaxId(edit.matriculeFiscal);
  }

  promptCancelEdit(): void {
    if (this.hasChanges()) {
      this.showDiscardModal.set(true);
    } else {
      this.cancelEdit();
    }
  }

  confirmDiscardEdit(): void {
    this.showDiscardModal.set(false);
    this.cancelEdit();
  }

  private hasChanges(): boolean {
    const edit = this.editing();
    if (!edit) return false;
    if (!edit.name?.trim() && !edit.code?.trim() && !edit.matriculeFiscal?.trim() && !edit.contactEmail?.trim() && !edit.phone?.trim()) return false;
    return true;
  }

  cancelEdit(): void {
    this.editing.set(null);
    this.originalTaxId.set('');
  }

  save(): void {
    const edit = this.editing();
    if (!edit || !this.canSave(edit)) return;

    const payload = {
      name: edit.name.trim(),
      code: edit.code.trim(),
      matriculeFiscal: normalizeTaxId(edit.matriculeFiscal),
      contactEmail: edit.contactEmail?.trim() || null,
      phone: edit.phone?.trim() || null,
    };

    this.saving.set(true);
    const obs = edit.id
      ? this.receivingService.updateSupplier(edit.id, payload)
      : this.receivingService.createSupplier(payload);

    obs.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          const taxId = payload.matriculeFiscal;
          const msg = this.translate.instant('admin.suppliers.saved_with_tax_id', { taxId });
          this.toast.success(msg);
          this.editing.set(null);
          this.originalTaxId.set('');
          this.load();
        },
        error: () => this.toast.error(this.translate.instant('admin.suppliers.save_error')),
      });
  }

  confirmToggleActivation(s: SupplierResponse): void { this.togglingActivation.set(s); }

  doToggleActivation(): void {
    const s = this.togglingActivation();
    if (!s?.id) return;
    this.togglingActivation.set(null);
    this.saving.set(true);
    this.receivingService.activateSupplier(s.id, !s.active)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          const key = s.active ? 'admin.suppliers.deactivated' : 'admin.suppliers.activated';
          this.toast.success(this.translate.instant(key));
          this.load();
        },
        error: () => this.toast.error(this.translate.instant('admin.suppliers.activation_error')),
      });
  }

  readonly trackById = (_: number, s: SupplierResponse) => s.id || s.code;
}
