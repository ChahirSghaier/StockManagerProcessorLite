import { CommonModule, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { BusinessSearchToolbarComponent } from '../../../shared/business-search/business-search-toolbar.component';
import { ToastService } from '../../../core/services/toast.service';
import { Customer, CustomerInsights } from '../services/customer.models';
import { CustomerRepository } from '../services/customer.repository';
import { CustomerFacadeService } from '../services/customer-facade.service';
import { CustomerIntentFactory } from '../services/customer-intent.factory';
import { CurrencyService } from '../../../core/services/currency.service';
import { isValidTaxId, normalizeTaxId, taxIdErrorKey } from '../../../shared/business-validation/tax-id.rules';

const SEGMENTS = ['VIP', 'GOLD', 'SILVER', 'BRONZE', 'WHOLESALE', 'REGULAR'] as const;

@Component({
  selector: 'app-admin-customers-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, PageHeaderComponent, BusinessSearchToolbarComponent, KpiCardComponent, SkeletonListComponent, EmptyStateComponent, ErrorStateComponent, ConfirmModalComponent, TranslatePipe, DecimalPipe, RouterLink],
  template: `
    <app-page-header
      [eyebrow]="'admin.customers.eyebrow' | translate"
      [title]="'admin.customers.title' | translate"
      [description]="'admin.customers.description' | translate"
    >
      <div class="header-actions">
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
      [searchTerm]="searchTerm()"
      [totalElements]="facade.totalElements()"
      [totalPages]="facade.totalPages()"
      [page]="facade.page()"
      [pageSize]="facade.pageSize()"
      (searchChange)="onSearch($event)"
      (pageChange)="changePage($event)"
    />

    <section class="insights-section" *ngIf="editing()?.id && insights() as i">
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

      <!-- SECTION: Required -->
      <div class="form-section">
        <span class="form-section-label">{{ 'admin.customers.section_required' | translate }}</span>
        <div class="form-grid">
          <label class="field-required"><span>{{ 'admin.customers.fullName' | translate }} *</span>
            <input type="text" [(ngModel)]="edit.fullName" name="fullName" required
              [attr.aria-invalid]="!edit.fullName?.trim()" autocomplete="name" /></label>
          <label class="tax-id-field field-required"><span>{{ 'admin.customers.tax_id' | translate }} *</span>
            <input type="text" [(ngModel)]="edit.code" name="code" [attr maxlength]="32"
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

      <!-- SECTION: Contact -->
      <div class="form-section">
        <span class="form-section-label">{{ 'admin.customers.section_contact' | translate }}</span>
        <div class="form-grid form-grid-2">
          <label><span>{{ 'admin.customers.phone' | translate }}</span>
            <input type="tel" [(ngModel)]="edit.phone" name="phone" autocomplete="tel" /></label>
          <label><span>{{ 'admin.customers.email' | translate }}</span>
            <input type="email" [(ngModel)]="edit.email" name="email" autocomplete="email" /></label>
        </div>
      </div>

      <!-- SECTION: Commercial -->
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
      <div *ngFor="let c of facade.customers(); trackBy: trackById" class="customer-row" [class.inactive]="!c.active">
        <div class="customer-info">
          <strong>{{ c.fullName }}</strong>
          <span class="customer-meta">
            {{ c.code }}
            <ng-container *ngIf="c.segment"> &middot; {{ c.segment }}</ng-container>
            <ng-container *ngIf="c.loyaltyLevel"> &middot; {{ c.loyaltyLevel }}</ng-container>
            <ng-container *ngIf="c.phone"> &middot; {{ c.phone }}</ng-container>
          </span>
        </div>
        <div class="customer-actions">
          <span *ngIf="!c.active" class="inactive-tag">{{ 'admin.customers.inactive_tag' | translate }}</span>
          <button class="smp-action-ghost sm" (click)="editCustomer(c)" [disabled]="editing()">{{ 'admin.customers.edit' | translate }}</button>
          <button class="smp-action-ghost sm danger" (click)="confirmDelete(c)" [disabled]="editing()">{{ 'admin.customers.delete' | translate }}</button>
        </div>
      </div>
    </section>
    </ng-container>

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
    .header-actions{display:flex;gap:10px;align-items:center}
    .customer-form{display:grid;gap:18px;margin-bottom:24px}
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
    .customer-list{display:grid;gap:4px}.customer-row{display:flex;justify-content:space-between;align-items:center;padding:12px 15px;border-radius:14px;transition:background .15s;gap:12px}.customer-row:hover{background:var(--smp-surface-soft)}.customer-row.inactive{opacity:.55}
    .customer-info{display:grid;gap:2px}.customer-info strong{font-size:1rem}.customer-meta{font-size:.78rem;color:var(--smp-muted)}
    .inactive-tag{font-size:.68rem;font-weight:850;color:var(--smp-warning);background:var(--smp-warning-soft);padding:1px 8px;border-radius:999px}
    .customer-actions{display:flex;align-items:center;gap:10px}
    button.danger{color:var(--smp-danger)}button.danger:hover{background:var(--smp-danger-soft)}
    .segment-badge-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.segment-badge{display:inline-flex;align-items:center;gap:6px;padding:4px 14px;border-radius:999px;font-weight:850;font-size:.82rem;letter-spacing:.02em}.seg-new{background:#e3f2fd;color:#1565c0}.seg-active{background:#e8f5e9;color:#2e7d32}.seg-loyal{background:#f3e5f5;color:#7b1fa2}.seg-vip{background:#fff3e0;color:#e65100}.seg-dormant{background:#fff8e1;color:#f57f17}.seg-lost{background:#fbe9e7;color:#bf360c}.seg-unknown{background:#f5f5f5;color:#757575}.conf-dot{width:8px;height:8px;border-radius:50%;display:inline-block}.conf-high{background:#4caf50}.conf-medium{background:#ff9800}.conf-low{background:#f44336}
    .insights-section{display:grid;gap:16px;margin-bottom:24px}.insights-section h3{margin:0}.insights-kpi-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}.insights-dates{display:flex;gap:24px;font-size:.85rem;color:var(--smp-muted)}.insights-products h4{margin:0 0 8px}.product-row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--smp-border);font-size:.85rem}.product-row:last-child{border:none}.product-name{font-weight:850}.product-stats{color:var(--smp-muted)}
    :host-context(html[dir="rtl"]) .customer-row{direction:rtl}:host-context(html[dir="rtl"]) .customer-form{direction:rtl}:host-context(html[dir="rtl"]) .form-actions{justify-content:flex-start}
    @media(max-width:600px){.form-grid-2{grid-template-columns:1fr}}
  `],
})
export class AdminCustomersPage implements OnInit {
  protected readonly facade = inject(CustomerFacadeService);
  protected readonly repo = inject(CustomerRepository);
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

  ngOnInit(): void { this.load(); }

  readonly deleteMessage = computed(() => {
    const c = this.deleting();
    return c ? this.translate.instant('admin.customers.confirm_desc') + ' ' + c.fullName + ' ?' : '';
  });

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

  startNew(): void {
    this.originalTaxId.set('');
    this.editing.set({ code: '', fullName: '', active: true } as Customer);
  }

  taxIdValid(value?: string): boolean {
    return isValidTaxId(value);
  }

  taxIdError(value?: string): string {
    return taxIdErrorKey(value) ?? '';
  }

  normalizeTaxId(value?: string): string {
    return normalizeTaxId(value);
  }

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
    if (!edit.fullName?.trim() && !edit.code?.trim() && !edit.phone?.trim() && !edit.email?.trim()) return false;
    return true;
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
          const msg = this.translate.instant('admin.customers.saved_with_tax_id', { taxId });
          this.toast.success(msg);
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
        next: () => { this.toast.success(this.translate.instant('admin.customers.deleted')); this.load(); },
        error: () => this.toast.error(this.translate.instant('admin.customers.delete_error')),
      });
  }

  readonly trackById = (_: number, c: Customer) => c.id || c.code;
}
