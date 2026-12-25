import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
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
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';
import { InvoiceRepository } from '../../invoices/data/invoice.repository';
import { InvoiceSummary } from '../../invoices/models/invoice.model';
import { CustomerFacadeService } from '../services/customer-facade.service';
import { CustomerIntentFactory } from '../services/customer-intent.factory';
import { Customer, CustomerInsights } from '../services/customer.models';
import { CustomerRepository } from '../services/customer.repository';

const SEGMENTS = ['VIP', 'GOLD', 'SILVER', 'BRONZE', 'WHOLESALE', 'REGULAR'] as const;
type CustomerTab = 'overview' | 'invoices' | 'activity' | 'documents';

interface CustomerActivityEvent {
  id: string;
  kind: 'INVOICE' | 'PAYMENT' | 'RETURN' | 'CREATED';
  date: string;
  title: string;
  subtitle: string;
  amount?: number;
  route?: string[];
}

@Component({
  selector: 'app-admin-customers-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    SmpDocumentActionBarComponent,
    StatusBadgeComponent,
    SkeletonListComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ConfirmModalComponent,
    SmpDetailPanelComponent,
    SmpButtonComponent,
    TranslatePipe,
    DecimalPipe,
    DatePipe,
  ],
  template: `
    <div class="partner-page">
      <app-page-header
        [eyebrow]="'admin.customers.eyebrow' | translate"
        [title]="'admin.customers.title' | translate"
        [description]="'admin.customers.description' | translate"
      >
        <div class="header-actions">
          <a smpButton variant="secondary" routerLink="/app/invoices/sale">
            {{ 'commercial.customers.new_sale_btn' | translate }}
          </a>
          <a smpButton variant="secondary" routerLink="/app/admin/crm-dashboard">
            {{ 'admin.customers.analytics_btn' | translate }}
          </a>
          <button smpButton variant="primary" type="button" (click)="startNew()" [disabled]="editing()">
            {{ 'admin.customers.add_btn' | translate }}
          </button>
        </div>
      </app-page-header>

      <div class="preview-banner" *ngIf="isPreviewStub()" role="status">
        <span class="preview-dot" aria-hidden="true"></span>
        <span>{{ 'commercial.customers.preview_banner' | translate }}</span>
      </div>

      <app-smp-document-action-bar
        *ngIf="!editing()"
        [label]="'commercial.customers.directory_label' | translate"
        [reference]="(facade.summary()?.totalCustomers ?? facade.totalElements()) + ' ' + ('commercial.customers.results_label' | translate)"
        [statusLabel]="(isGlobalSummary() ? 'commercial.customers.summary_global' : 'commercial.customers.summary_page') | translate"
        [statusTone]="isGlobalSummary() ? 'success' : 'secondary'"
        [hint]="'commercial.customers.directory_hint' | translate"
      >
        <a smpButton variant="ghost" size="sm" routerLink="/app/admin/crm-dashboard">
          {{ 'commercial.customers.open_analytics' | translate }} ↗
        </a>
        <button smpButton variant="secondary" size="sm" type="button" [loading]="facade.loading()" (click)="load()">
          {{ 'commercial.customers.refresh_btn' | translate }}
        </button>
      </app-smp-document-action-bar>

      <app-error-state
        *ngIf="facade.error() as err"
        [title]="'admin.customers.error_title' | translate"
        [description]="err"
        [retryLabel]="'admin.customers.retry_btn' | translate"
        (retry)="load()"
      />

      <ng-container *ngIf="!facade.error()">
        <!-- LIST VIEW -->
        <ng-container *ngIf="!editing()">
          <section class="kpi-strip" [attr.aria-label]="'admin.customers.title' | translate">
            <article class="kpi-tile tone-primary">
              <span class="kpi-label">{{ 'commercial.customers.kpi_total' | translate }}</span>
              <strong class="kpi-value">{{ kpiTotal() }}</strong>
            </article>
            <article class="kpi-tile tone-success">
              <span class="kpi-label">{{ (isGlobalSummary() ? 'commercial.customers.kpi_active_global' : 'commercial.customers.kpi_active_page') | translate }}</span>
              <strong class="kpi-value">{{ kpiActive() }}</strong>
            </article>
            <article class="kpi-tile tone-warning">
              <span class="kpi-label">{{ (isGlobalSummary() ? 'commercial.customers.kpi_inactive_global' : 'commercial.customers.kpi_inactive_page') | translate }}</span>
              <strong class="kpi-value">{{ kpiInactive() }}</strong>
            </article>
            <article class="kpi-tile tone-violet">
              <span class="kpi-label">{{ (isGlobalSummary() ? 'commercial.customers.kpi_segmented_global' : 'commercial.customers.kpi_segmented_page') | translate }}</span>
              <strong class="kpi-value">{{ kpiSegmented() }}</strong>
            </article>
            <article class="kpi-tile tone-danger" *ngIf="facade.summary()?.withBalance !== undefined">
              <span class="kpi-label">{{ 'commercial.customers.kpi_with_balance' | translate }}</span>
              <strong class="kpi-value">{{ facade.summary()?.withBalance }}</strong>
            </article>
          </section>

          <section class="toolbar-card smp-card">
            <div class="toolbar-intro">
              <strong class="filter-count">{{ facade.totalElements() }} <span>{{ 'commercial.customers.results_label' | translate }}</span></strong>
              <button *ngIf="hasActiveFilters()" type="button" class="reset-link" (click)="resetFilters()">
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
                  (ngModelChange)="onSearch($event)"
                  [placeholder]="'admin.customers.search_placeholder' | translate"
                  [attr.aria-label]="'admin.customers.search_placeholder' | translate"
                />
              </label>

              <select
                class="filter-select"
                [ngModel]="segmentFilter()"
                (ngModelChange)="onSegmentChange($event)"
                [attr.aria-label]="'admin.customers.segment' | translate"
              >
                <option value="">{{ 'admin.customers.all_segments' | translate }}</option>
                <option *ngFor="let s of SEGMENTS" [value]="s">{{ s }}</option>
              </select>

              <div class="filter-group" role="group" [attr.aria-label]="'commercial.common.status_filter' | translate">
                <button type="button" class="filter-chip" [class.active]="statusFilter() === 'all'" [attr.aria-pressed]="statusFilter() === 'all'" (click)="onStatusChange('all')">
                  {{ 'commercial.common.filter_all' | translate }}
                </button>
                <button type="button" class="filter-chip" [class.active]="statusFilter() === 'active'" [attr.aria-pressed]="statusFilter() === 'active'" (click)="onStatusChange('active')">
                  {{ 'commercial.common.filter_active' | translate }}
                </button>
                <button type="button" class="filter-chip" [class.active]="statusFilter() === 'inactive'" [attr.aria-pressed]="statusFilter() === 'inactive'" (click)="onStatusChange('inactive')">
                  {{ 'commercial.common.filter_inactive' | translate }}
                </button>
              </div>
            </div>
          </section>

          <section class="table-card smp-card">
            <app-skeleton-list *ngIf="facade.loading()" variant="table-row" [rows]="6" />
            <app-empty-state
              *ngIf="!facade.loading() && facade.customers().length === 0"
              icon="user"
              [title]="'admin.customers.empty_title' | translate"
              [description]="'admin.customers.empty_desc' | translate"
            >
              <button *ngIf="hasActiveFilters()" smpButton variant="secondary" type="button" (click)="resetFilters()">
                {{ 'commercial.common.reset_filters' | translate }}
              </button>
              <button *ngIf="!hasActiveFilters()" smpButton variant="primary" type="button" (click)="startNew()">
                {{ 'admin.customers.add_btn' | translate }}
              </button>
            </app-empty-state>

            <div class="data-table" *ngIf="!facade.loading() && facade.customers().length > 0">
              <div class="table-row head">
                <span>{{ 'admin.customers.fullName' | translate }}</span>
                <span>{{ 'admin.customers.tax_id' | translate }}</span>
                <span>{{ 'admin.customers.phone' | translate }}</span>
                <span>{{ 'admin.customers.segment' | translate }}</span>
                <span>{{ 'commercial.common.col_status' | translate }}</span>
                <span></span>
              </div>

              <div
                *ngFor="let c of facade.customers(); trackBy: trackById"
                class="table-row clickable"
                role="button"
                tabindex="0"
                [class.inactive]="!c.active"
                [class.selected]="selectedCustomer()?.id === c.id"
                [attr.aria-selected]="selectedCustomer()?.id === c.id"
                (click)="openPanel(c)"
                (keydown.enter)="openPanel(c)"
                (keydown.space)="$event.preventDefault(); openPanel(c)"
              >
                <span class="cell-primary">
                  <span class="avatar" aria-hidden="true">{{ initials(c.fullName) }}</span>
                  <span class="primary-text">
                    <strong>{{ c.fullName }}</strong>
                    <small>{{ c.email || '—' }}</small>
                  </span>
                </span>
                <span class="cell-mono"><small class="mobile-label">{{ 'admin.customers.tax_id' | translate }}</small>{{ c.code || '—' }}</span>
                <span class="cell-mono"><small class="mobile-label">{{ 'admin.customers.phone' | translate }}</small>{{ c.phone || '—' }}</span>
                <span class="cell-tags">
                  <span *ngIf="c.segment" class="tag neutral">{{ c.segment }}</span>
                  <span *ngIf="c.loyaltyLevel" class="tag primary">{{ c.loyaltyLevel.replace('LOYALTY_', '') }}</span>
                  <span *ngIf="!c.segment && !c.loyaltyLevel" class="muted-dash">—</span>
                </span>
                <span class="cell-status">
                  <app-status-badge
                    [label]="(c.active ? 'admin.customers.active' : 'admin.customers.inactive_tag') | translate"
                    [tone]="c.active ? 'success' : 'warning'"
                  />
                </span>
                <div class="row-actions" (click)="$event.stopPropagation()">
                  <button smpButton variant="ghost" size="sm" type="button" (click)="openPanel(c)">{{ 'commercial.customers.open_panel' | translate }}</button>
                  <a smpButton variant="link" size="sm" routerLink="/app/invoices/sale" [queryParams]="{ customerId: c.id }">{{ 'commercial.customers.quick_sale_short' | translate }}</a>
                  <button smpButton variant="ghost" size="sm" type="button" (click)="editCustomer(c)">{{ 'admin.customers.edit' | translate }}</button>
                  <button smpButton variant="danger" size="sm" type="button" (click)="confirmDelete(c)">{{ 'admin.customers.delete' | translate }}</button>
                </div>
              </div>
            </div>

            <footer class="pagination" *ngIf="facade.totalPages() > 1">
              <button type="button" smpButton variant="ghost" size="sm" (click)="changePage(facade.page() - 1)" [disabled]="facade.page() === 0">
                {{ 'admin.suppliers.prev' | translate }}
              </button>
              <span class="page-info">{{ facade.page() + 1 }} / {{ facade.totalPages() }} · {{ facade.totalElements() }} {{ 'commercial.customers.results_label' | translate }}</span>
              <button type="button" smpButton variant="ghost" size="sm" (click)="changePage(facade.page() + 1)" [disabled]="facade.page() + 1 >= facade.totalPages()">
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
              <span class="form-kicker">{{ 'admin.customers.eyebrow' | translate }}</span>
              <h3>{{ edit.id ? ('admin.customers.edit_title' | translate) : ('admin.customers.new_title' | translate) }}</h3>
            </div>
            <button type="button" smpButton variant="ghost" size="sm" class="form-back-btn" (click)="promptCancelEdit()">
              ← {{ 'commercial.common.back_to_list' | translate }}
            </button>
          </div>

          <div class="form-section">
            <span class="form-section-label">{{ 'admin.customers.section_required' | translate }}</span>
            <div class="form-grid form-grid-2">
              <label class="field-required">
                <span>{{ 'admin.customers.fullName' | translate }} *</span>
                <input type="text" [(ngModel)]="edit.fullName" name="fullName" required
                  [attr.aria-invalid]="!edit.fullName.trim()" autocomplete="name" />
              </label>
              <label class="field-required">
                <span>{{ 'admin.customers.tax_id' | translate }} *</span>
                <input type="text" [(ngModel)]="edit.code" name="code" [attr.maxlength]="32"
                  [class.input-valid]="taxIdValid(edit.code)"
                  [class.input-invalid]="edit.code !== undefined && edit.code !== '' && !taxIdValid(edit.code)"
                  [attr.aria-invalid]="edit.code !== undefined && edit.code !== '' && !taxIdValid(edit.code)"
                  [attr.aria-describedby]="'tax-id-hint tax-id-rules'"
                  placeholder="1234567A" autocomplete="off" />
                <small class="field-hint" id="tax-id-hint">{{ 'admin.customers.tax_id_hint' | translate }}</small>
                <small class="field-format" id="tax-id-rules">{{ 'admin.customers.tax_id_format' | translate }}</small>
                <small class="field-error" *ngIf="edit.code !== undefined && edit.code !== '' && !taxIdValid(edit.code)" role="alert">{{ taxIdError(edit.code) | translate }}</small>
                <small class="field-success" *ngIf="taxIdValid(edit.code)">{{ 'admin.customers.tax_id_valid' | translate }}</small>
                <small class="field-normalized" *ngIf="edit.code && needsNormalization(edit.code)">
                  {{ 'admin.customers.tax_id_will_normalize' | translate }}: <strong>{{ normalizeTaxId(edit.code) }}</strong>
                </small>
                <small class="field-warning" *ngIf="edit.id && originalTaxId() && edit.code && edit.code.trim().toUpperCase() !== originalTaxId()">
                  {{ 'admin.customers.tax_id_changed' | translate }}
                </small>
              </label>
            </div>
          </div>

          <div class="form-section">
            <span class="form-section-label">{{ 'admin.customers.section_contact' | translate }}</span>
            <div class="form-grid form-grid-2">
              <label>
                <span>{{ 'admin.customers.phone' | translate }}</span>
                <input type="tel" [(ngModel)]="edit.phone" name="phone" autocomplete="tel" />
              </label>
              <label>
                <span>{{ 'admin.customers.email' | translate }}</span>
                <input type="email" [(ngModel)]="edit.email" name="email" autocomplete="email" />
              </label>
            </div>
          </div>

          <div class="form-section">
            <span class="form-section-label">{{ 'admin.customers.section_commercial' | translate }}</span>
            <div class="form-grid form-grid-2">
              <label>
                <span>{{ 'admin.customers.segment' | translate }}</span>
                <select [(ngModel)]="edit.segment" name="segment">
                  <option value="">{{ 'admin.customers.none' | translate }}</option>
                  <option *ngFor="let s of SEGMENTS" [value]="s">{{ s }}</option>
                </select>
              </label>
              <label>
                <span>{{ 'admin.customers.loyalty' | translate }}</span>
                <select [(ngModel)]="edit.loyaltyLevel" name="loyalty">
                  <option value="">{{ 'admin.customers.none' | translate }}</option>
                  <option value="LOYALTY_GOLD">GOLD</option>
                  <option value="LOYALTY_SILVER">SILVER</option>
                  <option value="LOYALTY_BRONZE">BRONZE</option>
                </select>
              </label>
            </div>
            <label class="checkbox-label">
              <input type="checkbox" [(ngModel)]="edit.active" name="active" />
              <span>{{ 'admin.customers.active' | translate }}</span>
            </label>
          </div>

          <div class="form-actions">
            <button smpButton variant="secondary" type="button" (click)="promptCancelEdit()">{{ 'admin.customers.cancel' | translate }}</button>
            <button smpButton variant="primary" type="button" (click)="save()" [loading]="saving()" [disabled]="!canSave(edit)">
              {{ saving() ? ('admin.customers.saving' | translate) : ('admin.customers.save_btn' | translate) }}
            </button>
          </div>
        </section>
      </ng-container>
    </div>

    <!-- MASTER-DETAIL 4-TAB CUSTOMER FICHE -->
    <app-smp-detail-panel
      [open]="!!selectedCustomer()"
      [eyebrow]="'commercial.customers.panel_eyebrow' | translate"
      [title]="selectedCustomer()?.fullName ?? ''"
      [subtitle]="selectedCustomer()?.code ?? ''"
      [closeLabel]="'workspaces.shell.close_panel' | translate"
      width="620px"
      (close)="closePanel()"
    >
      <ng-container *ngIf="selectedCustomer() as c">
        <app-status-badge
          panelHeaderActions
          [label]="(c.active ? 'admin.customers.active' : 'admin.customers.inactive_tag') | translate"
          [tone]="c.active ? 'success' : 'warning'"
        />

        <nav class="panel-tabs" role="tablist">
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'overview'" [attr.aria-selected]="activeTab() === 'overview'" (click)="activeTab.set('overview')">
            {{ 'commercial.customers.tab_overview' | translate }}
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'invoices'" [attr.aria-selected]="activeTab() === 'invoices'" (click)="activeTab.set('invoices')">
            {{ 'commercial.customers.tab_invoices' | translate }} ({{ panelInvoices().length }})
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'activity'" [attr.aria-selected]="activeTab() === 'activity'" (click)="activeTab.set('activity')">
            {{ 'commercial.customers.tab_activity' | translate }} ({{ activityTimeline().length }})
          </button>
          <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'documents'" [attr.aria-selected]="activeTab() === 'documents'" (click)="activeTab.set('documents')">
            {{ 'commercial.customers.tab_documents' | translate }} ({{ documentInvoices().length }})
          </button>
        </nav>

        <!-- TAB 1: OVERVIEW -->
        <ng-container *ngIf="activeTab() === 'overview'">
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.customers.identity_title' | translate }}</h3>
              <a class="panel-inline-link" routerLink="/app/admin/crm-dashboard">
                {{ 'admin.customers.analytics_btn' | translate }} ↗
              </a>
            </header>
            <dl class="panel-meta">
              <div><dt>{{ 'admin.customers.tax_id' | translate }}</dt><dd class="mono">{{ c.code || '—' }}</dd></div>
              <div><dt>{{ 'admin.customers.phone' | translate }}</dt><dd class="mono">{{ c.phone || '—' }}</dd></div>
              <div><dt>{{ 'admin.customers.email' | translate }}</dt><dd>{{ c.email || '—' }}</dd></div>
              <div><dt>{{ 'admin.customers.segment' | translate }}</dt><dd>{{ c.segment || '—' }}<ng-container *ngIf="c.loyaltyLevel"> · {{ c.loyaltyLevel.replace('LOYALTY_', '') }}</ng-container></dd></div>
            </dl>
          </section>

          <app-skeleton-list *ngIf="panelInsightsLoading()" variant="table-row" [rows]="2" />

          <!-- STRICT FINANCIAL SEPARATION -->
          <section class="panel-kpi-grid" *ngIf="!panelInsightsLoading() && panelInsights() as ins">
            <article class="panel-kpi primary">
              <span>{{ 'commercial.customers.fin_sales' | translate }}</span>
              <strong>{{ currencySvc.formatInCurrency(ins.totalRevenue, ins.currencyCode) }}</strong>
              <small>{{ ins.totalInvoices }} {{ 'admin.customers.insights_invoices' | translate }}</small>
            </article>
            <article class="panel-kpi success">
              <span>{{ 'commercial.customers.fin_collected' | translate }}</span>
              <strong>{{ currencySvc.formatInCurrency(ins.collectedAmount ?? panelTotalPaid(), ins.currencyCode) }}</strong>
            </article>
            <article class="panel-kpi warning">
              <span>{{ 'commercial.customers.fin_returns' | translate }}</span>
              <strong>{{ currencySvc.formatInCurrency(ins.returnedAmount ?? panelTotalReturned(), ins.currencyCode) }}</strong>
            </article>
            <article class="panel-kpi" [class.danger]="(ins.remainingBalance ?? panelTotalRemaining()) > 0">
              <span>{{ 'commercial.customers.total_due' | translate }}</span>
              <strong>{{ currencySvc.formatInCurrency(ins.remainingBalance ?? panelTotalRemaining(), ins.currencyCode) }}</strong>
            </article>
          </section>

          <section class="panel-card" *ngIf="!panelInsightsLoading() && panelInsights() as ins">
            <ng-container *ngIf="ins.computedSegment as seg">
              <div class="segment-badge-row">
                <strong class="panel-sub-label">{{ 'admin.customers.insights_segment_title' | translate }} :</strong>
                <span class="segment-badge" [class]="'seg-' + seg.label.toLowerCase()">
                  {{ 'admin.customers.segment_' + seg.label | translate }}
                  <span class="conf-dot" [class]="'conf-' + seg.confidence.toLowerCase()"></span>
                </span>
                <span class="segment-summary" *ngIf="seg.summary">{{ seg.summary }}</span>
              </div>
            </ng-container>
            <div class="insights-dates">
              <span><strong>{{ 'admin.customers.insights_basket' | translate }} :</strong> {{ ins.totalInvoices > 0 ? currencySvc.formatInCurrency(ins.averageBasket, ins.currencyCode) : '—' }}</span>
              <span><strong>{{ 'admin.customers.insights_frequency' | translate }} :</strong> {{ ins.purchaseFrequencyPerMonth | number:'1.1-1' }}</span>
              <span *ngIf="ins.firstPurchaseDate"><strong>{{ 'admin.customers.insights_first' | translate }} :</strong> {{ ins.firstPurchaseDate | date:'dd/MM/yyyy' }}</span>
              <span *ngIf="ins.lastPurchaseDate"><strong>{{ 'admin.customers.insights_last' | translate }} :</strong> {{ ins.lastPurchaseDate | date:'dd/MM/yyyy' }}</span>
            </div>
            <div *ngIf="ins.topProducts?.length" class="insights-products">
              <h4>{{ 'admin.customers.insights_top_products' | translate }}</h4>
              <div *ngFor="let p of ins.topProducts" class="product-row">
                <span class="product-name">{{ p.productName }}</span>
                <span class="product-stats mono">{{ p.count }}× · {{ currencySvc.formatInCurrency(p.totalAmount, ins.currencyCode) }}</span>
              </div>
            </div>
          </section>

          <p class="panel-note" *ngIf="!panelInsightsLoading() && !panelInsights()">
            {{ 'commercial.customers.no_insights_available' | translate }}
          </p>

          <div class="honesty-note">
            <strong>{{ 'commercial.customers.crm_scope_title' | translate }}</strong>
            <span>{{ 'commercial.customers.crm_scope_desc' | translate }}</span>
          </div>
        </ng-container>

        <!-- TAB 2: INVOICES & PAYMENTS -->
        <ng-container *ngIf="activeTab() === 'invoices'">
          <section class="panel-kpi-grid panel-kpi-3" *ngIf="!panelInvoicesLoading() && panelInvoices().length > 0">
            <article class="panel-kpi success">
              <span>{{ 'commercial.customers.fin_collected' | translate }}</span>
              <strong>{{ currencySvc.format(panelTotalPaid()) }}</strong>
            </article>
            <article class="panel-kpi warning">
              <span>{{ 'commercial.customers.fin_returns' | translate }}</span>
              <strong>{{ currencySvc.format(panelTotalReturned()) }}</strong>
            </article>
            <article class="panel-kpi" [class.danger]="panelTotalRemaining() > 0">
              <span>{{ 'commercial.customers.total_due' | translate }}</span>
              <strong>{{ currencySvc.format(panelTotalRemaining()) }}</strong>
            </article>
          </section>

          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.customers.linked_invoices_title' | translate }}</h3>
              <a class="panel-inline-link" routerLink="/app/invoices/sale" [queryParams]="{ customerId: c.id }">
                {{ 'commercial.customers.new_sale_btn' | translate }} ↗
              </a>
            </header>

            <app-skeleton-list *ngIf="panelInvoicesLoading()" variant="table-row" [rows]="3" />
            <p class="panel-empty" *ngIf="!panelInvoicesLoading() && panelInvoices().length === 0">
              {{ 'commercial.customers.no_invoices' | translate }}
            </p>

            <div class="linked-list" *ngIf="!panelInvoicesLoading() && panelInvoices().length > 0">
              <a *ngFor="let inv of panelInvoices()" class="linked-row" [routerLink]="['/app/invoices/sale', inv.id]">
                <div class="linked-main">
                  <strong class="mono">{{ inv.numeroFacture || inv.id }}</strong>
                  <small>
                    {{ inv.dateFacture ? (inv.dateFacture | date:'dd/MM/yyyy') : '—' }}
                    · {{ 'commercial.invoices.kpi_collected' | translate }}: {{ currencySvc.format(inv.montantPaye ?? 0) }}
                    · {{ 'commercial.invoices.remaining_short' | translate }}: {{ currencySvc.format(inv.resteAPayer ?? 0) }}
                  </small>
                </div>
                <div class="linked-side">
                  <app-status-badge [label]="inv.rawStatus || inv.paymentStatus || '—'" [tone]="invoiceTone(inv)" />
                  <strong class="mono">{{ currencySvc.format(inv.totalTtc ?? 0) }}</strong>
                </div>
              </a>
            </div>
          </section>
        </ng-container>

        <!-- TAB 3: CHRONOLOGICAL ACTIVITY -->
        <ng-container *ngIf="activeTab() === 'activity'">
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.customers.activity_title' | translate }}</h3>
            </header>
            <app-skeleton-list *ngIf="panelInvoicesLoading()" variant="table-row" [rows]="3" />
            <p class="panel-empty" *ngIf="!panelInvoicesLoading() && activityTimeline().length === 0">
              {{ 'commercial.customers.no_activity' | translate }}
            </p>
            <div class="timeline" *ngIf="!panelInvoicesLoading() && activityTimeline().length > 0">
              <article class="tl-item" *ngFor="let ev of activityTimeline()" [class]="'tl-' + ev.kind.toLowerCase()">
                <span class="tl-dot" aria-hidden="true"></span>
                <div class="tl-body">
                  <div class="tl-top">
                    <strong>{{ ev.title }}</strong>
                    <span class="tl-date mono">{{ ev.date | date:'dd/MM/yyyy' }}</span>
                  </div>
                  <p>{{ ev.subtitle }}</p>
                  <div class="tl-meta">
                    <span class="mono strong" *ngIf="ev.amount !== undefined">{{ currencySvc.format(ev.amount) }}</span>
                    <a *ngIf="ev.route" class="panel-inline-link" [routerLink]="ev.route">{{ 'commercial.customers.open_doc' | translate }} ↗</a>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <div class="honesty-note">
            <strong>{{ 'commercial.customers.crm_scope_title' | translate }}</strong>
            <span>{{ 'commercial.customers.crm_scope_desc' | translate }}</span>
          </div>
        </ng-container>

        <!-- TAB 4: DOCUMENTS -->
        <ng-container *ngIf="activeTab() === 'documents'">
          <section class="panel-card">
            <header class="panel-card-head">
              <h3>{{ 'commercial.customers.documents_title' | translate }}</h3>
              <a class="panel-inline-link" routerLink="/app/invoices/receipts">
                {{ 'commercial.customers.view_receipts' | translate }} ↗
              </a>
            </header>

            <app-skeleton-list *ngIf="panelInvoicesLoading()" variant="table-row" [rows]="2" />
            <p class="panel-empty" *ngIf="!panelInvoicesLoading() && documentInvoices().length === 0">
              {{ 'commercial.customers.no_documents' | translate }}
            </p>

            <div class="linked-list" *ngIf="!panelInvoicesLoading() && documentInvoices().length > 0">
              <a *ngFor="let inv of documentInvoices()" class="linked-row" [routerLink]="['/app/invoices/print', inv.id]">
                <div class="linked-main">
                  <strong class="mono">{{ inv.numeroFacture || inv.id }}</strong>
                  <small>{{ inv.dateFacture ? (inv.dateFacture | date:'dd/MM/yyyy') : '—' }} · {{ 'commercial.customers.doc_invoice_pdf' | translate }}</small>
                </div>
                <div class="linked-side">
                  <span class="panel-inline-link">{{ 'commercial.customers.open_doc' | translate }} ↗</span>
                </div>
              </a>
            </div>
          </section>
        </ng-container>

        <ng-container panelFooter>
          <button type="button" smpButton variant="secondary" (click)="editCustomer(c)">{{ 'admin.customers.edit' | translate }}</button>
          <button type="button" smpButton variant="danger" (click)="confirmDelete(c)">{{ 'admin.customers.delete' | translate }}</button>
          <a smpButton variant="primary" routerLink="/app/invoices/sale" [queryParams]="{ customerId: c.id }">{{ 'commercial.customers.new_sale_btn' | translate }}</a>
        </ng-container>
      </ng-container>
    </app-smp-detail-panel>

    <app-confirm-modal
      [isOpen]="!!deleting()"
      [title]="'admin.customers.confirm_title' | translate"
      [message]="deleteMessage()"
      tone="danger"
      [confirmLabel]="'admin.customers.confirm_yes' | translate"
      [cancelLabel]="'admin.customers.cancel' | translate"
      [processing]="saving()"
      (confirm)="doDelete()"
      (cancel)="deleting.set(null)"
    />

    <app-confirm-modal
      [isOpen]="showDiscardModal()"
      [title]="'admin.customers.discard_title' | translate"
      [message]="'admin.customers.discard_desc' | translate"
      tone="warning"
      [confirmLabel]="'admin.customers.discard_yes' | translate"
      [cancelLabel]="'admin.customers.discard_no' | translate"
      (confirm)="confirmDiscardEdit()"
      (cancel)="showDiscardModal.set(false)"
    />
  `,
  styles: [`
    .partner-page{display:grid;gap:14px;min-width:0}
    .header-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .preview-banner{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:var(--smp-radius-sm);border:1px solid color-mix(in srgb,var(--smp-warning) 40%,transparent);background:var(--smp-warning-soft);color:var(--smp-text);font-size:.8rem}
    .preview-dot{width:8px;height:8px;border-radius:50%;background:var(--smp-warning);flex:0 0 8px}

    .kpi-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
    .kpi-tile{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:11px 14px;border-radius:var(--smp-radius-sm);background:var(--smp-surface);border:1px solid var(--smp-border);border-inline-start:3px solid var(--smp-primary)}
    .kpi-tile.tone-success{border-inline-start-color:var(--smp-success)}
    .kpi-tile.tone-warning{border-inline-start-color:var(--smp-warning)}
    .kpi-tile.tone-violet{border-inline-start-color:var(--smp-violet)}
    .kpi-tile.tone-danger{border-inline-start-color:var(--smp-danger)}
    .kpi-label{font-size:.74rem;font-weight:600;color:var(--smp-muted)}
    .kpi-value{font-size:1.2rem;font-weight:800;color:var(--smp-text);font-variant-numeric:tabular-nums}

    .toolbar-card{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-radius:var(--smp-radius-md)}
    .toolbar-intro{display:flex;align-items:baseline;gap:12px}
    .filter-count{font-size:1rem;font-weight:800;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .filter-count span{font-size:.78rem;font-weight:600;color:var(--smp-muted)}
    .reset-link{border:0;background:transparent;padding:0;color:var(--smp-primary);font-size:.76rem;font-weight:700;cursor:pointer}
    .filter-bar{display:flex;align-items:center;flex-wrap:wrap;gap:8px;flex:1;justify-content:flex-end}
    .search-field{display:flex;align-items:center;gap:8px;min-width:220px;flex:1 1 240px;max-width:340px;padding:0 11px;min-height:36px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-muted)}
    .search-field input{width:100%;border:0;background:transparent;color:var(--smp-text);font:inherit;font-size:.84rem;outline:none}
    .filter-select{min-height:36px;padding:0 10px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-text);font:inherit;font-size:.82rem}
    .filter-group{display:flex;gap:3px;padding:3px;border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface-soft)}
    .filter-chip{min-height:28px;padding:4px 10px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--smp-muted);font-size:.76rem;font-weight:600;cursor:pointer}
    .filter-chip.active{border-color:var(--smp-border);background:var(--smp-surface);color:var(--smp-primary)}

    .table-card{display:grid;padding:0;overflow:hidden;border-radius:var(--smp-radius-md)}
    .data-table{display:grid}
    .table-row{display:grid;grid-template-columns:minmax(200px,1.6fr) minmax(110px,.85fr) minmax(110px,.8fr) minmax(120px,.9fr) minmax(85px,.6fr) auto;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--smp-border-soft)}
    .table-row.head{background:var(--smp-surface-soft);border-bottom:1px solid var(--smp-border);font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted);padding-block:9px}
    .table-row.clickable{cursor:pointer}
    .table-row.clickable:hover{background:var(--smp-surface-soft)}
    .table-row.selected{background:var(--smp-primary-soft);border-inline-start:3px solid var(--smp-primary)}
    .table-row.inactive{opacity:.72}
    .table-row:last-child{border-bottom:0}
    .cell-primary{display:flex;align-items:center;gap:10px;min-width:0}
    .avatar{width:32px;height:32px;border-radius:8px;background:var(--smp-primary-soft);color:var(--smp-primary);display:grid;place-items:center;font-size:.72rem;font-weight:800;flex:0 0 32px}
    .primary-text{display:grid;gap:1px;min-width:0}
    .primary-text strong{font-size:.88rem;font-weight:700;color:var(--smp-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .primary-text small{font-size:.73rem;color:var(--smp-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .cell-mono{font-size:.8rem;color:var(--smp-text);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    .mobile-label{display:none}
    .cell-tags{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
    .tag{font-size:.66rem;font-weight:700;padding:2px 7px;border-radius:5px}
    .tag.neutral{background:var(--smp-surface-soft);border:1px solid var(--smp-border);color:var(--smp-text)}
    .tag.primary{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .muted-dash{color:var(--smp-muted);font-size:.8rem}
    .row-actions{display:flex;align-items:center;gap:6px;justify-content:flex-end}
    .pagination{display:flex;align-items:center;justify-content:center;gap:14px;padding:11px 16px;border-top:1px solid var(--smp-border-soft);background:var(--smp-surface-soft)}
    .page-info{font-size:.8rem;color:var(--smp-muted);font-variant-numeric:tabular-nums}

    .form-card{display:grid;padding:0;overflow:hidden;border-radius:var(--smp-radius-md)}
    .form-heading{display:flex;align-items:center;gap:12px;padding:15px 22px;border-bottom:1px solid var(--smp-border-soft);background:var(--smp-surface-soft)}
    .form-heading-mark{display:grid;place-items:center;width:36px;height:36px;border-radius:8px;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:1.1rem;font-weight:700}
    .form-kicker{font-size:.66rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--smp-muted)}
    .form-heading h3{margin:2px 0 0;font-size:1.05rem;font-weight:800;color:var(--smp-text)}
    .form-back-btn{margin-inline-start:auto}
    .form-section{display:grid;gap:12px;margin:0 22px;padding:16px 0;border-bottom:1px solid var(--smp-border-soft)}
    .form-section:last-of-type{border-bottom:none}
    .form-section-label{font-size:.73rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--smp-text)}
    .form-grid{display:grid;gap:14px}
    .form-grid-2{grid-template-columns:repeat(2,minmax(0,1fr))}
    .form-grid label{display:grid;gap:5px}
    .form-grid label span{font-size:.78rem;font-weight:600;color:var(--smp-muted)}
    .form-grid input,.form-grid select{width:100%;min-height:38px;padding:7px 11px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-text);font:inherit}
    .checkbox-label{display:flex;align-items:center;gap:10px;width:max-content;padding:8px 12px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft)}
    .checkbox-label input{width:16px;height:16px;accent-color:var(--smp-primary)}
    .form-actions{display:flex;justify-content:flex-end;gap:10px;padding:12px 22px;border-top:1px solid var(--smp-border);background:var(--smp-surface-soft)}
    .field-hint,.field-format{font-size:.72rem;color:var(--smp-muted)}
    .field-error{font-size:.73rem;color:var(--smp-danger);font-weight:600}
    .field-success{font-size:.73rem;color:var(--smp-success);font-weight:600}
    .field-normalized{font-size:.72rem;color:var(--smp-primary)}
    .field-warning{font-size:.73rem;color:var(--smp-warning);font-weight:600}
    .input-valid{border-color:var(--smp-success)!important}
    .input-invalid{border-color:var(--smp-danger)!important}

    .panel-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:3px;border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface-soft)}
    .tab-btn{min-height:32px;padding:5px 6px;border:0;border-radius:6px;background:transparent;color:var(--smp-muted);font-size:.73rem;font-weight:700;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tab-btn.active{background:var(--smp-surface);color:var(--smp-primary)}
    .panel-card{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:var(--smp-radius-md);padding:13px 15px;display:grid;gap:10px}
    .panel-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .panel-card-head h3{margin:0;font-size:.86rem;font-weight:700;color:var(--smp-text)}
    .panel-inline-link{font-size:.75rem;font-weight:700;color:var(--smp-primary);text-decoration:none}
    .panel-inline-link:hover{text-decoration:underline}
    .panel-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;margin:0}
    .panel-meta dt{font-size:.66rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted)}
    .panel-meta dd{margin:2px 0 0;font-size:.84rem;color:var(--smp-text);overflow-wrap:anywhere}
    .panel-kpi-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .panel-kpi-3{grid-template-columns:repeat(3,minmax(0,1fr))}
    .panel-kpi{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);padding:10px 12px;display:grid;gap:2px}
    .panel-kpi.primary{background:var(--smp-primary-soft)}
    .panel-kpi.success{background:var(--smp-success-soft)}
    .panel-kpi.warning{background:var(--smp-warning-soft)}
    .panel-kpi.danger{background:var(--smp-danger-soft)}
    .panel-kpi span{font-size:.66rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--smp-muted)}
    .panel-kpi strong{font-size:1rem;font-weight:800;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .panel-kpi small{font-size:.7rem;color:var(--smp-muted)}
    .segment-badge-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .panel-sub-label{font-size:.78rem;font-weight:700;color:var(--smp-text)}
    .segment-summary{font-size:.75rem;color:var(--smp-muted)}
    .segment-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:6px;font-weight:700;font-size:.72rem;background:var(--smp-surface-soft);color:var(--smp-text)}
    .seg-vip{background:var(--smp-warning-soft);color:var(--smp-warning-deep,var(--smp-warning))}
    .seg-loyal,.seg-active{background:var(--smp-success-soft);color:var(--smp-success-deep,var(--smp-success))}
    .seg-lost{background:var(--smp-danger-soft);color:var(--smp-danger)}
    .conf-dot{width:7px;height:7px;border-radius:50%;display:inline-block}
    .conf-high{background:var(--smp-success)}.conf-medium{background:var(--smp-warning)}.conf-low{background:var(--smp-danger)}
    .insights-dates{display:flex;gap:12px;flex-wrap:wrap;font-size:.76rem;color:var(--smp-muted)}
    .insights-products h4{margin:0 0 4px;font-size:.76rem;font-weight:700;color:var(--smp-text)}
    .product-row{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid var(--smp-border-soft);font-size:.8rem}
    .product-row:last-child{border:0}
    .linked-list{display:grid;gap:7px}
    .linked-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border:1px solid var(--smp-border-soft);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft);text-decoration:none;color:inherit}
    .linked-row:hover{border-color:var(--smp-primary);background:var(--smp-surface)}
    .linked-main{display:grid;gap:2px;min-width:0}
    .linked-main strong{font-size:.82rem;font-weight:700;color:var(--smp-text)}
    .linked-main small{font-size:.71rem;color:var(--smp-muted)}
    .linked-side{display:grid;justify-items:end;gap:3px;flex:0 0 auto}
    .timeline{display:grid;gap:10px;border-inline-start:2px solid var(--smp-border);padding-inline-start:14px;margin-inline-start:6px}
    .tl-item{position:relative;display:grid}
    .tl-dot{position:absolute;inset-inline-start:-20px;top:4px;width:10px;height:10px;border-radius:50%;background:var(--smp-primary);border:2px solid var(--smp-surface)}
    .tl-payment .tl-dot{background:var(--smp-success)}
    .tl-return .tl-dot{background:var(--smp-warning)}
    .tl-created .tl-dot{background:var(--smp-muted)}
    .tl-body{display:grid;gap:2px;padding-bottom:8px;border-bottom:1px solid var(--smp-border-soft)}
    .tl-item:last-child .tl-body{border-bottom:0}
    .tl-top{display:flex;justify-content:space-between;gap:8px;align-items:center}
    .tl-top strong{font-size:.82rem;color:var(--smp-text)}
    .tl-date{font-size:.7rem;color:var(--smp-muted)}
    .tl-body p{margin:0;font-size:.74rem;color:var(--smp-muted)}
    .tl-meta{display:flex;align-items:center;gap:10px;margin-top:2px;font-size:.76rem}
    .honesty-note{display:grid;gap:3px;padding:10px 12px;border:1px solid var(--smp-border);border-inline-start:3px solid var(--smp-muted);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft);font-size:.75rem;color:var(--smp-muted)}
    .honesty-note strong{color:var(--smp-text)}
    .panel-empty,.panel-note{margin:0;font-size:.8rem;color:var(--smp-muted)}
    .mono{font-variant-numeric:tabular-nums}.strong{font-weight:700}

    :host-context(html[dir="rtl"]) .table-row,:host-context(html[dir="rtl"]) .form-card{direction:rtl}
    :host-context(html[dir="rtl"]) .row-actions,:host-context(html[dir="rtl"]) .form-actions{justify-content:flex-start}
    :host-context(html[dir="rtl"]) .linked-side{justify-items:start}

    @media(max-width:1080px){
      .table-row{grid-template-columns:minmax(160px,1.4fr) minmax(105px,.8fr) minmax(90px,.65fr) auto}
      .table-row.head>span:nth-child(2),.table-row:not(.head)>.cell-mono:nth-child(2),
      .table-row.head>span:nth-child(4),.table-row:not(.head)>.cell-tags{display:none}
    }
    @media(max-width:768px){
      .toolbar-card{flex-direction:column;align-items:stretch}
      .filter-bar{justify-content:flex-start}
      .search-field{max-width:none}
      .table-row.head{display:none}
      .table-row{grid-template-columns:1fr;gap:8px;padding:12px 14px}
      .mobile-label{display:inline;margin-inline-end:6px;font-size:.7rem;font-weight:700;color:var(--smp-muted);text-transform:uppercase}
      .row-actions{justify-content:flex-start;flex-wrap:wrap}
      .form-grid-2,.panel-meta,.panel-kpi-3{grid-template-columns:1fr}
      .panel-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
  `],
})
export class AdminCustomersPage implements OnInit {
  protected readonly facade = inject(CustomerFacadeService);
  protected readonly repo = inject(CustomerRepository);
  private readonly invoiceRepo = inject(InvoiceRepository);
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly route = inject(ActivatedRoute);
  private readonly customerIntentFactory = inject(CustomerIntentFactory);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);

  readonly SEGMENTS = SEGMENTS;

  readonly searchTerm = signal('');
  readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  readonly segmentFilter = signal<string>('');
  readonly activeTab = signal<CustomerTab>('overview');
  readonly isPreviewStub = signal(false);

  readonly deleting = signal<Customer | null>(null);
  readonly editing = signal<Customer | null>(null);
  readonly saving = signal(false);
  readonly showDiscardModal = signal(false);
  readonly originalTaxId = signal('');

  readonly selectedCustomer = signal<Customer | null>(null);
  readonly panelInsights = signal<CustomerInsights | null>(null);
  readonly panelInsightsLoading = signal(false);
  readonly panelInvoices = signal<InvoiceSummary[]>([]);
  readonly panelInvoicesLoading = signal(false);

  readonly isGlobalSummary = computed(() => Boolean(this.facade.summary()));
  readonly kpiTotal = computed(() => this.facade.summary()?.totalCustomers ?? this.facade.totalElements());
  readonly kpiActive = computed(() => this.facade.summary()?.activeCustomers ?? this.facade.customers().filter((c) => c.active).length);
  readonly kpiInactive = computed(() => this.facade.summary()?.inactiveCustomers ?? this.facade.customers().filter((c) => !c.active).length);
  readonly kpiSegmented = computed(() => this.facade.summary()?.segmentedCustomers ?? this.facade.customers().filter((c) => Boolean(c.segment)).length);

  readonly hasActiveFilters = computed(() =>
    Boolean(this.searchTerm().trim() || this.statusFilter() !== 'all' || this.segmentFilter()),
  );

  readonly panelTotalPaid = computed(() =>
    this.panelInvoices()
      .filter((inv) => inv.paymentStatus !== 'CANCELLED')
      .reduce((sum, inv) => sum + Number(inv.montantPaye ?? 0), 0),
  );

  readonly panelTotalReturned = computed(() =>
    this.panelInvoices()
      .filter((inv) => inv.paymentStatus !== 'CANCELLED')
      .reduce((sum, inv) => sum + Number(inv.retoursTotalTtc ?? 0), 0),
  );

  readonly panelTotalRemaining = computed(() =>
    this.panelInvoices()
      .filter((inv) => inv.paymentStatus !== 'CANCELLED')
      .reduce((sum, inv) => sum + Number(inv.resteAPayer ?? 0), 0),
  );

  readonly documentInvoices = computed(() =>
    this.panelInvoices().filter((inv) => inv.hasDocument !== false),
  );

  readonly activityTimeline = computed<CustomerActivityEvent[]>(() => {
    const events: CustomerActivityEvent[] = [];
    const cust = this.selectedCustomer();
    if (cust?.createdAt) {
      events.push({
        id: `created-${cust.id}`,
        kind: 'CREATED',
        date: cust.createdAt,
        title: this.translate.instant('commercial.customers.ev_created'),
        subtitle: cust.code,
      });
    }
    for (const inv of this.panelInvoices()) {
      const ref = inv.numeroFacture || inv.id;
      if (inv.dateFacture) {
        events.push({
          id: `inv-${inv.id}`,
          kind: 'INVOICE',
          date: inv.dateFacture,
          title: `${this.translate.instant('commercial.customers.ev_invoice')} ${ref}`,
          subtitle: inv.rawStatus || inv.paymentStatus || '',
          amount: inv.totalTtc ?? 0,
          route: ['/app/invoices/sale', inv.id],
        });
        if ((inv.montantPaye ?? 0) > 0) {
          events.push({
            id: `pay-${inv.id}`,
            kind: 'PAYMENT',
            date: inv.dateFacture,
            title: `${this.translate.instant('commercial.customers.ev_payment')} ${ref}`,
            subtitle: this.translate.instant('commercial.customers.ev_payment_desc'),
            amount: inv.montantPaye ?? 0,
            route: ['/app/invoices/sale', inv.id],
          });
        }
        if ((inv.retoursActifsCount ?? 0) > 0 || (inv.retoursTotalTtc ?? 0) > 0) {
          events.push({
            id: `ret-${inv.id}`,
            kind: 'RETURN',
            date: inv.dateFacture,
            title: `${this.translate.instant('commercial.customers.ev_return')} ${ref}`,
            subtitle: `${inv.retoursActifsCount ?? 1} ${this.translate.instant('commercial.customers.ev_return_desc')}`,
            amount: inv.retoursTotalTtc ?? 0,
            route: ['/app/invoices/sale', inv.id],
          });
        }
      }
    }
    return events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  });

  readonly deleteMessage = computed(() => {
    const c = this.deleting();
    return c ? this.translate.instant('admin.customers.confirm_desc') + ' ' + c.fullName + ' ?' : '';
  });

  private searchDebounce: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.http
      .get<{ dbStatus?: string }>(this.api.url('/system/health'))
      .pipe(takeUntilDestroyed(this.destroyRef), catchError(() => of(null)))
      .subscribe((health) => {
        if (health?.dbStatus === 'IN_MEMORY_STUB') this.isPreviewStub.set(true);
      });

    this.load();
    const customerIdParam = this.route.snapshot.queryParamMap.get('customerId');
    if (customerIdParam) {
      const id = Number(customerIdParam);
      if (Number.isFinite(id) && id > 0) {
        this.repo.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (customer) => this.openPanel(customer),
          error: () => { /* ignore missing deep-link target */ },
        });
      }
    }
  }

  load(): void {
    const status = this.statusFilter();
    this.facade.updateQuery({
      page: 0,
      pageSize: 20,
      search: this.searchTerm().trim() || undefined,
      status: status === 'all' ? undefined : status,
      segment: this.segmentFilter() || undefined,
    });
    this.facade.reload();
  }

  onSearch(term: string): void {
    this.searchTerm.set(term);
    if (this.searchDebounce) clearTimeout(this.searchDebounce);
    this.searchDebounce = setTimeout(() => {
      this.facade.updateQuery({ page: 0, search: term.trim() || undefined });
      this.facade.reload();
    }, 200);
  }

  onStatusChange(status: 'all' | 'active' | 'inactive'): void {
    this.statusFilter.set(status);
    this.facade.updateQuery({ page: 0, status: status === 'all' ? undefined : status });
    this.facade.reload();
  }

  onSegmentChange(segment: string): void {
    this.segmentFilter.set(segment);
    this.facade.updateQuery({ page: 0, segment: segment || undefined });
    this.facade.reload();
  }

  resetFilters(): void {
    this.searchTerm.set('');
    this.statusFilter.set('all');
    this.segmentFilter.set('');
    this.facade.updateQuery({ page: 0, search: undefined, status: undefined, segment: undefined });
    this.facade.reload();
  }

  changePage(page: number): void {
    this.facade.updateQuery({ page });
    this.facade.reload();
  }

  initials(name?: string): string {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  openPanel(c: Customer): void {
    this.selectedCustomer.set(c);
    this.activeTab.set('overview');
    this.panelInsights.set(null);
    this.panelInvoices.set([]);

    if (!c.id) return;
    this.panelInsightsLoading.set(true);
    this.panelInvoicesLoading.set(true);

    this.repo.getInsights(c.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.panelInsightsLoading.set(false)),
    ).subscribe({
      next: (ins) => this.panelInsights.set(ins),
      error: () => this.panelInsights.set(null),
    });

    this.invoiceRepo.list(0, 50, { type: 'VENTE', customerId: c.id }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.panelInvoicesLoading.set(false)),
    ).subscribe({
      next: (res) => this.panelInvoices.set(res.content ?? []),
      error: () => this.panelInvoices.set([]),
    });
  }

  closePanel(): void {
    this.selectedCustomer.set(null);
    this.panelInsights.set(null);
    this.panelInvoices.set([]);
  }

  invoiceTone(inv: InvoiceSummary): 'success' | 'warning' | 'danger' | 'secondary' {
    switch (inv.paymentStatus) {
      case 'PAID': return 'success';
      case 'PARTIALLY_PAID':
      case 'UNPAID': return 'warning';
      case 'CANCELLED': return 'danger';
      default: return 'secondary';
    }
  }

  startNew(): void {
    this.closePanel();
    this.originalTaxId.set('');
    this.editing.set({ code: '', fullName: '', active: true } as Customer);
  }

  taxIdValid(value?: string): boolean { return isValidTaxId(value); }
  taxIdError(value?: string): string { return taxIdErrorKey(value) ?? ''; }
  normalizeTaxId(value?: string): string { return normalizeTaxId(value); }
  needsNormalization(value?: string): boolean {
    const code = (value ?? '').trim();
    return code !== '' && code !== code.toUpperCase();
  }

  canSave(edit: Customer | null): boolean {
    if (!edit) return false;
    if (!edit.fullName?.trim()) return false;
    return isValidTaxId(edit.code);
  }

  editCustomer(c: Customer): void {
    this.closePanel();
    this.originalTaxId.set(normalizeTaxId(c.code));
    this.editing.set({ ...c });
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
    return Boolean(edit.fullName?.trim() || edit.code?.trim() || edit.phone?.trim() || edit.email?.trim());
  }

  cancelEdit(): void {
    this.editing.set(null);
    this.originalTaxId.set('');
  }

  save(): void {
    const edit = this.editing();
    if (!edit || !this.canSave(edit)) return;
    edit.code = normalizeTaxId(edit.code);
    this.saving.set(true);
    if (edit.id) { this.customerIntentFactory.update(edit.id, edit); } else { this.customerIntentFactory.create(edit); }
    const obs = edit.id ? this.repo.update(edit.id, edit) : this.repo.create(edit);
    obs.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          const taxId = edit.code;
          this.toast.success(this.translate.instant('admin.customers.saved_with_tax_id', { taxId }));
          this.editing.set(null);
          this.originalTaxId.set('');
          this.load();
        },
        error: () => this.toast.error(this.translate.instant('admin.customers.save_error')),
      });
  }

  confirmDelete(c: Customer): void { this.deleting.set(c); }

  doDelete(): void {
    const c = this.deleting();
    if (!c?.id) return;
    this.deleting.set(null);
    this.customerIntentFactory.delete(c.id);
    this.repo.delete(c.id).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.selectedCustomer()?.id === c.id) this.closePanel();
          this.toast.success(this.translate.instant('admin.customers.deleted'));
          this.load();
        },
        error: () => this.toast.error(this.translate.instant('admin.customers.delete_error')),
      });
  }

  readonly trackById = (_: number, c: Customer) => c.id || c.code;
}
