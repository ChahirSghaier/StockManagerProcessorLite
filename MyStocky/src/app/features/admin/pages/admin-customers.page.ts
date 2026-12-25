import { CommonModule, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { SmpDetailPanelComponent } from '../../../design-system';
import { BusinessSearchToolbarComponent } from '../../../shared/business-search/business-search-toolbar.component';
import { isValidTaxId, normalizeTaxId, taxIdErrorKey } from '../../../shared/business-validation/tax-id.rules';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { InvoiceRepository } from '../../invoices/data/invoice.repository';
import { InvoiceSummary } from '../../invoices/models/invoice.model';
import { CustomerFacadeService } from '../services/customer-facade.service';
import { CustomerIntentFactory } from '../services/customer-intent.factory';
import { Customer, CustomerInsights } from '../services/customer.models';
import { CustomerRepository } from '../services/customer.repository';

const SEGMENTS = ['VIP', 'GOLD', 'SILVER', 'BRONZE', 'WHOLESALE', 'REGULAR'] as const;

@Component({
  selector: 'app-admin-customers-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    BusinessSearchToolbarComponent,
    KpiCardComponent,
    SkeletonListComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ConfirmModalComponent,
    SmpDetailPanelComponent,
    TranslatePipe,
    DecimalPipe,
  ],
  template: `
    <app-page-header
      [eyebrow]="'admin.customers.eyebrow' | translate"
      [title]="'admin.customers.title' | translate"
      [description]="'admin.customers.description' | translate"
    >
      <div class="header-actions">
        <a class="smp-action-secondary" routerLink="/app/invoices/sale">
          {{ 'commercial.customers.new_sale_btn' | translate }}
        </a>
        <a class="smp-action-secondary" routerLink="/app/admin/crm-dashboard">
          {{ 'admin.customers.analytics_btn' | translate }}
        </a>
        <button class="smp-action-primary" type="button" (click)="startNew()" [disabled]="editing()">
          {{ 'admin.customers.add_btn' | translate }}
        </button>
      </div>
    </app-page-header>

    <app-error-state
      *ngIf="facade.error() as err"
      [title]="'admin.customers.error_title' | translate"
      [description]="err"
      [retryLabel]="'admin.customers.retry_btn' | translate"
      (retry)="load()"
    />

    <ng-container *ngIf="!facade.error()">
      <app-business-search-toolbar
        *ngIf="!editing()"
        [searchTerm]="searchTerm()"
        [totalElements]="facade.totalElements()"
        [totalPages]="facade.totalPages()"
        [page]="facade.page()"
        [pageSize]="facade.pageSize()"
        (searchChange)="onSearch($event)"
        (pageChange)="changePage($event)"
      />

      <section class="insights-section smp-card" *ngIf="editing()?.id && insights() as i">
        <h3>{{ 'admin.customers.insights_title' | translate }}</h3>
        <div class="insights-kpi-row">
          <app-kpi-card [label]="'admin.customers.insights_invoices' | translate" value="{{ i.totalInvoices }}" hint="" tone="primary" />
          <app-kpi-card [label]="'admin.customers.insights_revenue' | translate" value="{{ currencySvc.formatInCurrency(i.totalRevenue, i.currencyCode) }}" hint="" tone="success" />
          <app-kpi-card [label]="'admin.customers.insights_basket' | translate" value="{{ currencySvc.formatInCurrency(i.averageBasket, i.currencyCode) }}" hint="" tone="primary" />
          <app-kpi-card [label]="'admin.customers.insights_frequency' | translate" value="{{ i.purchaseFrequencyPerMonth | number:'1.1-1' }}" hint="/mois" tone="violet" />
        </div>
        <div class="segment-badge-row" *ngIf="i.computedSegment as seg">
          <strong>{{ 'admin.customers.insights_segment_title' | translate }}:</strong>
          <span class="segment-badge" [class]="'seg-' + seg.label.toLowerCase()">
            {{ 'admin.customers.segment_' + seg.label | translate }}
            <span class="conf-dot" [class]="'conf-' + seg.confidence.toLowerCase()" [title]="'Confidence: ' + seg.confidence"></span>
          </span>
          <span class="segment-summary" *ngIf="seg.summary">{{ seg.summary }}</span>
        </div>
        <div class="insights-dates">
          <span *ngIf="i.firstPurchaseDate"><strong>{{ 'admin.customers.insights_first' | translate }}:</strong> {{ i.firstPurchaseDate | date:'dd/MM/yyyy' }}</span>
          <span *ngIf="i.lastPurchaseDate"><strong>{{ 'admin.customers.insights_last' | translate }}:</strong> {{ i.lastPurchaseDate | date:'dd/MM/yyyy' }}</span>
        </div>
        <div *ngIf="i.topProducts.length > 0" class="insights-products">
          <h4>{{ 'admin.customers.insights_top_products' | translate }}</h4>
          <div *ngFor="let p of i.topProducts" class="product-row">
            <span class="product-name">{{ p.productName }}</span>
            <span class="product-stats">{{ p.count }}x &middot; {{ currencySvc.formatInCurrency(p.totalAmount, insights()?.currencyCode) }}</span>
          </div>
        </div>
        <app-skeleton-list *ngIf="insightsLoading()" />
      </section>

      <section class="customer-form smp-card" *ngIf="editing() as edit">
        <h3>{{ edit.id ? ('admin.customers.edit_title' | translate) : ('admin.customers.new_title' | translate) }}</h3>

        <div class="form-section">
          <span class="form-section-label">{{ 'admin.customers.section_required' | translate }}</span>
          <div class="form-grid">
            <label class="field-required"><span>{{ 'admin.customers.fullName' | translate }} *</span>
              <input type="text" [(ngModel)]="edit.fullName" name="fullName" required
                [attr.aria-invalid]="!edit.fullName?.trim()" autocomplete="name" /></label>
            <label class="tax-id-field field-required"><span>{{ 'admin.customers.tax_id' | translate }} *</span>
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
            <label><span>{{ 'admin.customers.phone' | translate }}</span>
              <input type="tel" [(ngModel)]="edit.phone" name="phone" autocomplete="tel" /></label>
            <label><span>{{ 'admin.customers.email' | translate }}</span>
              <input type="email" [(ngModel)]="edit.email" name="email" autocomplete="email" /></label>
          </div>
        </div>

        <div class="form-section">
          <span class="form-section-label">{{ 'admin.customers.section_commercial' | translate }}</span>
          <div class="form-grid form-grid-2">
            <label><span>{{ 'admin.customers.segment' | translate }}</span>
              <select [(ngModel)]="edit.segment" name="segment">
                <option value="">{{ 'admin.customers.none' | translate }}</option>
                <option *ngFor="let s of SEGMENTS" [value]="s">{{ s }}</option>
              </select></label>
            <label><span>{{ 'admin.customers.loyalty' | translate }}</span>
              <select [(ngModel)]="edit.loyaltyLevel" name="loyalty">
                <option value="">{{ 'admin.customers.none' | translate }}</option>
                <option value="LOYALTY_GOLD">GOLD</option>
                <option value="LOYALTY_SILVER">SILVER</option>
                <option value="LOYALTY_BRONZE">BRONZE</option>
              </select></label>
          </div>
          <label class="checkbox-label"><span>{{ 'admin.customers.active' | translate }}</span>
            <input type="checkbox" [(ngModel)]="edit.active" name="active" /></label>
        </div>

        <div class="form-actions">
          <button class="smp-action-secondary" type="button" (click)="promptCancelEdit()">{{ 'admin.customers.cancel' | translate }}</button>
          <button class="smp-action-primary" type="button" (click)="save()" [disabled]="saving() || !canSave(edit)">
            <span *ngIf="!saving() && canSave(edit)">✓ </span>{{ saving() ? ('admin.customers.saving' | translate) : ('admin.customers.save_btn' | translate) }}
          </button>
        </div>
      </section>

      <section class="customer-list smp-card" *ngIf="!editing()">
        <app-skeleton-list *ngIf="facade.loading()" variant="table-row" [rows]="6" />
        <app-empty-state *ngIf="!facade.loading() && facade.customers().length === 0"
          icon="user" [title]="'admin.customers.empty_title' | translate"
          [description]="'admin.customers.empty_desc' | translate" />

        <div class="customer-row head" *ngIf="!facade.loading() && facade.customers().length > 0">
          <span>{{ 'admin.customers.fullName' | translate }}</span>
          <span>{{ 'admin.customers.phone' | translate }}</span>
          <span>{{ 'admin.customers.segment' | translate }}</span>
          <span></span>
        </div>

        <div
          *ngFor="let c of facade.customers(); trackBy: trackById"
          class="customer-row clickable"
          role="button"
          tabindex="0"
          [class.inactive]="!c.active"
          [class.selected]="selectedCustomer()?.id === c.id"
          [attr.aria-selected]="selectedCustomer()?.id === c.id"
          (click)="openPanel(c)"
          (keydown.enter)="openPanel(c)"
          (keydown.space)="$event.preventDefault(); openPanel(c)"
        >
          <div class="customer-info">
            <strong>{{ c.fullName }}</strong>
            <span class="customer-meta mono">
              {{ c.code }}
              <ng-container *ngIf="c.email"> &middot; {{ c.email }}</ng-container>
            </span>
          </div>
          <span class="customer-phone mono">{{ c.phone || '—' }}</span>
          <div class="customer-tags">
            <span *ngIf="c.segment" class="tag neutral">{{ c.segment }}</span>
            <span *ngIf="c.loyaltyLevel" class="tag primary">{{ c.loyaltyLevel }}</span>
            <span *ngIf="!c.active" class="inactive-tag">{{ 'admin.customers.inactive_tag' | translate }}</span>
            <span *ngIf="!c.segment && !c.loyaltyLevel && c.active" class="muted-dash">—</span>
          </div>
          <div class="customer-actions" (click)="$event.stopPropagation()">
            <button class="smp-action-ghost sm" type="button" (click)="openPanel(c)">{{ 'commercial.customers.open_panel' | translate }}</button>
            <button class="smp-action-ghost sm" type="button" (click)="editCustomer(c)" [disabled]="editing()">{{ 'admin.customers.edit' | translate }}</button>
            <button class="smp-action-ghost sm danger" type="button" (click)="confirmDelete(c)" [disabled]="editing()">{{ 'admin.customers.delete' | translate }}</button>
          </div>
        </div>
      </section>
    </ng-container>

    <!-- CONTEXTUAL CUSTOMER DETAIL PANEL -->
    <app-smp-detail-panel
      [open]="!!selectedCustomer()"
      [eyebrow]="'commercial.customers.panel_eyebrow' | translate"
      [title]="selectedCustomer()?.fullName ?? ''"
      [subtitle]="selectedCustomer()?.code ?? ''"
      [closeLabel]="'workspaces.shell.close_panel' | translate"
      width="580px"
      (close)="closePanel()"
    >
      <ng-container *ngIf="selectedCustomer() as c">
        <span panelHeaderActions class="status-pill" [class.active]="c.active" [class.inactive]="!c.active">
          {{ c.active ? ('admin.customers.active' | translate) : ('admin.customers.inactive_tag' | translate) }}
        </span>

        <!-- Contact & commercial identity -->
        <section class="panel-card">
          <header class="panel-card-head">
            <h3>{{ 'commercial.customers.identity_title' | translate }}</h3>
          </header>
          <dl class="panel-meta">
            <div>
              <dt>{{ 'admin.customers.tax_id' | translate }}</dt>
              <dd class="mono">{{ c.code || '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'admin.customers.phone' | translate }}</dt>
              <dd class="mono">{{ c.phone || '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'admin.customers.email' | translate }}</dt>
              <dd>{{ c.email || '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'admin.customers.segment' | translate }}</dt>
              <dd>{{ c.segment || '—' }}<ng-container *ngIf="c.loyaltyLevel"> · {{ c.loyaltyLevel }}</ng-container></dd>
            </div>
          </dl>
        </section>

        <!-- Real insights KPIs when available from API -->
        <section class="panel-kpi-grid" *ngIf="!panelInsightsLoading() && panelInsights() as ins">
          <article class="panel-kpi">
            <span>{{ 'admin.customers.insights_invoices' | translate }}</span>
            <strong>{{ ins.totalInvoices }}</strong>
          </article>
          <article class="panel-kpi primary">
            <span>{{ 'admin.customers.insights_revenue' | translate }}</span>
            <strong>{{ currencySvc.formatInCurrency(ins.totalRevenue, ins.currencyCode) }}</strong>
          </article>
          <article class="panel-kpi">
            <span>{{ 'admin.customers.insights_basket' | translate }}</span>
            <strong>{{ ins.totalInvoices > 0 ? currencySvc.formatInCurrency(ins.averageBasket, ins.currencyCode) : '—' }}</strong>
          </article>
          <article class="panel-kpi" [class.warning]="panelTotalRemaining() > 0">
            <span>{{ 'commercial.customers.total_due' | translate }}</span>
            <strong>{{ panelInvoices().length > 0 ? currencySvc.format(panelTotalRemaining()) : '—' }}</strong>
          </article>
        </section>

        <app-skeleton-list *ngIf="panelInsightsLoading()" variant="table-row" [rows]="2" />

        <section class="panel-card" *ngIf="panelInsights() as ins">
          <ng-container *ngIf="ins.computedSegment as seg">
            <div class="segment-badge-row">
              <strong class="panel-sub-label">{{ 'admin.customers.insights_segment_title' | translate }}:</strong>
              <span class="segment-badge" [class]="'seg-' + seg.label.toLowerCase()">
                {{ 'admin.customers.segment_' + seg.label | translate }}
                <span class="conf-dot" [class]="'conf-' + seg.confidence.toLowerCase()"></span>
              </span>
              <span class="segment-summary" *ngIf="seg.summary">{{ seg.summary }}</span>
            </div>
          </ng-container>
          <div class="insights-dates" *ngIf="ins.firstPurchaseDate || ins.lastPurchaseDate">
            <span *ngIf="ins.firstPurchaseDate"><strong>{{ 'admin.customers.insights_first' | translate }}:</strong> {{ ins.firstPurchaseDate | date:'dd/MM/yyyy' }}</span>
            <span *ngIf="ins.lastPurchaseDate"><strong>{{ 'admin.customers.insights_last' | translate }}:</strong> {{ ins.lastPurchaseDate | date:'dd/MM/yyyy' }}</span>
          </div>
          <div *ngIf="ins.topProducts?.length" class="insights-products">
            <h4>{{ 'admin.customers.insights_top_products' | translate }}</h4>
            <div *ngFor="let p of ins.topProducts" class="product-row">
              <span class="product-name">{{ p.productName }}</span>
              <span class="product-stats mono">{{ p.count }}x &middot; {{ currencySvc.formatInCurrency(p.totalAmount, ins.currencyCode) }}</span>
            </div>
          </div>
        </section>

        <!-- Linked sales invoices & payments -->
        <section class="panel-card">
          <header class="panel-card-head">
            <h3>{{ 'commercial.customers.linked_invoices_title' | translate }} ({{ panelInvoices().length }})</h3>
            <a class="panel-inline-link" routerLink="/app/invoices/receipts">
              {{ 'commercial.customers.view_receipts' | translate }} ↗
            </a>
          </header>

          <app-skeleton-list *ngIf="panelInvoicesLoading()" variant="table-row" [rows]="3" />

          <p class="panel-empty" *ngIf="!panelInvoicesLoading() && panelInvoices().length === 0">
            {{ 'commercial.customers.no_invoices' | translate }}
          </p>

          <div class="linked-list" *ngIf="!panelInvoicesLoading() && panelInvoices().length > 0">
            <a
              *ngFor="let inv of panelInvoices()"
              class="linked-row"
              [routerLink]="['/app/invoices/sale', inv.id]"
            >
              <div class="linked-main">
                <strong class="mono">{{ inv.numeroFacture || inv.id }}</strong>
                <small>
                  {{ inv.dateFacture ? (inv.dateFacture | date:'dd/MM/yyyy') : '—' }}
                  · {{ 'commercial.invoices.remaining_short' | translate }}: {{ currencySvc.format(inv.resteAPayer ?? 0) }}
                </small>
              </div>
              <div class="linked-side">
                <span class="inv-badge" [class]="invoiceBadgeClass(inv)">{{ inv.rawStatus || inv.paymentStatus }}</span>
                <strong class="mono">{{ currencySvc.format(inv.totalTtc ?? 0) }}</strong>
              </div>
            </a>
          </div>
        </section>

        <ng-container panelFooter>
          <button type="button" class="smp-action-secondary" (click)="editCustomer(c)">
            {{ 'admin.customers.edit' | translate }}
          </button>
          <button type="button" class="smp-action-ghost danger" (click)="confirmDelete(c)">
            {{ 'admin.customers.delete' | translate }}
          </button>
          <a class="smp-action-primary" routerLink="/app/invoices/sale">
            {{ 'commercial.customers.new_sale_btn' | translate }}
          </a>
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
    .header-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .customer-form{display:grid;gap:16px;margin-bottom:24px;padding:20px 24px;border-radius:var(--smp-radius-md)}
    .customer-form h3{margin:0;font-size:1.12rem;font-weight:700;color:var(--smp-text)}
    .form-section{display:grid;gap:12px;padding:14px 0;border-bottom:1px solid var(--smp-border-soft)}
    .form-section:last-of-type{border-bottom:none}
    .form-section-label{font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--smp-muted)}
    .form-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}
    .form-grid-2{grid-template-columns:repeat(2,minmax(0,1fr))}
    .form-grid label{display:grid;gap:6px}
    .form-grid label span{font-size:.82rem;font-weight:600;color:var(--smp-muted)}
    .form-grid input,.form-grid select{width:100%;min-height:42px;padding:8px 12px;border:1px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface);color:var(--smp-text);font:inherit}
    .checkbox-label{display:flex;flex-direction:row;align-items:center;gap:10px;width:max-content}
    .checkbox-label input{width:18px;height:18px;accent-color:var(--smp-primary)}
    .form-actions{display:flex;gap:12px;justify-content:flex-end;padding-top:8px}
    .tax-id-field{grid-column:1/-1}
    .field-hint{font-size:.75rem;color:var(--smp-muted)}
    .field-format{font-size:.72rem;color:var(--smp-muted);opacity:.85}
    .field-error{font-size:.75rem;color:var(--smp-danger);font-weight:600}
    .field-success{font-size:.75rem;color:var(--smp-success);font-weight:600}
    .field-normalized{font-size:.72rem;color:var(--smp-primary);font-style:italic}
    .field-warning{font-size:.75rem;color:var(--smp-warning);font-weight:600}
    .input-valid{border-color:var(--smp-success)!important}
    .input-invalid{border-color:var(--smp-danger)!important}
    .customer-list{display:grid;gap:0;padding:0;overflow:hidden;border-radius:var(--smp-radius-md)}
    .customer-row{display:grid;grid-template-columns:minmax(180px,1.5fr) minmax(115px,.75fr) minmax(120px,.9fr) auto;align-items:center;padding:13px 16px;border-bottom:1px solid var(--smp-border-soft);gap:12px;transition:background .15s}
    .customer-row.head{background:var(--smp-surface-soft);border-bottom:1px solid var(--smp-border);font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted)}
    .customer-row.clickable{cursor:pointer}
    .customer-row.clickable:hover{background:var(--smp-surface-soft)}
    .customer-row.clickable:focus-visible{outline:2px solid var(--smp-primary);outline-offset:-2px}
    .customer-row.selected{background:var(--smp-primary-soft);border-inline-start:3px solid var(--smp-primary)}
    .customer-row.inactive{opacity:.65}
    .customer-row:last-child{border-bottom:0}
    .customer-info{display:grid;gap:2px;min-width:0}
    .customer-info strong{font-size:.94rem;font-weight:700;color:var(--smp-text)}
    .customer-meta{font-size:.76rem;color:var(--smp-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .customer-phone{font-size:.82rem;color:var(--smp-text)}
    .customer-tags{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .tag{font-size:.68rem;font-weight:700;padding:2px 8px;border-radius:999px}
    .tag.neutral{background:var(--smp-surface-soft);border:1px solid var(--smp-border);color:var(--smp-text-secondary)}
    .tag.primary{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .inactive-tag{font-size:.68rem;font-weight:700;color:var(--smp-warning);background:var(--smp-warning-soft);padding:2px 8px;border-radius:999px}
    .muted-dash{color:var(--smp-muted);font-size:.82rem}
    .customer-actions{display:flex;align-items:center;gap:6px;justify-content:flex-end}
    button.danger{color:var(--smp-danger)}button.danger:hover{background:var(--smp-danger-soft)}
    .status-pill{display:inline-flex;align-items:center;padding:4px 10px;border-radius:999px;font-size:.69rem;font-weight:700}
    .status-pill.active{background:var(--smp-success-soft);color:var(--smp-success-deep,var(--smp-success))}
    .status-pill.inactive{background:var(--smp-warning-soft);color:var(--smp-warning-deep,var(--smp-warning))}
    .segment-badge-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .panel-sub-label{font-size:.8rem;font-weight:700;color:var(--smp-text)}
    .segment-summary{font-size:.78rem;color:var(--smp-muted)}
    .segment-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 12px;border-radius:999px;font-weight:700;font-size:.76rem}
    .seg-new{background:#e3f2fd;color:#1565c0}.seg-active{background:#e8f5e9;color:#2e7d32}.seg-loyal{background:#f3e5f5;color:#7b1fa2}.seg-vip{background:#fff3e0;color:#e65100}.seg-dormant{background:#fff8e1;color:#f57f17}.seg-lost{background:#fbe9e7;color:#bf360c}.seg-unknown{background:#f5f5f5;color:#757575}
    .conf-dot{width:8px;height:8px;border-radius:50%;display:inline-block}.conf-high{background:#4caf50}.conf-medium{background:#ff9800}.conf-low{background:#f44336}
    .insights-section{display:grid;gap:14px;margin-bottom:20px;padding:18px 22px;border-radius:var(--smp-radius-md)}
    .insights-section h3{margin:0;font-size:1rem;font-weight:700}
    .insights-kpi-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}
    .insights-dates{display:flex;gap:18px;flex-wrap:wrap;font-size:.8rem;color:var(--smp-muted)}
    .insights-products h4{margin:0 0 6px;font-size:.82rem;font-weight:700;color:var(--smp-text)}
    .product-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--smp-border-soft);font-size:.82rem}
    .product-row:last-child{border:none}
    .product-name{font-weight:600;color:var(--smp-text)}
    .product-stats{color:var(--smp-muted);font-variant-numeric:tabular-nums}
    .panel-card{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:var(--smp-radius-md);padding:14px 16px;display:grid;gap:10px}
    .panel-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .panel-card-head h3{margin:0;font-size:.88rem;font-weight:700;color:var(--smp-text)}
    .panel-inline-link{font-size:.78rem;font-weight:600;color:var(--smp-primary);text-decoration:none}
    .panel-inline-link:hover{text-decoration:underline}
    .panel-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;margin:0}
    .panel-meta dt{font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--smp-muted)}
    .panel-meta dd{margin:2px 0 0;font-size:.85rem;color:var(--smp-text);overflow-wrap:anywhere}
    .panel-kpi-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .panel-kpi{background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);padding:12px;display:grid;gap:4px}
    .panel-kpi.primary{border-color:color-mix(in srgb,var(--smp-primary) 30%,transparent);background:var(--smp-primary-soft)}
    .panel-kpi.warning{border-color:color-mix(in srgb,var(--smp-warning) 35%,transparent);background:var(--smp-warning-soft)}
    .panel-kpi span{font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--smp-muted)}
    .panel-kpi strong{font-size:1.05rem;font-weight:700;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .linked-list{display:grid;gap:8px}
    .linked-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--smp-border-soft);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft);text-decoration:none;color:inherit;transition:border-color .15s,background .15s}
    .linked-row:hover{border-color:var(--smp-primary);background:var(--smp-surface)}
    .linked-main{display:grid;gap:2px;min-width:0}
    .linked-main strong{font-size:.84rem;font-weight:700;color:var(--smp-text)}
    .linked-main small{font-size:.74rem;color:var(--smp-muted);font-variant-numeric:tabular-nums}
    .linked-side{display:grid;justify-items:end;gap:4px;flex:0 0 auto}
    .linked-side strong{font-size:.84rem;font-weight:700;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .inv-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:.68rem;font-weight:700}
    .inv-badge.success{background:var(--smp-success-soft);color:var(--smp-success-deep,var(--smp-success))}
    .inv-badge.warning{background:var(--smp-warning-soft);color:var(--smp-warning-deep,var(--smp-warning))}
    .inv-badge.danger{background:var(--smp-danger-soft);color:var(--smp-danger)}
    .inv-badge.neutral{background:var(--smp-surface);border:1px solid var(--smp-border);color:var(--smp-muted)}
    .panel-empty{margin:0;font-size:.82rem;color:var(--smp-muted)}
    .mono{font-variant-numeric:tabular-nums}
    :host-context(html[dir="rtl"]) .customer-row,:host-context(html[dir="rtl"]) .customer-form{direction:rtl}
    :host-context(html[dir="rtl"]) .form-actions,:host-context(html[dir="rtl"]) .customer-actions{justify-content:flex-start}
    :host-context(html[dir="rtl"]) .linked-side{justify-items:start}
    @media(max-width:768px){
      .customer-row.head{display:none}
      .customer-row{grid-template-columns:1fr;gap:8px;padding:14px}
      .customer-actions{justify-content:flex-start;flex-wrap:wrap}
      .panel-meta{grid-template-columns:1fr}
      .form-grid-2{grid-template-columns:1fr}
    }
  `],
})
export class AdminCustomersPage implements OnInit {
  protected readonly facade = inject(CustomerFacadeService);
  protected readonly repo = inject(CustomerRepository);
  private readonly invoiceRepo = inject(InvoiceRepository);
  private readonly route = inject(ActivatedRoute);
  private readonly customerIntentFactory = inject(CustomerIntentFactory);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);

  readonly SEGMENTS = SEGMENTS;

  readonly searchTerm = signal('');
  readonly deleting = signal<Customer | null>(null);
  readonly editing = signal<Customer | null>(null);
  readonly saving = signal(false);
  readonly insights = signal<CustomerInsights | null>(null);
  readonly insightsLoading = signal(false);
  readonly showDiscardModal = signal(false);
  readonly originalTaxId = signal('');

  readonly selectedCustomer = signal<Customer | null>(null);
  readonly panelInsights = signal<CustomerInsights | null>(null);
  readonly panelInsightsLoading = signal(false);
  readonly panelInvoices = signal<InvoiceSummary[]>([]);
  readonly panelInvoicesLoading = signal(false);

  readonly panelTotalRemaining = computed(() =>
    this.panelInvoices()
      .filter((inv) => inv.paymentStatus !== 'CANCELLED')
      .reduce((sum, inv) => sum + Number(inv.resteAPayer ?? 0), 0),
  );

  readonly deleteMessage = computed(() => {
    const c = this.deleting();
    return c ? this.translate.instant('admin.customers.confirm_desc') + ' ' + c.fullName + ' ?' : '';
  });

  ngOnInit(): void {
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
    this.facade.updateQuery({ page: 0, pageSize: 20 });
    this.facade.reload();
  }

  onSearch(term: string): void {
    this.searchTerm.set(term);
    this.facade.updateQuery({ page: 0, search: term || undefined });
    this.facade.reload();
  }

  changePage(page: number): void {
    this.facade.updateQuery({ page });
    this.facade.reload();
  }

  openPanel(c: Customer): void {
    this.selectedCustomer.set(c);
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

    this.invoiceRepo.list(0, 20, { type: 'VENTE', customerId: c.id }).pipe(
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

  invoiceBadgeClass(inv: InvoiceSummary): string {
    switch (inv.paymentStatus) {
      case 'PAID': return 'success';
      case 'PARTIALLY_PAID':
      case 'UNPAID': return 'warning';
      case 'CANCELLED': return 'danger';
      default: return 'neutral';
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
    this.loadInsights(c);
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
    this.insights.set(null);
    this.originalTaxId.set('');
  }

  loadInsights(c: Customer): void {
    if (!c.id) return;
    this.insightsLoading.set(true);
    this.repo.getInsights(c.id).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.insightsLoading.set(false)))
      .subscribe({ next: (i) => this.insights.set(i), error: () => this.insights.set(null) });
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
