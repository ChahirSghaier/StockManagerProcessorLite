import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { SmpDetailPanelComponent } from '../../../design-system';
import { isValidTaxId, normalizeTaxId, taxIdErrorKey } from '../../../shared/business-validation/tax-id.rules';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { InvoiceRepository } from '../../invoices/data/invoice.repository';
import { InvoiceSummary } from '../../invoices/models/invoice.model';
import { PurchaseOrderResponse, PurchaseOrderStatus, SupplierResponse } from '../../stock/models/receiving.model';
import { SupplierListQuery } from '../../stock/models/supplier-list-query.model';
import { ReceivingService } from '../../stock/services/receiving.service';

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
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    SkeletonListComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ConfirmModalComponent,
    SmpDetailPanelComponent,
    TranslatePipe,
  ],
  template: `
    <div class="supplier-page">
      <app-page-header
        [eyebrow]="'admin.suppliers.eyebrow' | translate"
        [title]="'admin.suppliers.title' | translate"
        [description]="'admin.suppliers.description' | translate"
      >
        <a class="smp-action-secondary" routerLink="/app/stock/receiving">
          {{ 'commercial.nav.purchases' | translate }}
        </a>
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
        <!-- TOOLBAR: COUNT, SEARCH & STATUS FILTER -->
        <section class="supplier-toolbar smp-card" *ngIf="!editing()">
          <div class="toolbar-intro">
            <h2><img src="assets/files/fournisseur.svg" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" />{{ 'admin.suppliers.title' | translate }}</h2>
            <strong class="filter-count">{{ totalElements() }} <span>{{ 'admin.suppliers.total' | translate }}</span></strong>
          </div>
          <div class="filter-bar">
            <label class="search-field">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <input
                type="search"
                [ngModel]="searchTerm()"
                (ngModelChange)="onSearchInput($event)"
                [placeholder]="'commercial.suppliers.search_placeholder' | translate"
                [attr.aria-label]="'commercial.suppliers.search_placeholder' | translate"
              />
            </label>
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
                <input type="text" [(ngModel)]="edit.matriculeFiscal" name="matriculeFiscal" [attr.maxlength]="32"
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

          <div class="form-section">
            <span class="form-section-label">{{ 'admin.suppliers.section_contact' | translate }}</span>
            <div class="form-grid form-grid-2">
              <label><span>{{ 'admin.suppliers.email' | translate }}</span>
                <input type="email" [(ngModel)]="edit.contactEmail" name="contactEmail" autocomplete="email" /></label>
              <label><span>{{ 'admin.suppliers.phone' | translate }}</span>
                <input type="tel" [(ngModel)]="edit.phone" name="phone" autocomplete="tel" /></label>
            </div>
          </div>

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

          <div class="supplier-table" *ngIf="!loading() && suppliers().length > 0">
            <div class="supplier-row head">
              <span>{{ 'admin.suppliers.col_name' | translate }}</span>
              <span>{{ 'admin.suppliers.col_code' | translate }}</span>
              <span>{{ 'admin.suppliers.col_tax_id' | translate }}</span>
              <span>{{ 'admin.suppliers.col_phone' | translate }}</span>
              <span>{{ 'admin.suppliers.col_status' | translate }}</span>
              <span></span>
            </div>

            <div
              *ngFor="let s of suppliers(); trackBy: trackById"
              class="supplier-row clickable"
              role="button"
              tabindex="0"
              [class.inactive]="!s.active"
              [class.selected]="selectedSupplier()?.id === s.id"
              [attr.aria-selected]="selectedSupplier()?.id === s.id"
              (click)="openPanel(s)"
              (keydown.enter)="openPanel(s)"
              (keydown.space)="$event.preventDefault(); openPanel(s)"
            >
              <span class="supplier-name">
                <strong>{{ s.name }}</strong>
                <small>{{ s.contactEmail || s.code }}</small>
              </span>
              <span class="supplier-code"><small class="mobile-field-label">{{ 'admin.suppliers.col_code' | translate }}</small>{{ s.code }}</span>
              <span class="supplier-tax"><small class="mobile-field-label">{{ 'admin.suppliers.col_tax_id' | translate }}</small>{{ s.matriculeFiscal || '—' }}</span>
              <span class="supplier-phone"><small class="mobile-field-label">{{ 'admin.suppliers.col_phone' | translate }}</small>{{ s.phone || '—' }}</span>
              <span class="supplier-status">
                <small class="mobile-field-label">{{ 'admin.suppliers.col_status' | translate }}</small>
                <span *ngIf="s.active" class="status-badge active">{{ 'admin.suppliers.status_active' | translate }}</span>
                <span *ngIf="!s.active" class="status-badge inactive">{{ 'admin.suppliers.status_inactive' | translate }}</span>
              </span>
              <div class="supplier-actions" (click)="$event.stopPropagation()">
                <button class="smp-action-ghost sm" type="button" (click)="openPanel(s)">{{ 'commercial.suppliers.open_panel' | translate }}</button>
                <button class="smp-action-ghost sm" type="button" (click)="editSupplier(s)" [disabled]="editing()">{{ 'admin.suppliers.edit' | translate }}</button>
                <button class="smp-action-ghost sm" type="button" [class.deactivate]="s.active" [class.activate]="!s.active"
                  (click)="confirmToggleActivation(s)" [disabled]="editing()">
                  {{ s.active ? ('admin.suppliers.deactivate' | translate) : ('admin.suppliers.activate' | translate) }}
                </button>
              </div>
            </div>
          </div>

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

      <!-- CONTEXTUAL DETAIL PANEL -->
      <app-smp-detail-panel
        [open]="!!selectedSupplier()"
        [eyebrow]="'commercial.suppliers.panel_eyebrow' | translate"
        [title]="selectedSupplier()?.name ?? ''"
        [subtitle]="selectedSupplier() ? selectedSupplier()!.code + (selectedSupplier()!.matriculeFiscal ? ' · ' + selectedSupplier()!.matriculeFiscal : '') : ''"
        [closeLabel]="'workspaces.shell.close_panel' | translate"
        width="580px"
        (close)="closePanel()"
      >
        <ng-container *ngIf="selectedSupplier() as s">
          <span panelHeaderActions class="status-badge" [class.active]="s.active" [class.inactive]="!s.active">
            {{ s.active ? ('admin.suppliers.status_active' | translate) : ('admin.suppliers.status_inactive' | translate) }}
          </span>

          <!-- Contact & tax identity -->
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.identity_title' | translate }}</h3>
            </header>
            <dl class="panel-meta">
              <div>
                <dt>{{ 'admin.suppliers.code' | translate }}</dt>
                <dd class="mono">{{ s.code || '—' }}</dd>
              </div>
              <div>
                <dt>{{ 'admin.suppliers.tax_id' | translate }}</dt>
                <dd class="mono">{{ s.matriculeFiscal || '—' }}</dd>
              </div>
              <div>
                <dt>{{ 'admin.suppliers.email' | translate }}</dt>
                <dd>{{ s.contactEmail || '—' }}</dd>
              </div>
              <div>
                <dt>{{ 'admin.suppliers.phone' | translate }}</dt>
                <dd class="mono">{{ s.phone || '—' }}</dd>
              </div>
            </dl>
          </section>

          <!-- Real linked activity KPIs (only computed from fetched API data) -->
          <section class="panel-kpi-grid" *ngIf="!panelLoading()">
            <article class="panel-kpi">
              <span>{{ 'commercial.suppliers.kpi_orders' | translate }}</span>
              <strong>{{ linkedOrders().length }}</strong>
            </article>
            <article class="panel-kpi">
              <span>{{ 'commercial.suppliers.kpi_open_orders' | translate }}</span>
              <strong>{{ openOrdersCount() }}</strong>
            </article>
            <article class="panel-kpi primary">
              <span>{{ 'commercial.suppliers.kpi_orders_total' | translate }}</span>
              <strong>{{ linkedOrders().length > 0 ? currencySvc.formatInCurrency(linkedOrdersTotalTtc(), linkedOrdersCurrency()) : '—' }}</strong>
            </article>
          </section>

          <!-- Linked purchase orders & receivings -->
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.linked_orders_title' | translate }} ({{ linkedOrders().length }})</h3>
              <a class="panel-inline-link" routerLink="/app/stock/receiving" [queryParams]="{ supplierId: s.id }">
                {{ 'commercial.suppliers.view_all_orders' | translate }} ↗
              </a>
            </header>

            <app-skeleton-list *ngIf="panelLoading()" variant="table-row" [rows]="3" />

            <p class="panel-empty" *ngIf="!panelLoading() && linkedOrders().length === 0">
              {{ 'commercial.suppliers.no_orders' | translate }}
            </p>

            <div class="linked-list" *ngIf="!panelLoading() && linkedOrders().length > 0">
              <a
                *ngFor="let po of linkedOrders()"
                class="linked-row"
                [routerLink]="['/app/stock/receiving', po.id]"
              >
                <div class="linked-main">
                  <strong class="mono">{{ po.id }}</strong>
                  <small>
                    {{ po.locationCode }} · {{ poProgressText(po) }}
                    <ng-container *ngIf="po.supplierInvoiceRef"> · {{ po.supplierInvoiceRef }}</ng-container>
                  </small>
                </div>
                <div class="linked-side">
                  <span class="po-badge" [class]="poStatusClass(po.status)">{{ poStatusLabel(po.status) }}</span>
                  <strong class="mono">{{ currencySvc.formatInCurrency(po.totalTTC ?? 0, po.currency || 'TND') }}</strong>
                </div>
              </a>
            </div>
          </section>

          <!-- Linked purchase invoices -->
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.linked_invoices_title' | translate }} ({{ linkedInvoices().length }})</h3>
            </header>

            <app-skeleton-list *ngIf="invoicesLoading()" variant="table-row" [rows]="2" />

            <p class="panel-empty" *ngIf="!invoicesLoading() && linkedInvoices().length === 0">
              {{ 'commercial.suppliers.no_invoices' | translate }}
            </p>

            <div class="linked-list" *ngIf="!invoicesLoading() && linkedInvoices().length > 0">
              <a
                *ngFor="let inv of linkedInvoices()"
                class="linked-row"
                [routerLink]="['/app/invoices/sale', inv.id]"
              >
                <div class="linked-main">
                  <strong class="mono">{{ inv.numeroFacture || inv.id }}</strong>
                  <small>{{ inv.dateFacture ? (inv.dateFacture | date:'dd/MM/yyyy') : '—' }} · {{ inv.lignesCount ?? 0 }} L</small>
                </div>
                <div class="linked-side">
                  <span class="po-badge neutral">{{ inv.rawStatus || inv.paymentStatus }}</span>
                  <strong class="mono">{{ currencySvc.format(inv.totalTtc ?? 0) }}</strong>
                </div>
              </a>
            </div>
          </section>

          <ng-container panelFooter>
            <button type="button" class="smp-action-secondary" (click)="editSupplier(s)">
              {{ 'admin.suppliers.edit' | translate }}
            </button>
            <button
              type="button"
              class="smp-action-ghost"
              [class.deactivate]="s.active"
              [class.activate]="!s.active"
              (click)="confirmToggleActivation(s)"
            >
              {{ s.active ? ('admin.suppliers.deactivate' | translate) : ('admin.suppliers.activate' | translate) }}
            </button>
            <a class="smp-action-primary" routerLink="/app/stock/receiving/new" [queryParams]="{ supplierId: s.id }">
              {{ 'commercial.suppliers.new_order_btn' | translate }}
            </a>
          </ng-container>
        </ng-container>
      </app-smp-detail-panel>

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
    .supplier-page{display:grid;gap:16px;min-width:0}
    .action-icon{width:17px;height:17px;flex:0 0 17px}
    .new-supplier-cta{display:inline-flex;align-items:center;justify-content:center;gap:8px}
    .supplier-toolbar{display:grid;grid-template-columns:minmax(180px,.55fr) minmax(0,1.45fr);align-items:center;gap:16px;padding:18px 22px;border-radius:var(--smp-radius-md)}
    .toolbar-intro{display:grid;gap:4px}
    .toolbar-intro h2{display:flex;align-items:center;gap:8px;margin:0;color:var(--smp-text);font-size:.86rem;font-weight:700}
    .filter-count{display:flex;align-items:baseline;gap:7px;color:var(--smp-text);font-size:1.35rem;font-weight:700;font-variant-numeric:tabular-nums}
    .filter-count span{color:var(--smp-muted);font-size:.8rem;font-weight:600}
    .filter-bar{display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:10px;margin:0}
    .search-field{display:flex;align-items:center;gap:8px;min-width:220px;flex:1 1 240px;max-width:340px;padding:0 12px;min-height:40px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-muted)}
    .search-field:focus-within{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .search-field input{width:100%;border:0;background:transparent;color:var(--smp-text);font:inherit;font-size:.86rem;outline:none}
    .filter-group{display:flex;gap:4px;padding:4px;border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface-soft)}
    .filter-chip{min-height:32px;padding:5px 12px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--smp-muted);font-size:.8rem;font-weight:600;cursor:pointer;transition:background .15s,border-color .15s,color .15s}
    .filter-chip.active{border-color:var(--smp-border);background:var(--smp-surface);color:var(--smp-primary)}
    .filter-chip:focus-visible,.supplier-actions button:focus-visible,.pagination button:focus-visible,.supplier-row.clickable:focus-visible{outline:2px solid var(--smp-primary);outline-offset:2px}
    .supplier-form{display:grid;gap:12px;padding:0;margin-bottom:24px;overflow:hidden;border-radius:var(--smp-radius-md)}
    .form-heading{display:flex;align-items:center;gap:14px;padding:20px 24px;border-bottom:1px solid var(--smp-border-soft);background:var(--smp-surface-soft)}
    .form-heading-mark{display:grid;place-items:center;width:42px;height:42px;border-radius:13px;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:1.3rem;font-weight:700}
    .form-kicker{color:var(--smp-muted);font-size:.68rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
    .form-heading h3{display:flex;align-items:center;gap:8px;margin:3px 0 0;color:var(--smp-text);font-size:1.15rem;font-weight:700}
    .form-section{display:grid;gap:14px;margin:0 24px;padding:16px 0;border-bottom:1px solid var(--smp-border-soft)}
    .form-section:last-of-type{border-bottom:none}
    .form-section-label{display:flex;align-items:center;gap:9px;color:var(--smp-text);font-size:.76rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em}
    .form-section-label::before{content:'';width:3px;height:14px;border-radius:999px;background:var(--smp-primary)}
    .form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    .form-grid-2{grid-template-columns:repeat(2,minmax(0,1fr))}
    .form-grid label{display:grid;gap:7px;min-width:0}
    .form-grid label span{color:var(--smp-muted);font-size:.82rem;font-weight:600}
    .form-grid input,.form-grid select{width:100%;min-height:42px;padding:9px 12px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-text);font:inherit}
    .form-grid input:focus-visible,.form-grid select:focus-visible{outline:3px solid var(--smp-primary-soft);border-color:var(--smp-primary)}
    .tax-id-field{grid-column:1/-1}
    .field-hint{font-size:.75rem;color:var(--smp-muted)}
    .field-format{font-size:.72rem;color:var(--smp-muted);opacity:.85}
    .field-error{font-size:.75rem;color:var(--smp-danger);font-weight:600}
    .field-success{font-size:.75rem;color:var(--smp-success);font-weight:600}
    .field-normalized{font-size:.72rem;color:var(--smp-primary);font-style:italic}
    .field-warning{font-size:.75rem;color:var(--smp-warning);font-weight:600}
    .input-valid{border-color:var(--smp-success)!important}
    .input-invalid{border-color:var(--smp-danger)!important}
    .checkbox-label{display:flex;flex-direction:row;align-items:center;gap:10px;width:max-content;padding:9px 13px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft)}
    .checkbox-label input{width:18px;height:18px;accent-color:var(--smp-primary)}
    .form-actions{position:sticky;bottom:0;z-index:1;display:flex;gap:12px;justify-content:flex-end;padding:14px 24px;border-top:1px solid var(--smp-border);background:var(--smp-surface)}
    .supplier-list{display:grid;gap:0;padding:0;overflow:hidden;border-radius:var(--smp-radius-md)}
    .supplier-table{display:grid;gap:0;padding:0 12px}
    .supplier-row{display:grid;grid-template-columns:minmax(160px,1.4fr) minmax(85px,.65fr) minmax(125px,.95fr) minmax(110px,.8fr) minmax(90px,.6fr) auto;align-items:center;gap:12px;padding:14px 12px;border-bottom:1px solid var(--smp-border-soft);transition:background .15s}
    .supplier-row.head{padding-block:12px;border-bottom:1px solid var(--smp-border);background:var(--smp-surface-soft);font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted)}
    .supplier-row.clickable{cursor:pointer}
    .supplier-row:not(.head):hover{background:var(--smp-surface-soft)}
    .supplier-row.selected{background:var(--smp-primary-soft);border-inline-start:3px solid var(--smp-primary)}
    .supplier-row.inactive{opacity:.65;background:color-mix(in srgb,var(--smp-warning-soft) 14%,transparent)}
    .supplier-row:last-child{border-bottom:0}
    .supplier-name{display:grid;gap:2px;min-width:0;overflow-wrap:anywhere}
    .supplier-name strong{color:var(--smp-text);font-size:.92rem;font-weight:700}
    .supplier-name>small{color:var(--smp-muted);font-size:.74rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .supplier-code,.supplier-tax,.supplier-phone{color:var(--smp-text);font-size:.81rem;min-width:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    .mobile-field-label{display:none}
    .status-badge{display:inline-flex;align-items:center;padding:4px 10px;border-radius:999px;border:1px solid transparent;font-size:.69rem;font-weight:700}
    .status-badge.active{background:var(--smp-success-soft);border-color:color-mix(in srgb,var(--smp-success) 25%,transparent);color:var(--smp-success-deep,var(--smp-success))}
    .status-badge.inactive{background:var(--smp-warning-soft);border-color:color-mix(in srgb,var(--smp-warning) 25%,transparent);color:var(--smp-warning-deep,var(--smp-warning))}
    .supplier-actions{display:flex;align-items:center;gap:6px;justify-content:flex-end}
    button.deactivate{color:var(--smp-warning)}button.deactivate:hover{background:var(--smp-warning-soft)}
    button.activate{color:var(--smp-success)}button.activate:hover{background:var(--smp-success-soft)}
    .pagination{display:flex;align-items:center;justify-content:center;gap:16px;padding:14px 0;border-top:1px solid var(--smp-border-soft);background:var(--smp-surface-soft)}
    .page-info{font-size:.84rem;color:var(--smp-muted);font-variant-numeric:tabular-nums}
    .panel-card{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:var(--smp-radius-md);padding:14px 16px;display:grid;gap:10px}
    .panel-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .panel-card-head h3{margin:0;font-size:.88rem;font-weight:700;color:var(--smp-text)}
    .panel-inline-link{font-size:.78rem;font-weight:600;color:var(--smp-primary);text-decoration:none}
    .panel-inline-link:hover{text-decoration:underline}
    .panel-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;margin:0}
    .panel-meta dt{font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted)}
    .panel-meta dd{margin:2px 0 0;font-size:.85rem;color:var(--smp-text);overflow-wrap:anywhere}
    .panel-kpi-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
    .panel-kpi{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);padding:12px;display:grid;gap:4px}
    .panel-kpi.primary{border-color:color-mix(in srgb,var(--smp-primary) 30%,transparent);background:var(--smp-primary-soft)}
    .panel-kpi span{font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--smp-muted)}
    .panel-kpi strong{font-size:1.05rem;font-weight:700;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .linked-list{display:grid;gap:8px}
    .linked-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--smp-border-soft);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft);text-decoration:none;color:inherit;transition:border-color .15s,background .15s}
    .linked-row:hover{border-color:var(--smp-primary);background:var(--smp-surface)}
    .linked-main{display:grid;gap:2px;min-width:0}
    .linked-main strong{font-size:.84rem;font-weight:700;color:var(--smp-text)}
    .linked-main small{font-size:.74rem;color:var(--smp-muted);overflow-wrap:anywhere}
    .linked-side{display:grid;justify-items:end;gap:4px;flex:0 0 auto}
    .linked-side strong{font-size:.84rem;font-weight:700;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .po-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:.68rem;font-weight:700}
    .po-badge.success{background:var(--smp-success-soft);color:var(--smp-success-deep,var(--smp-success))}
    .po-badge.warning{background:var(--smp-warning-soft);color:var(--smp-warning-deep,var(--smp-warning))}
    .po-badge.primary{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .po-badge.danger{background:var(--smp-danger-soft);color:var(--smp-danger)}
    .po-badge.neutral{background:var(--smp-surface);border:1px solid var(--smp-border);color:var(--smp-muted)}
    .panel-empty{margin:0;font-size:.82rem;color:var(--smp-muted)}
    .mono{font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
    :host-context(html[dir="rtl"]) .supplier-row,:host-context(html[dir="rtl"]) .supplier-form{direction:rtl}
    :host-context(html[dir="rtl"]) .form-actions,:host-context(html[dir="rtl"]) .supplier-actions{justify-content:flex-start}
    :host-context(html[dir="rtl"]) .linked-side{justify-items:start}
    @media(max-width:1050px){
      .supplier-row{grid-template-columns:minmax(140px,1.2fr) minmax(110px,.9fr) minmax(95px,.75fr) auto}
      .supplier-row.head>span:nth-child(2),.supplier-row:not(.head)>.supplier-code{display:none}
    }
    @media(max-width:768px){
      .supplier-toolbar{grid-template-columns:1fr;gap:12px;padding:16px}
      .filter-bar{justify-content:flex-start;flex-direction:column;align-items:stretch}
      .search-field{max-width:none}
      .filter-group{width:100%;overflow-x:auto}
      .filter-chip{flex:1 0 auto}
      .supplier-row.head{display:none}
      .supplier-table{display:grid;gap:10px;padding:12px}
      .supplier-row:not(.head){grid-template-columns:minmax(0,1fr) auto;gap:10px 12px;padding:14px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface)}
      .supplier-name{grid-column:1/-1;padding-bottom:9px;border-bottom:1px solid var(--smp-border-soft)}
      .supplier-name strong{font-size:.98rem}
      .supplier-row:not(.head)>span:not(.supplier-name){display:grid;grid-template-columns:minmax(0,1fr);gap:3px;align-content:start}
      .supplier-row:not(.head)>.supplier-code{display:grid}
      .mobile-field-label{display:block;color:var(--smp-muted);font-size:.67rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
      .supplier-status{justify-self:end}
      .supplier-actions{grid-column:1/-1;justify-content:flex-start;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--smp-border-soft)}
      .supplier-actions button{flex:1 1 110px}
      .panel-kpi-grid{grid-template-columns:1fr}
      .panel-meta{grid-template-columns:1fr}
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
  private readonly invoiceRepo = inject(InvoiceRepository);
  private readonly route = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);

  readonly suppliers = signal<SupplierResponse[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly editing = signal<SupplierEdit | null>(null);
  readonly togglingActivation = signal<SupplierResponse | null>(null);
  readonly showDiscardModal = signal(false);
  readonly originalTaxId = signal('');
  readonly activeFilter = signal<boolean | null>(null);
  readonly searchTerm = signal('');
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly hasNext = signal(false);
  readonly PAGE_SIZE = 20;

  readonly selectedSupplier = signal<SupplierResponse | null>(null);
  readonly linkedOrders = signal<PurchaseOrderResponse[]>([]);
  readonly linkedInvoices = signal<InvoiceSummary[]>([]);
  readonly panelLoading = signal(false);
  readonly invoicesLoading = signal(false);

  private pendingSupplierId: string | null = null;
  private searchDebounce: ReturnType<typeof setTimeout> | null = null;

  readonly openOrdersCount = computed(() =>
    this.linkedOrders().filter((po) => po.status !== 'CLOSED' && po.status !== 'CANCELLED').length,
  );

  readonly linkedOrdersTotalTtc = computed(() =>
    this.linkedOrders().reduce((sum, po) => sum + Number(po.totalTTC ?? 0), 0),
  );

  readonly linkedOrdersCurrency = computed(() =>
    this.linkedOrders().find((po) => !!po.currency)?.currency || this.currencySvc.currency || 'TND',
  );

  readonly activationMessage = computed(() => {
    const s = this.togglingActivation();
    if (!s) return '';
    return s.active
      ? this.translate.instant('admin.suppliers.deactivate_desc') + ' ' + s.name + ' ?'
      : this.translate.instant('admin.suppliers.activate_desc') + ' ' + s.name + ' ?';
  });

  ngOnInit(): void {
    this.pendingSupplierId = this.route.snapshot.queryParamMap.get('supplierId');
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    const query: SupplierListQuery = {
      page: this.page(),
      pageSize: this.PAGE_SIZE,
      ...(this.activeFilter() !== null ? { active: this.activeFilter()! } : {}),
      ...(this.searchTerm().trim() ? { search: this.searchTerm().trim() } : {}),
    };

    this.receivingService.listSuppliers(query).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (r) => {
        this.suppliers.set(r.content);
        this.totalElements.set(r.totalElements);
        this.totalPages.set(r.totalPages);
        this.hasNext.set(r.hasNext);

        const currentSelected = this.selectedSupplier();
        if (currentSelected) {
          const refreshed = r.content.find((s) => s.id === currentSelected.id);
          if (refreshed) this.selectedSupplier.set(refreshed);
        }

        if (this.pendingSupplierId) {
          const targetId = this.pendingSupplierId;
          this.pendingSupplierId = null;
          const match = r.content.find((s) => s.id === targetId);
          if (match) {
            this.openPanel(match);
          } else {
            this.receivingService.getSupplier(targetId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
              next: (supplier) => this.openPanel(supplier),
              error: () => { /* ignore missing deep-link target */ },
            });
          }
        }
      },
      error: () => this.error.set(this.translate.instant('admin.suppliers.load_error')),
    });
  }

  onSearchInput(term: string): void {
    this.searchTerm.set(term);
    if (this.searchDebounce) clearTimeout(this.searchDebounce);
    this.searchDebounce = setTimeout(() => {
      this.page.set(0);
      this.load();
    }, 220);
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

  openPanel(s: SupplierResponse): void {
    this.selectedSupplier.set(s);
    this.linkedOrders.set([]);
    this.linkedInvoices.set([]);
    this.panelLoading.set(true);
    this.invoicesLoading.set(true);

    this.receivingService.listPurchaseOrders({ page: 0, pageSize: 20, supplierId: s.id }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.panelLoading.set(false)),
    ).subscribe({
      next: (res) => this.linkedOrders.set(res.content ?? []),
      error: () => this.linkedOrders.set([]),
    });

    this.invoiceRepo.list(0, 10, { type: 'ACHAT', supplierId: s.id }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.invoicesLoading.set(false)),
    ).subscribe({
      next: (res) => this.linkedInvoices.set(res.content ?? []),
      error: () => this.linkedInvoices.set([]),
    });
  }

  closePanel(): void {
    this.selectedSupplier.set(null);
    this.linkedOrders.set([]);
    this.linkedInvoices.set([]);
  }

  poProgressText(po: PurchaseOrderResponse): string {
    const ordered = (po.lines ?? []).reduce((sum, l) => sum + Number(l.orderedQuantity ?? 0), 0);
    const received = (po.lines ?? []).reduce((sum, l) => sum + Number(l.receivedQuantity ?? 0), 0);
    return `${received}/${ordered}`;
  }

  poStatusClass(status: PurchaseOrderStatus): string {
    switch (status) {
      case 'CLOSED': return 'success';
      case 'RECEIVING':
      case 'APPROVED': return 'primary';
      case 'PENDING': return 'warning';
      case 'CANCELLED': return 'danger';
      default: return 'neutral';
    }
  }

  poStatusLabel(status: PurchaseOrderStatus): string {
    switch (status) {
      case 'CLOSED': return this.translate.instant('workspaces.purchases.status_received');
      case 'RECEIVING': return this.translate.instant('workspaces.purchases.status_partial');
      case 'APPROVED': return this.translate.instant('workspaces.purchases.status_to_receive');
      case 'PENDING': return this.translate.instant('stock.receiving.status_pending');
      case 'CANCELLED': return this.translate.instant('stock.receiving.status_cancelled');
      default: return status;
    }
  }

  startNew(): void {
    this.closePanel();
    this.originalTaxId.set('');
    this.editing.set({ name: '', code: '', matriculeFiscal: '', contactEmail: '', phone: '', active: true });
  }

  editSupplier(s: SupplierResponse): void {
    this.closePanel();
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
    return Boolean(edit.name?.trim() || edit.code?.trim() || edit.matriculeFiscal?.trim() || edit.contactEmail?.trim() || edit.phone?.trim());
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
          this.toast.success(this.translate.instant('admin.suppliers.saved_with_tax_id', { taxId }));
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
