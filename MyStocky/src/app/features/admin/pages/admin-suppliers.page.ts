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
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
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
  address: string;
  city: string;
  paymentTerms: string;
  active: boolean;
}

type SupplierTab = 'identity' | 'contacts' | 'products' | 'orders' | 'receptions' | 'documents' | 'activity';

interface SupplierReceptionItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  unit: string;
  quantityReceived: number;
  baseUnit: string;
  factorToBase: number;
  baseQuantityAdded: number;
  locationCode: string;
  supplierInvoiceRef?: string;
  receivedBy: string;
  receivedAt: string;
}

interface SupplierActivityItem {
  id: string;
  kind: 'supplier' | 'order' | 'reception';
  title: string;
  meta: string;
  timestamp: string;
  orderId?: string;
}

interface SupplierProductRef {
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  lastUnitPriceHT: number;
  currency: string;
  ordersCount: number;
  lastOrderDate: string;
  totalOrdered: number;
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
    SmpButtonComponent,
    TranslatePipe,
  ],
  template: `
    <div class="partner-page">
      <app-page-header
        [eyebrow]="'admin.suppliers.eyebrow' | translate"
        [title]="'admin.suppliers.title' | translate"
        [description]="'admin.suppliers.description' | translate"
      >
        <div class="header-actions">
          <a smpButton variant="secondary" routerLink="/app/stock/receiving">
            {{ 'commercial.nav.purchases' | translate }}
          </a>
          <a smpButton variant="secondary" routerLink="/app/stock/audit">
            {{ 'commercial.suppliers.stock_movements_btn' | translate }}
          </a>
          <button smpButton variant="primary" type="button" (click)="startNew()" [disabled]="editing()">
            <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>
            {{ 'admin.suppliers.add_btn' | translate }}
          </button>
        </div>
      </app-page-header>

      <app-error-state
        *ngIf="error() as err"
        [title]="'admin.suppliers.error_title' | translate"
        [description]="err"
        [retryLabel]="'admin.suppliers.retry_btn' | translate"
        (retry)="load()"
      />

      <ng-container *ngIf="!error()">
        <!-- LIST VIEW (KPIs + UNIFIED FILTER BAR + MASTER-DETAIL TABLE) -->
        <ng-container *ngIf="!editing()">
          <section class="kpi-strip" [attr.aria-label]="'admin.suppliers.title' | translate">
            <article class="kpi-tile tone-primary">
              <span class="kpi-label">{{ 'commercial.suppliers.kpi_total' | translate }}</span>
              <strong class="kpi-value">{{ totalElements() }}</strong>
            </article>
            <article class="kpi-tile tone-success">
              <span class="kpi-label">{{ 'commercial.suppliers.kpi_active_page' | translate }}</span>
              <strong class="kpi-value">{{ activeCount() }}</strong>
            </article>
            <article class="kpi-tile tone-warning">
              <span class="kpi-label">{{ 'commercial.suppliers.kpi_inactive_page' | translate }}</span>
              <strong class="kpi-value">{{ inactiveCount() }}</strong>
            </article>
            <article class="kpi-tile tone-violet">
              <span class="kpi-label">{{ 'commercial.suppliers.kpi_open_orders' | translate }}</span>
              <strong class="kpi-value">{{ directoryOpenOrdersCount() }}</strong>
            </article>
          </section>

          <section class="toolbar-card smp-card">
            <div class="toolbar-intro">
              <strong class="filter-count">{{ totalElements() }} <span>{{ 'commercial.suppliers.results_label' | translate }}</span></strong>
              <button
                *ngIf="hasActiveFilters()"
                type="button"
                class="reset-link"
                (click)="resetFilters()"
              >
                {{ 'commercial.common.reset_filters' | translate }}
              </button>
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

              <div class="filter-group" role="group" [attr.aria-label]="'commercial.common.status_filter' | translate">
                <button type="button" class="filter-chip" [class.active]="activeFilter() === null" [attr.aria-pressed]="activeFilter() === null" (click)="setActiveFilter(null)">
                  {{ 'commercial.common.filter_all' | translate }}
                </button>
                <button type="button" class="filter-chip" [class.active]="activeFilter() === true" [attr.aria-pressed]="activeFilter() === true" (click)="setActiveFilter(true)">
                  {{ 'commercial.common.filter_active' | translate }}
                </button>
                <button type="button" class="filter-chip" [class.active]="activeFilter() === false" [attr.aria-pressed]="activeFilter() === false" (click)="setActiveFilter(false)">
                  {{ 'commercial.common.filter_inactive' | translate }}
                </button>
              </div>
            </div>
          </section>

          <section class="table-card smp-card">
            <app-skeleton-list *ngIf="loading()" variant="table-row" [rows]="6" />
            <app-empty-state
              *ngIf="!loading() && suppliers().length === 0"
              icon="box"
              [title]="'admin.suppliers.empty_title' | translate"
              [description]="'admin.suppliers.empty_desc' | translate"
            >
              <button *ngIf="hasActiveFilters()" smpButton variant="secondary" type="button" (click)="resetFilters()">
                {{ 'commercial.common.reset_filters' | translate }}
              </button>
              <button *ngIf="!hasActiveFilters()" smpButton variant="primary" type="button" (click)="startNew()">
                {{ 'admin.suppliers.add_btn' | translate }}
              </button>
            </app-empty-state>

            <div class="data-table" *ngIf="!loading() && suppliers().length > 0">
              <div class="table-row head">
                <span>{{ 'admin.suppliers.col_name' | translate }}</span>
                <span>{{ 'admin.suppliers.col_code' | translate }}</span>
                <span>{{ 'admin.suppliers.col_phone' | translate }}</span>
                <span>{{ 'commercial.suppliers.col_orders' | translate }}</span>
                <span>{{ 'commercial.suppliers.col_last_activity' | translate }}</span>
                <span>{{ 'commercial.common.col_status' | translate }}</span>
                <span></span>
              </div>

              <div
                *ngFor="let s of suppliers(); trackBy: trackById"
                class="table-row clickable"
                role="button"
                tabindex="0"
                [class.inactive]="!s.active"
                [class.selected]="selectedSupplier()?.id === s.id"
                [attr.aria-selected]="selectedSupplier()?.id === s.id"
                (click)="openPanel(s)"
                (keydown.enter)="openPanel(s)"
                (keydown.space)="$event.preventDefault(); openPanel(s)"
              >
                <span class="cell-primary">
                  <strong>{{ s.name }}</strong>
                  <small>{{ s.contactEmail || s.city || s.matriculeFiscal || s.code }}</small>
                </span>
                <span class="cell-mono"><small class="mobile-label">{{ 'admin.suppliers.col_code' | translate }}</small>{{ s.code || '—' }}</span>
                <span class="cell-mono"><small class="mobile-label">{{ 'admin.suppliers.col_phone' | translate }}</small>{{ s.phone || '—' }}</span>
                <span class="cell-orders">
                  <small class="mobile-label">{{ 'commercial.suppliers.col_orders' | translate }}</small>
                  <strong>{{ s.ordersCount ?? 0 }}</strong>
                  <span class="orders-sub" *ngIf="(s.openOrdersCount ?? 0) > 0">· {{ s.openOrdersCount }} {{ 'commercial.suppliers.open_short' | translate }}</span>
                </span>
                <span class="cell-mono cell-muted"><small class="mobile-label">{{ 'commercial.suppliers.col_last_activity' | translate }}</small>{{ s.lastActivityAt ? (s.lastActivityAt | date:'dd/MM/yyyy') : '—' }}</span>
                <span class="cell-status">
                  <span class="status-pill" [class.active]="s.active" [class.inactive]="!s.active">
                    {{ s.active ? ('admin.suppliers.status_active' | translate) : ('admin.suppliers.status_inactive' | translate) }}
                  </span>
                </span>
                <div class="row-actions" (click)="$event.stopPropagation()">
                  <button smpButton variant="ghost" size="sm" type="button" (click)="openPanel(s)">{{ 'commercial.suppliers.open_panel' | translate }}</button>
                  <button smpButton variant="ghost" size="sm" type="button" (click)="editSupplier(s)">{{ 'admin.suppliers.edit' | translate }}</button>
                  <a smpButton variant="link" size="sm" routerLink="/app/stock/receiving/new" [queryParams]="{ supplierId: s.id }">{{ 'commercial.suppliers.quick_order_short' | translate }}</a>
                </div>
              </div>
            </div>

            <footer class="pagination" *ngIf="totalPages() > 1">
              <button type="button" smpButton variant="ghost" size="sm" (click)="changePage(page() - 1)" [disabled]="page() === 0">
                {{ 'admin.suppliers.prev' | translate }}
              </button>
              <span class="page-info">{{ page() + 1 }} / {{ totalPages() }} · {{ totalElements() }} {{ 'commercial.suppliers.results_label' | translate }}</span>
              <button type="button" smpButton variant="ghost" size="sm" (click)="changePage(page() + 1)" [disabled]="!hasNext()">
                {{ 'admin.suppliers.next' | translate }}
              </button>
            </footer>
          </section>
        </ng-container>

        <!-- DEDICATED STRUCTURED FORM VIEW -->
        <section class="form-card smp-card" *ngIf="editing() as edit">
          <div class="form-heading">
            <span class="form-heading-mark" aria-hidden="true">{{ edit.id ? '↗' : '+' }}</span>
            <div>
              <span class="form-kicker">{{ 'admin.suppliers.eyebrow' | translate }}</span>
              <h3>{{ edit.id ? ('admin.suppliers.edit_title' | translate) : ('admin.suppliers.new_title' | translate) }}</h3>
            </div>
            <button type="button" smpButton variant="ghost" size="sm" class="form-back-btn" (click)="promptCancelEdit()">
              ← {{ 'commercial.common.back_to_list' | translate }}
            </button>
          </div>

          <div class="form-section">
            <span class="form-section-label">{{ 'admin.suppliers.section_required' | translate }}</span>
            <div class="form-grid form-grid-2">
              <label class="field-required">
                <span>{{ 'admin.suppliers.name' | translate }} *</span>
                <input type="text" [(ngModel)]="edit.name" name="name" required
                  [attr.aria-invalid]="!edit.name.trim()" autocomplete="organization" />
              </label>
              <label class="field-required">
                <span>{{ 'admin.suppliers.code' | translate }} *</span>
                <input type="text" [(ngModel)]="edit.code" name="code" required
                  [attr.aria-invalid]="!edit.code.trim()" autocomplete="off" />
              </label>
              <label class="tax-id-field field-required">
                <span>{{ 'admin.suppliers.tax_id' | translate }} *</span>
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
              <label>
                <span>{{ 'admin.suppliers.email' | translate }}</span>
                <input type="email" [(ngModel)]="edit.contactEmail" name="contactEmail" autocomplete="email" />
              </label>
              <label>
                <span>{{ 'admin.suppliers.phone' | translate }}</span>
                <input type="tel" [(ngModel)]="edit.phone" name="phone" autocomplete="tel" />
              </label>
              <label>
                <span>{{ 'commercial.suppliers.address' | translate }}</span>
                <input type="text" [(ngModel)]="edit.address" name="address" autocomplete="street-address" />
              </label>
              <label>
                <span>{{ 'commercial.suppliers.city' | translate }}</span>
                <input type="text" [(ngModel)]="edit.city" name="city" autocomplete="address-level2" />
              </label>
              <label class="tax-id-field">
                <span>{{ 'commercial.suppliers.payment_terms' | translate }}</span>
                <input type="text" [(ngModel)]="edit.paymentTerms" name="paymentTerms" placeholder="30 jours fin de mois" />
              </label>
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
            <button smpButton variant="secondary" type="button" (click)="promptCancelEdit()">{{ 'admin.suppliers.cancel' | translate }}</button>
            <button smpButton variant="primary" type="button" (click)="save()" [loading]="saving()" [disabled]="!canSave(edit)">
              <span *ngIf="!saving() && canSave(edit)">✓ </span>{{ saving() ? ('admin.suppliers.saving' | translate) : ('admin.suppliers.save_btn' | translate) }}
            </button>
          </div>
        </section>
      </ng-container>
    </div>

    <!-- CONTEXTUAL TABBED SUPPLIER FICHE -->
    <app-smp-detail-panel
      [open]="!!selectedSupplier()"
      [eyebrow]="'commercial.suppliers.panel_eyebrow' | translate"
      [title]="selectedSupplier()?.name ?? ''"
      [subtitle]="selectedSupplier() ? selectedSupplier()!.code + (selectedSupplier()!.matriculeFiscal ? ' · ' + selectedSupplier()!.matriculeFiscal : '') : ''"
      [closeLabel]="'workspaces.shell.close_panel' | translate"
      width="620px"
      (close)="closePanel()"
    >
      <ng-container *ngIf="selectedSupplier() as s">
        <span panelHeaderActions class="status-pill" [class.active]="s.active" [class.inactive]="!s.active">
          {{ s.active ? ('admin.suppliers.status_active' | translate) : ('admin.suppliers.status_inactive' | translate) }}
        </span>

        <!-- 7-Tab Navigation -->
        <nav class="panel-tabs" role="tablist">
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'identity'" [attr.aria-selected]="activeTab() === 'identity'" (click)="activeTab.set('identity')">
            {{ 'commercial.suppliers.tab_identity' | translate }}
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'contacts'" [attr.aria-selected]="activeTab() === 'contacts'" (click)="activeTab.set('contacts')">
            {{ 'commercial.suppliers.tab_contacts' | translate }} ({{ s.contacts?.length ?? 0 }})
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'products'" [attr.aria-selected]="activeTab() === 'products'" (click)="activeTab.set('products')">
            {{ 'commercial.suppliers.tab_products' | translate }} ({{ productReferences().length }})
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'orders'" [attr.aria-selected]="activeTab() === 'orders'" (click)="activeTab.set('orders')">
            {{ 'commercial.suppliers.tab_orders' | translate }} ({{ linkedOrders().length }})
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'receptions'" [attr.aria-selected]="activeTab() === 'receptions'" (click)="activeTab.set('receptions')">
            {{ 'commercial.suppliers.tab_receptions' | translate }} ({{ linkedReceptions().length }})
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'documents'" [attr.aria-selected]="activeTab() === 'documents'" (click)="activeTab.set('documents')">
            {{ 'commercial.suppliers.tab_documents' | translate }} ({{ documentsCount() }})
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'activity'" [attr.aria-selected]="activeTab() === 'activity'" (click)="activeTab.set('activity')">
            {{ 'commercial.suppliers.tab_activity' | translate }} ({{ activityTimeline().length }})
          </button>
        </nav>

        <!-- TAB 1: GENERAL & PROCUREMENT FLOW -->
        <ng-container *ngIf="activeTab() === 'identity'">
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
              <div>
                <dt>{{ 'commercial.suppliers.address' | translate }}</dt>
                <dd>{{ s.address || '—' }}</dd>
              </div>
              <div>
                <dt>{{ 'commercial.suppliers.payment_terms' | translate }}</dt>
                <dd>{{ s.paymentTerms || '—' }}</dd>
              </div>
            </dl>
          </section>

          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.flow_title' | translate }}</h3>
            </header>
            <div class="flow-stepper">
              <a class="flow-step" routerLink="/app/stock/receiving/new" [queryParams]="{ supplierId: s.id }">
                <span class="step-num">1</span>
                <strong>{{ 'commercial.suppliers.flow_order' | translate }}</strong>
                <small>{{ 'commercial.suppliers.flow_order_hint' | translate }}</small>
              </a>
              <span class="flow-arrow" aria-hidden="true">→</span>
              <a class="flow-step" routerLink="/app/stock/receiving" [queryParams]="{ supplierId: s.id }">
                <span class="step-num">2</span>
                <strong>{{ 'commercial.suppliers.flow_receive' | translate }}</strong>
                <small>{{ 'commercial.suppliers.flow_receive_hint' | translate }}</small>
              </a>
              <span class="flow-arrow" aria-hidden="true">→</span>
              <a class="flow-step" routerLink="/app/stock/audit">
                <span class="step-num">3</span>
                <strong>{{ 'commercial.suppliers.flow_stock' | translate }}</strong>
                <small>{{ 'commercial.suppliers.flow_stock_hint' | translate }}</small>
              </a>
            </div>
          </section>

          <section class="panel-kpi-grid-3" *ngIf="!panelLoading() && linkedOrders().length > 0">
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
              <strong>{{ currencySvc.formatInCurrency(linkedOrdersTotalTtc(), linkedOrdersCurrency()) }}</strong>
            </article>
          </section>
        </ng-container>

        <!-- TAB 2: CONTACTS -->
        <ng-container *ngIf="activeTab() === 'contacts'">
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.contacts_title' | translate }}</h3>
            </header>

            <p class="panel-empty" *ngIf="!s.contacts || s.contacts.length === 0">
              {{ 'commercial.suppliers.no_contacts' | translate }}
            </p>

            <div class="linked-list" *ngIf="s.contacts && s.contacts.length > 0">
              <div *ngFor="let c of s.contacts" class="linked-row static">
                <div class="linked-main">
                  <strong>
                    {{ c.name }}
                    <span class="po-badge primary" *ngIf="c.primary">{{ 'commercial.suppliers.primary_contact' | translate }}</span>
                  </strong>
                  <small>{{ c.role || '—' }}</small>
                  <small class="mono">{{ c.phone || '—' }}<ng-container *ngIf="c.email"> · {{ c.email }}</ng-container></small>
                </div>
              </div>
            </div>
          </section>
        </ng-container>

        <!-- TAB 3: PURCHASE ORDERS & RECEIVINGS -->
        <ng-container *ngIf="activeTab() === 'orders'">
          <section class="panel-kpi-grid-3" *ngIf="!panelLoading() && linkedOrders().length > 0">
            <article class="panel-kpi">
              <span>{{ 'commercial.suppliers.kpi_orders' | translate }}</span>
              <strong>{{ linkedOrders().length }}</strong>
            </article>
            <article class="panel-kpi" [class.warning]="openOrdersCount() > 0">
              <span>{{ 'commercial.suppliers.kpi_open_orders' | translate }}</span>
              <strong>{{ openOrdersCount() }}</strong>
            </article>
            <article class="panel-kpi primary">
              <span>{{ 'commercial.suppliers.kpi_orders_total' | translate }}</span>
              <strong>{{ currencySvc.formatInCurrency(linkedOrdersTotalTtc(), linkedOrdersCurrency()) }}</strong>
            </article>
          </section>

          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.linked_orders_title' | translate }}</h3>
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
        </ng-container>

        <!-- TAB 3: PRODUCT REFERENCES DERIVED FROM REAL PO LINES -->
        <ng-container *ngIf="activeTab() === 'products'">
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.products_title' | translate }}</h3>
              <span class="panel-hint">{{ 'commercial.suppliers.products_source_hint' | translate }}</span>
            </header>

            <app-skeleton-list *ngIf="panelLoading()" variant="table-row" [rows]="3" />

            <p class="panel-empty" *ngIf="!panelLoading() && productReferences().length === 0">
              {{ 'commercial.suppliers.no_products' | translate }}
            </p>

            <div class="linked-list" *ngIf="!panelLoading() && productReferences().length > 0">
              <div *ngFor="let ref of productReferences()" class="linked-row static">
                <div class="linked-main">
                  <strong>{{ ref.productName }}</strong>
                  <small class="mono">
                    {{ ref.productSku }} · {{ ref.ordersCount }} {{ 'commercial.suppliers.po_count_short' | translate }}
                    · {{ ref.totalOrdered }} {{ ref.unit }}
                  </small>
                </div>
                <div class="linked-side">
                  <span class="po-badge neutral">{{ 'commercial.suppliers.last_price_ht' | translate }}</span>
                  <strong class="mono">{{ currencySvc.formatInCurrency(ref.lastUnitPriceHT, ref.currency) }}</strong>
                </div>
              </div>
            </div>
          </section>
        </ng-container>

        <!-- TAB 5: RECEPTIONS HISTORY -->
        <ng-container *ngIf="activeTab() === 'receptions'">
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.receptions_title' | translate }}</h3>
              <a class="panel-inline-link" routerLink="/app/stock/audit">
                {{ 'commercial.suppliers.stock_movements_btn' | translate }} ↗
              </a>
            </header>

            <app-skeleton-list *ngIf="panelLoading()" variant="table-row" [rows]="2" />

            <p class="panel-empty" *ngIf="!panelLoading() && linkedReceptions().length === 0">
              {{ 'commercial.suppliers.no_receptions' | translate }}
            </p>

            <div class="linked-list" *ngIf="!panelLoading() && linkedReceptions().length > 0">
              <div *ngFor="let r of linkedReceptions()" class="linked-row static">
                <div class="linked-main">
                  <strong>{{ r.productName }}</strong>
                  <small class="mono">
                    {{ r.orderId }} · +{{ r.quantityReceived }} {{ r.unit }}
                    <ng-container *ngIf="r.factorToBase > 1"> (×{{ r.factorToBase }} = +{{ r.baseQuantityAdded }} {{ r.baseUnit }})</ng-container>
                    · {{ r.locationCode }}
                  </small>
                  <small>{{ r.receivedAt | date:'dd/MM/yyyy HH:mm' }} · {{ r.receivedBy }}</small>
                </div>
                <div class="linked-side">
                  <a class="panel-inline-link" [routerLink]="['/app/stock/receiving', r.orderId]">{{ 'commercial.suppliers.open_po' | translate }}</a>
                  <a class="panel-inline-link" [routerLink]="['/app/stock/movements', r.productId]">{{ 'commercial.suppliers.view_movement' | translate }} ↗</a>
                </div>
              </div>
            </div>
          </section>
        </ng-container>

        <!-- TAB 6: PURCHASE INVOICES & SUPPLIER DOCUMENT REFS -->
        <ng-container *ngIf="activeTab() === 'documents'">
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.linked_invoices_title' | translate }}</h3>
              <a class="panel-inline-link" routerLink="/app/invoices/purchase/create" [queryParams]="{ supplierId: s.id }">
                + {{ 'commercial.suppliers.new_purchase_invoice' | translate }}
              </a>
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

          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.order_refs_title' | translate }}</h3>
            </header>

            <p class="panel-empty" *ngIf="!panelLoading() && poInvoiceRefs().length === 0">
              {{ 'commercial.suppliers.no_order_refs' | translate }}
            </p>

            <div class="linked-list" *ngIf="!panelLoading() && poInvoiceRefs().length > 0">
              <a
                *ngFor="let po of poInvoiceRefs()"
                class="linked-row"
                [routerLink]="['/app/stock/receiving', po.id]"
              >
                <div class="linked-main">
                  <strong class="mono">{{ po.supplierInvoiceRef }}</strong>
                  <small>{{ po.id }} · {{ po.createdAt | date:'dd/MM/yyyy' }}</small>
                </div>
                <div class="linked-side">
                  <span class="po-badge neutral">{{ 'commercial.suppliers.open_po' | translate }} ↗</span>
                </div>
              </a>
            </div>
          </section>
        </ng-container>

        <!-- TAB 7: CHRONOLOGICAL ACTIVITY -->
        <ng-container *ngIf="activeTab() === 'activity'">
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.suppliers.activity_title' | translate }}</h3>
            </header>

            <p class="panel-empty" *ngIf="activityTimeline().length === 0">
              {{ 'commercial.suppliers.no_activity' | translate }}
            </p>

            <div class="activity-list" *ngIf="activityTimeline().length > 0">
              <div *ngFor="let ev of activityTimeline()" class="activity-row" [class]="ev.kind">
                <span class="activity-dot" aria-hidden="true"></span>
                <div class="activity-body">
                  <strong>{{ ev.title }}</strong>
                  <small>{{ ev.timestamp | date:'dd/MM/yyyy HH:mm' }} · {{ ev.meta }}</small>
                </div>
                <a *ngIf="ev.orderId" class="panel-inline-link" [routerLink]="['/app/stock/receiving', ev.orderId]">{{ ev.orderId }}</a>
              </div>
            </div>
          </section>
        </ng-container>

        <ng-container panelFooter>
          <button type="button" smpButton variant="secondary" (click)="editSupplier(s)">
            {{ 'admin.suppliers.edit' | translate }}
          </button>
          <button
            type="button"
            smpButton
            [variant]="s.active ? 'warning' : 'success'"
            (click)="confirmToggleActivation(s)"
          >
            {{ s.active ? ('admin.suppliers.deactivate' | translate) : ('admin.suppliers.activate' | translate) }}
          </button>
          <a smpButton variant="primary" routerLink="/app/stock/receiving/new" [queryParams]="{ supplierId: s.id }">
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
  `,
  styles: [`
    .partner-page{display:grid;gap:14px;min-width:0}
    .header-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .action-icon{width:16px;height:16px;flex:0 0 16px}

    /* Compact KPI strip */
    .kpi-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
    .kpi-tile{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:11px 14px;border-radius:var(--smp-radius-sm);background:var(--smp-surface);border:1px solid var(--smp-border);border-inline-start:3px solid var(--smp-primary)}
    .kpi-tile.tone-success{border-inline-start-color:var(--smp-success)}
    .kpi-tile.tone-warning{border-inline-start-color:var(--smp-warning)}
    .kpi-tile.tone-violet{border-inline-start-color:var(--smp-violet)}
    .kpi-label{font-size:.75rem;font-weight:600;color:var(--smp-muted)}
    .kpi-value{font-size:1.25rem;font-weight:800;color:var(--smp-text);font-variant-numeric:tabular-nums}

    /* Unified Toolbar */
    .toolbar-card{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-radius:var(--smp-radius-md)}
    .toolbar-intro{display:flex;align-items:baseline;gap:12px}
    .filter-count{font-size:1.05rem;font-weight:800;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .filter-count span{font-size:.8rem;font-weight:600;color:var(--smp-muted)}
    .reset-link{border:0;background:transparent;padding:0;color:var(--smp-primary);font-size:.76rem;font-weight:700;cursor:pointer}
    .reset-link:hover{text-decoration:underline}
    .filter-bar{display:flex;align-items:center;flex-wrap:wrap;gap:8px;flex:1;justify-content:flex-end}
    .search-field{display:flex;align-items:center;gap:8px;min-width:220px;flex:1 1 240px;max-width:360px;padding:0 11px;min-height:36px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-muted)}
    .search-field:focus-within{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .search-field input{width:100%;border:0;background:transparent;color:var(--smp-text);font:inherit;font-size:.84rem;outline:none}
    .filter-group{display:flex;gap:3px;padding:3px;border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft)}
    .filter-chip{min-height:28px;padding:4px 10px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--smp-muted);font-size:.78rem;font-weight:600;cursor:pointer;transition:all .14s}
    .filter-chip.active{border-color:var(--smp-border);background:var(--smp-surface);color:var(--smp-primary)}

    /* Compact Table */
    .table-card{display:grid;gap:0;padding:0;overflow:hidden;border-radius:var(--smp-radius-md)}
    .data-table{display:grid;gap:0}
    .table-row{display:grid;grid-template-columns:minmax(180px,1.5fr) minmax(85px,.6fr) minmax(115px,.8fr) minmax(90px,.65fr) minmax(95px,.7fr) minmax(80px,.55fr) auto;align-items:center;gap:10px;padding:11px 16px;border-bottom:1px solid var(--smp-border-soft);transition:background .12s}
    .table-row.head{background:var(--smp-surface-soft);border-bottom:1px solid var(--smp-border);font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted);padding-block:10px}
    .table-row.clickable{cursor:pointer}
    .table-row.clickable:hover{background:var(--smp-surface-soft)}
    .table-row.selected{background:var(--smp-primary-soft);border-inline-start:3px solid var(--smp-primary)}
    .table-row.inactive{opacity:.68}
    .table-row:last-child{border-bottom:0}
    .cell-primary{display:grid;gap:1px;min-width:0}
    .cell-primary strong{font-size:.9rem;font-weight:700;color:var(--smp-text)}
    .cell-primary small{font-size:.74rem;color:var(--smp-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .cell-mono{font-size:.81rem;color:var(--smp-text);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    .cell-muted{color:var(--smp-muted)}
    .cell-orders{font-size:.84rem;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .orders-sub{font-size:.72rem;font-weight:600;color:var(--smp-primary)}
    .mobile-label{display:none}
    .status-pill{display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;font-size:.68rem;font-weight:700}
    .status-pill.active{background:var(--smp-success-soft);color:var(--smp-success-deep,var(--smp-success))}
    .status-pill.inactive{background:var(--smp-warning-soft);color:var(--smp-warning-deep,var(--smp-warning))}
    .row-actions{display:flex;align-items:center;gap:4px;justify-content:flex-end}

    .pagination{display:flex;align-items:center;justify-content:center;gap:14px;padding:11px 16px;border-top:1px solid var(--smp-border-soft);background:var(--smp-surface-soft)}
    .page-info{font-size:.8rem;color:var(--smp-muted);font-variant-numeric:tabular-nums}

    /* Dedicated structured form */
    .form-card{display:grid;gap:0;padding:0;overflow:hidden;border-radius:var(--smp-radius-md)}
    .form-heading{display:flex;align-items:center;gap:12px;padding:16px 22px;border-bottom:1px solid var(--smp-border-soft);background:var(--smp-surface-soft)}
    .form-heading-mark{display:grid;place-items:center;width:38px;height:38px;border-radius:10px;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:1.2rem;font-weight:700}
    .form-kicker{font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--smp-muted)}
    .form-heading h3{margin:2px 0 0;font-size:1.1rem;font-weight:800;color:var(--smp-text)}
    .form-back-btn{margin-inline-start:auto}
    .form-section{display:grid;gap:12px;margin:0 22px;padding:16px 0;border-bottom:1px solid var(--smp-border-soft)}
    .form-section:last-of-type{border-bottom:none}
    .form-section-label{display:flex;align-items:center;gap:8px;font-size:.74rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--smp-text)}
    .form-section-label::before{content:'';width:3px;height:13px;border-radius:999px;background:var(--smp-primary)}
    .form-grid{display:grid;gap:14px}
    .form-grid-2{grid-template-columns:repeat(2,minmax(0,1fr))}
    .form-grid label{display:grid;gap:5px}
    .form-grid label span{font-size:.8rem;font-weight:600;color:var(--smp-muted)}
    .form-grid input{width:100%;min-height:40px;padding:8px 12px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-text);font:inherit}
    .tax-id-field{grid-column:1/-1}
    .checkbox-label{display:flex;align-items:center;gap:10px;width:max-content;padding:8px 12px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft)}
    .checkbox-label input{width:16px;height:16px;accent-color:var(--smp-primary)}
    .form-actions{display:flex;justify-content:flex-end;gap:10px;padding:12px 22px;border-top:1px solid var(--smp-border);background:var(--smp-surface-soft)}
    .field-hint,.field-format{font-size:.72rem;color:var(--smp-muted)}
    .field-error{font-size:.74rem;color:var(--smp-danger);font-weight:600}
    .field-success{font-size:.74rem;color:var(--smp-success);font-weight:600}
    .field-normalized{font-size:.72rem;color:var(--smp-primary);font-style:italic}
    .field-warning{font-size:.74rem;color:var(--smp-warning);font-weight:600}
    .input-valid{border-color:var(--smp-success)!important}
    .input-invalid{border-color:var(--smp-danger)!important}

    /* Tabbed Detail Panel */
    .panel-tabs{display:flex;gap:3px;padding:3px;border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft);overflow-x:auto}
    .tab-btn{flex:1 0 auto;min-height:32px;padding:5px 9px;border:0;border-radius:7px;background:transparent;color:var(--smp-muted);font-size:.74rem;font-weight:700;cursor:pointer;transition:all .14s;white-space:nowrap}
    .tab-btn.active{background:var(--smp-surface);color:var(--smp-primary);box-shadow:var(--smp-shadow-sm)}
    .panel-card{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:var(--smp-radius-md);padding:14px 16px;display:grid;gap:10px}
    .panel-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .panel-card-head h3{margin:0;font-size:.86rem;font-weight:700;color:var(--smp-text)}
    .panel-hint{font-size:.72rem;color:var(--smp-muted)}
    .panel-inline-link{font-size:.76rem;font-weight:700;color:var(--smp-primary);text-decoration:none}
    .panel-inline-link:hover{text-decoration:underline}
    .panel-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;margin:0}
    .panel-meta dt{font-size:.67rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted)}
    .panel-meta dd{margin:2px 0 0;font-size:.85rem;color:var(--smp-text);overflow-wrap:anywhere}

    /* Procurement flow stepper */
    .flow-stepper{display:grid;grid-template-columns:1fr auto 1fr auto 1fr;align-items:center;gap:6px}
    .flow-step{display:grid;gap:2px;padding:9px 10px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft);text-decoration:none;color:inherit;transition:border-color .12s,background .12s}
    .flow-step:hover{border-color:var(--smp-primary);background:var(--smp-surface)}
    .step-num{display:inline-grid;place-items:center;width:19px;height:19px;border-radius:999px;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:.68rem;font-weight:800}
    .flow-step strong{font-size:.78rem;color:var(--smp-text)}
    .flow-step small{font-size:.68rem;color:var(--smp-muted)}
    .flow-arrow{color:var(--smp-muted);font-weight:700;font-size:.9rem}

    .panel-kpi-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    .panel-kpi{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);padding:11px 12px;display:grid;gap:2px}
    .panel-kpi.primary{background:var(--smp-primary-soft);border-color:color-mix(in srgb,var(--smp-primary) 28%,transparent)}
    .panel-kpi.warning{background:var(--smp-warning-soft);border-color:color-mix(in srgb,var(--smp-warning) 30%,transparent)}
    .panel-kpi span{font-size:.66rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--smp-muted)}
    .panel-kpi strong{font-size:.98rem;font-weight:800;color:var(--smp-text);font-variant-numeric:tabular-nums}

    .linked-list{display:grid;gap:7px}
    .linked-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border:1px solid var(--smp-border-soft);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft);text-decoration:none;color:inherit;transition:border-color .12s,background .12s}
    .linked-row:not(.static):hover{border-color:var(--smp-primary);background:var(--smp-surface)}
    .linked-main{display:grid;gap:2px;min-width:0}
    .linked-main strong{font-size:.83rem;font-weight:700;color:var(--smp-text)}
    .linked-main small{font-size:.72rem;color:var(--smp-muted);overflow-wrap:anywhere}
    .linked-side{display:grid;justify-items:end;gap:3px;flex:0 0 auto}
    .linked-side strong{font-size:.83rem;font-weight:700;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .po-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:.66rem;font-weight:700}
    .po-badge.success{background:var(--smp-success-soft);color:var(--smp-success-deep,var(--smp-success))}
    .po-badge.warning{background:var(--smp-warning-soft);color:var(--smp-warning-deep,var(--smp-warning))}
    .po-badge.primary{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .po-badge.danger{background:var(--smp-danger-soft);color:var(--smp-danger)}
    .po-badge.neutral{background:var(--smp-surface);border:1px solid var(--smp-border);color:var(--smp-muted)}
    .panel-empty{margin:0;font-size:.8rem;color:var(--smp-muted)}
    .activity-list{display:grid;gap:8px}
    .activity-row{display:grid;grid-template-columns:10px minmax(0,1fr) auto;align-items:start;gap:10px;padding:9px 11px;border:1px solid var(--smp-border-soft);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft)}
    .activity-dot{width:8px;height:8px;border-radius:999px;background:var(--smp-muted);margin-top:5px}
    .activity-row.order .activity-dot{background:var(--smp-primary)}
    .activity-row.reception .activity-dot{background:var(--smp-success)}
    .activity-body{display:grid;gap:2px;min-width:0}
    .activity-body strong{font-size:.82rem;color:var(--smp-text)}
    .activity-body small{font-size:.72rem;color:var(--smp-muted)}
    .mono{font-variant-numeric:tabular-nums}

    :host-context(html[dir="rtl"]) .table-row,:host-context(html[dir="rtl"]) .form-card{direction:rtl}
    :host-context(html[dir="rtl"]) .row-actions,:host-context(html[dir="rtl"]) .form-actions{justify-content:flex-start}
    :host-context(html[dir="rtl"]) .linked-side{justify-items:start}
    :host-context(html[dir="rtl"]) .flow-arrow{transform:scaleX(-1)}

    @media(max-width:1080px){
      .kpi-strip{grid-template-columns:repeat(2,minmax(0,1fr))}
      .table-row{grid-template-columns:minmax(160px,1.4fr) minmax(90px,.7fr) minmax(85px,.6fr) minmax(85px,.6fr) auto}
      .table-row.head>span:nth-child(2),.table-row:not(.head)>span:nth-child(2),
      .table-row.head>span:nth-child(5),.table-row:not(.head)>span:nth-child(5){display:none}
    }
    @media(max-width:768px){
      .kpi-strip{grid-template-columns:1fr 1fr}
      .toolbar-card{flex-direction:column;align-items:stretch}
      .filter-bar{justify-content:flex-start}
      .search-field{max-width:none}
      .table-row.head{display:none}
      .table-row{grid-template-columns:1fr;gap:8px;padding:13px 14px}
      .mobile-label{display:inline;margin-inline-end:6px;font-size:.7rem;font-weight:700;color:var(--smp-muted);text-transform:uppercase}
      .row-actions{justify-content:flex-start;flex-wrap:wrap}
      .form-grid-2,.panel-meta,.panel-kpi-grid-3{grid-template-columns:1fr}
      .tax-id-field{grid-column:auto}
      .flow-stepper{grid-template-columns:1fr}
      .flow-arrow{display:none}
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
  readonly activeTab = signal<SupplierTab>('identity');
  readonly linkedOrders = signal<PurchaseOrderResponse[]>([]);
  readonly linkedInvoices = signal<InvoiceSummary[]>([]);
  readonly panelLoading = signal(false);
  readonly invoicesLoading = signal(false);

  private pendingSupplierId: string | null = null;
  private searchDebounce: ReturnType<typeof setTimeout> | null = null;

  readonly activeCount = computed(() => this.suppliers().filter((s) => s.active).length);
  readonly inactiveCount = computed(() => this.suppliers().filter((s) => !s.active).length);
  readonly directoryOpenOrdersCount = computed(() =>
    this.suppliers().reduce((sum, s) => sum + Number(s.openOrdersCount ?? 0), 0),
  );

  readonly hasActiveFilters = computed(() =>
    Boolean(this.searchTerm().trim() || this.activeFilter() !== null),
  );

  readonly openOrdersCount = computed(() =>
    this.linkedOrders().filter((po) => po.status !== 'CLOSED' && po.status !== 'CANCELLED').length,
  );

  readonly linkedOrdersTotalTtc = computed(() =>
    this.linkedOrders().reduce((sum, po) => sum + Number(po.totalTTC ?? 0), 0),
  );

  readonly linkedOrdersCurrency = computed(() =>
    this.linkedOrders().find((po) => !!po.currency)?.currency || this.currencySvc.currency || 'TND',
  );

  readonly productReferences = computed<SupplierProductRef[]>(() => {
    const map = new Map<string, SupplierProductRef>();
    for (const po of this.linkedOrders()) {
      for (const line of po.lines ?? []) {
        const key = `${line.productId}::${line.unit}`;
        const existing = map.get(key);
        const unitPriceHT = Number(line.unitPriceHT ?? line.unitPrice ?? 0);
        const poDate = po.createdAt || '';
        if (!existing) {
          map.set(key, {
            productId: line.productId,
            productSku: line.productSku || line.productId,
            productName: line.productName || line.productSku || line.productId,
            unit: line.unit || 'piece',
            lastUnitPriceHT: unitPriceHT,
            currency: po.currency || this.currencySvc.currency || 'TND',
            ordersCount: 1,
            lastOrderDate: poDate,
            totalOrdered: Number(line.orderedQuantity ?? 0),
          });
        } else {
          existing.ordersCount += 1;
          existing.totalOrdered += Number(line.orderedQuantity ?? 0);
          if (poDate && (!existing.lastOrderDate || poDate >= existing.lastOrderDate)) {
            existing.lastOrderDate = poDate;
            existing.lastUnitPriceHT = unitPriceHT;
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.productName.localeCompare(b.productName));
  });

  readonly poInvoiceRefs = computed(() =>
    this.linkedOrders().filter((po) => Boolean(po.supplierInvoiceRef)),
  );

  readonly documentsCount = computed(() =>
    this.linkedInvoices().length + this.poInvoiceRefs().length,
  );

  readonly linkedReceptions = computed<SupplierReceptionItem[]>(() => {
    const items: SupplierReceptionItem[] = [];
    for (const po of this.linkedOrders()) {
      for (const r of po.receiptHistory ?? []) {
        items.push({
          id: r.id,
          orderId: po.id,
          productId: r.productId,
          productName: r.productName,
          unit: r.unit,
          quantityReceived: r.quantityReceived,
          baseUnit: r.baseUnit,
          factorToBase: r.factorToBase,
          baseQuantityAdded: r.baseQuantityAdded,
          locationCode: r.locationCode,
          supplierInvoiceRef: r.supplierInvoiceRef,
          receivedBy: r.receivedBy,
          receivedAt: r.receivedAt,
        });
      }
    }
    return items.sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt)));
  });

  readonly activityTimeline = computed<SupplierActivityItem[]>(() => {
    const s = this.selectedSupplier();
    const items: SupplierActivityItem[] = [];
    for (const a of s?.activity ?? []) {
      items.push({
        id: `sup-${a.id}`,
        kind: 'supplier',
        title: a.message,
        meta: a.user || 'system',
        timestamp: a.timestamp,
      });
    }
    for (const po of this.linkedOrders()) {
      for (const ev of po.events ?? []) {
        items.push({
          id: `po-${po.id}-${ev.id}`,
          kind: ev.type === 'RECEIVED' ? 'reception' : 'order',
          title: ev.label,
          meta: ev.actor,
          timestamp: ev.timestamp,
          orderId: po.id,
        });
      }
    }
    return items.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  });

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

  resetFilters(): void {
    this.searchTerm.set('');
    this.activeFilter.set(null);
    this.page.set(0);
    this.load();
  }

  changePage(p: number): void {
    this.page.set(p);
    this.load();
  }

  openPanel(s: SupplierResponse): void {
    this.selectedSupplier.set(s);
    this.activeTab.set('identity');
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
    this.editing.set({
      name: '',
      code: '',
      matriculeFiscal: '',
      contactEmail: '',
      phone: '',
      address: '',
      city: '',
      paymentTerms: '',
      active: true,
    });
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
      address: s.address || '',
      city: s.city || '',
      paymentTerms: s.paymentTerms || '',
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
      address: edit.address?.trim() || null,
      city: edit.city?.trim() || null,
      paymentTerms: edit.paymentTerms?.trim() || null,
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
