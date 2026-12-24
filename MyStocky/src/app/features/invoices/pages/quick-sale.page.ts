import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { UserContextService } from '../../../core/services/user-context.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { ProductSelectorComponent } from '../../../shared/business-selectors/product-selector/product-selector.component';
import { ProductSummary, toBackendUnit, toUiUnit, unitLabel } from '../../products/models/product.model';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { InvoiceFacade } from '../services/domain/invoice-facade.service';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { getInvoiceActionPolicy } from '../domain/invoice-action-policy';
import { UnitSelectorComponent } from '../../../shared/business-selectors/unit-selector/unit-selector.component';
import { allowedInvoiceUnits as resolveAllowedInvoiceUnits, isInvoiceUnitAllowed } from '../utils/invoice-unit-policy.util';

@Component({
  selector: 'app-quick-sale-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, ProductSelectorComponent, SmpButtonComponent, SmpFieldComponent, EmptyStateComponent, ErrorStateComponent, UnitSelectorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
  template: `
    <div class="qs-page">
      <div class="qs-topbar">
        <h2>{{ 'invoices.quick_sale.title' | translate }}</h2>
        <a class="smp-action-secondary btn-sm" routerLink="/app/invoices/sale">{{ 'invoices.quick_sale.full_sale' | translate }}</a>
      </div>

      <div class="session-guard" *ngIf="noOpenSession()" role="alert" aria-live="assertive">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        <span>{{ 'invoices.sale_page.session_guard_message' | translate }}</span>
        <a class="smp-action-primary" routerLink="/app/pos-management/daily-session">{{ 'invoices.sale_page.session_guard_action' | translate }}</a>
      </div>

      <app-product-selector
        #productSearch
        [embedded]="true"
        [noHeader]="true"
        [placeholder]="'invoices.quick_sale.search_placeholder' | translate"
        inputName="quickProductSearch"
        (productSelected)="onProductSelected($event)"
      />

      <div class="qs-services" *ngIf="!serviceDialogVisible()">
        <span class="qs-services-label">{{ 'invoices.quick_sale.add_service' | translate }}</span>
        <div class="qs-services-btns">
          <button class="qs-service-btn" *ngFor="let svc of facade.serviceDefinitions(); trackBy: trackByIndex" type="button" (click)="openServiceDialog(svc)">
            <span class="qs-service-price">{{ facade.currencySvc.format(svc.config.defaultUnitPrice) }}</span>
            <span>{{ svc.labelKey | translate }}</span>
          </button>
        </div>
      </div>

      <div class="qs-service-form smp-card" *ngIf="serviceDialogVisible()">
        <div class="qs-service-form-head">
          <strong>{{ formServiceLabel() | translate }}</strong>
          <button type="button" class="qs-service-close" (click)="closeServiceDialog()">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 3L11 11M11 3L3 11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
        </div>
        <app-smp-field [label]="'invoices.quick_sale.service_price_label' | translate" [required]="true">
          <input #svcPriceInput type="number" min="0" step="0.001" [(ngModel)]="formPrice" name="svcPrice" />
        </app-smp-field>
        <div class="actions">
          <button class="smp-action-secondary" type="button" (click)="closeServiceDialog()">{{ 'common.cancel' | translate }}</button>
          <button smpButton variant="primary" [disabled]="formPrice < 0" (click)="confirmService()">{{ 'common.add' | translate }}</button>
        </div>
      </div>

      <div class="qs-items" *ngIf="facade.lines().length; else emptyCart">
        <div class="qs-item head">
          <span>{{ 'invoices.quick_sale.col_product' | translate }}</span>
          <span>{{ 'invoices.quick_sale.col_qty' | translate }}</span>
          <span>{{ 'invoices.business_item.unit' | translate }}</span>
          <span>{{ 'invoices.business_item.price_label_ttc' | translate }}</span>
          <span>{{ 'invoices.quick_sale.col_total' | translate }}</span>
          <span></span>
        </div>
        <div class="qs-item" *ngFor="let line of facade.lines(); let i = index; trackBy: trackByIndex">
          <span class="qs-item-name">
            <span class="qs-item-badge" *ngIf="line.isService">{{ line.serviceType }}</span>
            {{ line.designation }}
          </span>
          <div class="qs-item-qty">
            <button type="button" (click)="decrementQty(i)" [disabled]="facade.saving()">−</button>
            <input type="number" min="0.001" step="0.001" [ngModel]="line.quantity" [name]="'qty' + i" (ngModelChange)="updateQuantity(i, $event)" [disabled]="facade.saving()" />
            <button type="button" (click)="incrementQty(i)" [disabled]="facade.saving()">+</button>
          </div>
          <app-unit-selector
            *ngIf="!line.isService; else quickServiceUnit"
            class="qs-unit-selector"
            [allowedUnits]="allowedInvoiceUnits(line)"
            [unitLabels]="translatedUnitLabels(line)"
            [selectedUnit]="line.unit"
            [label]="'invoices.business_item.unit' | translate"
            [ariaLabel]="'invoices.business_item.unit' | translate"
            [name]="'quickUnit' + i"
            [error]="unitIsNotAllowed(line) ? ('invoices.validation.unit_not_allowed' | translate) : null"
            [errorId]="'quick-unit-error-' + i"
            [readonly]="allowedInvoiceUnits(line).length <= 1"
            [disabled]="facade.saving()"
            [locked]="unitLocked(line)"
            [lockedReason]="'invoices.sale_page.unit_locked_hint' | translate"
            (selectedUnitChange)="onUnitSelected(i, $event)"
          />
          <ng-template #quickServiceUnit><span class="qs-service-unit">{{ 'invoices.business_item.service_unit' | translate }}</span></ng-template>
          <div class="qs-price-field">
            <small>{{ 'invoices.business_item.price_label_ttc' | translate }}</small>
            <input type="number" class="qs-item-price" min="0" step="0.001" [ngModel]="line.unitPrice" [name]="'price' + i" (ngModelChange)="updatePrice(i, $event)" [attr.aria-label]="'invoices.business_item.price_label_ttc' | translate" [attr.aria-invalid]="line.unitPriceUnavailable ? 'true' : null" [attr.aria-describedby]="line.unitPriceUnavailable ? 'quick-price-error-' + i : null" [disabled]="facade.saving() || !!line.unitPriceUnavailable" />
            <small class="qs-price-error" *ngIf="line.unitPriceUnavailable" [id]="'quick-price-error-' + i" role="alert" aria-live="polite">{{ 'invoices.business_item.unit_price_missing' | translate:{ unit: invoiceUnitLabel(line, line.unit) } }}</small>
          </div>
          <span class="qs-item-total">{{ facade.currencySvc.format(facade.lineTotal(line)) }}</span>
          <button type="button" class="qs-item-remove" (click)="facade.removeLine(i)" [disabled]="facade.saving()">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 3L11 11M11 3L3 11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
        </div>
      </div>

      <ng-template #emptyCart>
        <app-empty-state icon="cart" [title]="'invoices.quick_sale.empty' | translate" [description]="'invoices.quick_sale.search_placeholder' | translate" />
      </ng-template>

      <div class="qs-summary" *ngIf="facade.lines().length">
        <div class="qs-total-line">
          <span>{{ 'invoices.quick_sale.total' | translate }}</span>
          <strong class="qs-total-amount">{{ facade.currencySvc.format(facade.totalTTC()) }}</strong>
        </div>
      </div>

      <div class="qs-pay-section" *ngIf="facade.lines().length && !facade.createdInvoice()">
        <div class="qs-pay-row" *ngIf="!noOpenSession()">
          <label>
            <span>{{ 'invoices.quick_sale.received_label' | translate }}</span>
            <input #payInput type="number" min="0" step="any" [(ngModel)]="facade.receivedAmount" name="qsReceived" (keyup.enter)="pay()" [disabled]="facade.saving()" [placeholder]="facade.currencySvc.format(facade.totalTTC())" />
          </label>
          <button smpButton variant="primary" [loading]="facade.saving()" [disabled]="!canPay() || facade.saving()" (click)="pay()">
            {{ (isAdmin() ? 'invoices.sale_page.validate_and_pay_admin' : 'invoices.sale_page.validate_and_pay_agent') | translate }}
          </button>
        </div>
        <button smpButton variant="primary" type="button" *ngIf="canCreatePendingInvoice()" [loading]="facade.saving()" [disabled]="facade.saving()" (click)="facade.createPendingInvoice()">
          {{ 'invoices.sale_page.create_pending' | translate }}
        </button>
        <div class="qs-change" *ngIf="hasChange()">
          <span>{{ 'invoices.quick_sale.change' | translate }}</span>
          <strong>{{ facade.currencySvc.format(changeAmount()) }}</strong>
        </div>
      </div>

      <div class="qs-pay-section" *ngIf="facade.lines().length && facade.createdInvoice() && facade.transactionState() === 'paid'">
        <div class="qs-success-mini">
          <span>&#10003; {{ facade.createdInvoice()?.numeroFacture || facade.createdInvoice()?.id }}</span>
          <button smpButton variant="secondary" (click)="reset()">{{ 'invoices.quick_sale.new_sale_btn' | translate }}</button>
        </div>
      </div>

      <app-error-state *ngIf="facade.error() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="pay()" />

      <ng-container *ngIf="facade.createdInvoice() as invoice">
      <div class="qs-pending" *ngIf="facade.transactionState() === 'pending'">
        <h3>{{ 'invoices.sale_page.state_pending' | translate }}</h3>
        <p>{{ 'invoices.sale_page.state_pending_desc' | translate }}</p>
        <strong>{{ facade.currencySvc.format(invoice.montantTTC ?? facade.totalTTC()) }}</strong>
        <a class="smp-action-primary" [routerLink]="['/app/invoices/sale', invoice.id]">{{ 'invoices.sale_page.state_view_invoice' | translate }}</a>
        <button smpButton variant="secondary" type="button" (click)="reset()">{{ 'invoices.quick_sale.new_sale_btn' | translate }}</button>
      </div>
      <div class="qs-success" *ngIf="facade.transactionState() === 'paid' || facade.transactionState() === 'partial'">
        <div class="qs-success-icon">&#10003;</div>
        <h3>{{ 'invoices.quick_sale.success_title' | translate }}</h3>
        <p class="qs-ref">{{ invoice.numeroFacture || invoice.id }}</p>
        <p class="qs-success-total">{{ facade.currencySvc.format(facade.totalTTC()) }}</p>
        <div class="qs-success-buttons">
          <button smpButton variant="primary" (click)="reset()">{{ 'invoices.quick_sale.new_sale_btn' | translate }}</button>
          <a class="smp-action-secondary" [routerLink]="['/app/invoices/sale', invoice.id]">{{ 'invoices.quick_sale.view_invoice' | translate }}</a>
        </div>
      </div>
      </ng-container>
    </div>
  `,
  styles: [`
    .qs-page{display:grid;gap:var(--smp-space-4);padding:8px 0;max-width:720px;margin:0 auto}
    .qs-topbar{display:flex;justify-content:space-between;align-items:center;gap:12px}
    .qs-topbar h2{margin:0;font-size:1.2rem;letter-spacing:-.03em}
    .btn-sm{padding:8px 14px;font-size:var(--smp-text-sm)}
    .qs-items{display:grid;gap:8px}
    .qs-item{display:grid;grid-template-columns:minmax(0,1fr) 130px minmax(90px,.8fr) 110px 90px 30px;gap:var(--smp-space-2);align-items:center;padding:10px 12px;border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface-soft)}
    .qs-item.head{padding:6px 12px;border-color:transparent;background:transparent}
    .qs-item.head span{color:var(--smp-muted);font-size:var(--smp-text-xs);font-weight:800;text-transform:uppercase}
    .qs-item-name{font-weight:850;font-size:.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .qs-item-qty{display:flex;align-items:center;gap:4px}
    .qs-item-qty button{min-width:44px;min-height:44px;width:30px;height:30px;border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface);color:var(--smp-text);font-weight:900;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-size:var(--smp-text-md)}
    .qs-item-qty button:disabled{opacity:.4}
    .qs-item-qty input{width:52px;text-align:center;border:1px solid var(--smp-border);border-radius:8px;padding:5px;background:var(--smp-surface);color:var(--smp-text);font-weight:850;font-size:.82rem;outline:0}
    .qs-item-qty input:focus{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .qs-item-price{width:100%;border:1px solid var(--smp-border);border-radius:8px;padding:7px 8px;background:var(--smp-surface);color:var(--smp-text);font-weight:850;font-size:.82rem;outline:0;text-align:end}
    .qs-item-price:focus{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .qs-price-field{display:grid;gap:3px;min-width:0}.qs-price-field>small{color:var(--smp-muted);font-size:.65rem;line-height:1.25}.qs-price-error{color:var(--smp-danger)!important}.qs-unit-selector{min-width:0}.qs-service-unit{color:var(--smp-muted);font-size:.8rem;font-weight:700}
    .qs-item-total{font-weight:950;font-size:var(--smp-text-base);text-align:end;color:var(--smp-success)}
    .qs-item-remove{background:none;border:0;color:var(--smp-muted);cursor:pointer;padding:var(--smp-space-1);border-radius:6px;display:grid;place-items:center}
    .qs-item-remove:hover{color:var(--smp-danger);background:var(--smp-danger-soft)}
    .qs-summary{border-top:2px solid var(--smp-border);padding-top:12px}
    .qs-total-line{display:flex;justify-content:space-between;align-items:center}
    .qs-total-line span{color:var(--smp-muted);font-weight:800;font-size:.9rem}
    .qs-total-amount{font-size:1.4rem;font-weight:950;letter-spacing:-.03em}
    .qs-pay-section{border:1px solid var(--smp-border);border-radius:16px;padding:var(--smp-space-4);background:var(--smp-surface);display:grid;gap:10px}
    .qs-pay-row{display:grid;grid-template-columns:1fr auto;gap:var(--smp-space-3);align-items:end}
    .qs-pay-row label{display:grid;gap:4px}
    .qs-pay-row label span{color:var(--smp-muted);font-size:var(--smp-text-sm);font-weight:800}
    .qs-pay-row input{border:1px solid var(--smp-border);border-radius:13px;padding:10px 12px;background:var(--smp-surface-soft);color:var(--smp-text);font-weight:850;font-size:var(--smp-text-md);outline:0}
    .qs-pay-row input:focus{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .qs-change{display:flex;justify-content:space-between;align-items:center;padding:var(--smp-space-2) var(--smp-space-3);border-radius:10px;background:var(--smp-success-soft);color:var(--smp-success)}
    .qs-change strong{font-size:1.1rem}
    .qs-success{text-align:center;padding:var(--smp-space-7) var(--smp-space-4);border:2px solid var(--smp-success);border-radius:20px;background:var(--smp-success-soft)}
    .qs-success-icon{width:54px;height:54px;border-radius:50%;background:var(--smp-success);color:#fff;font-size:var(--smp-text-2xl);font-weight:950;display:grid;place-items:center;margin:0 auto 10px}
    .qs-success h3{margin:0 0 6px;font-size:var(--smp-text-lg)}
    .qs-ref{color:var(--smp-muted);font-size:.82rem}
    .qs-success-total{font-size:1.5rem;font-weight:950;margin:8px 0 16px}
    .qs-success-buttons{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
    .qs-pending{display:grid;gap:10px;padding:16px;border-inline-start:4px solid var(--smp-warning);background:var(--smp-warning-soft);border-radius:8px}
    .qs-pending h3,.qs-pending p{margin:0}
    .qs-pending p{color:var(--smp-muted);line-height:1.5}
    .qs-pending strong{font-size:var(--smp-text-lg)}
    .qs-services{display:grid;gap:8px;padding:8px 0}
    .qs-services-label{color:var(--smp-muted);font-weight:800;font-size:var(--smp-text-xs);text-transform:uppercase;letter-spacing:.04em}
    .qs-services-btns{display:flex;gap:8px;flex-wrap:wrap}
    .qs-service-btn{display:flex;align-items:center;gap:6px;padding:8px 14px;border:2px solid var(--smp-border);border-radius:999px;background:var(--smp-surface);color:var(--smp-text);font-weight:800;font-size:.82rem;cursor:pointer;transition:all .15s}
    .qs-service-btn:hover{border-color:var(--smp-primary);background:var(--smp-primary-soft);color:var(--smp-primary)}
    .qs-service-form{display:grid;gap:var(--smp-space-3);padding:var(--smp-space-4)}
    .qs-service-form-head{display:flex;justify-content:space-between;align-items:center}
    .qs-service-form-head strong{font-size:1rem}
    .qs-service-close{background:none;border:0;color:var(--smp-muted);cursor:pointer;padding:4px;border-radius:6px;display:grid;place-items:center}
    .qs-service-close:hover{color:var(--smp-danger);background:var(--smp-danger-soft)}
    .qs-item-badge{display:inline-block;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:.65rem;font-weight:900;padding:2px 6px;border-radius:4px;margin-inline-end:4px;text-transform:uppercase;vertical-align:middle}
    .qs-success-mini{display:flex;justify-content:space-between;align-items:center;gap:10px}
    .session-guard{display:flex;align-items:center;gap:12px;padding:var(--smp-space-3) var(--smp-space-4);border:1px solid var(--smp-warning);border-radius:14px;background:var(--smp-warning-soft);font-weight:800;font-size:.9rem}
    .session-guard svg{flex-shrink:0;color:var(--smp-warning)}
    .session-guard span{flex:1}
    .session-guard a{white-space:nowrap}
    @media(max-width:640px){.qs-item.head{display:none}.qs-item:not(.head){grid-template-columns:minmax(0,1fr) minmax(0,1fr) 34px}.qs-item-name{grid-column:1/-1}.qs-item-qty{grid-column:1}.qs-unit-selector,.qs-service-unit{grid-column:2}.qs-price-field{grid-column:1}.qs-item-total{grid-column:2}.qs-item-remove{grid-column:3;grid-row:3}.qs-item-qty button{min-width:30px;width:30px}.qs-item-qty input{width:42px}}
  `],
})
export class QuickSalePage implements OnInit, OnDestroy {
  readonly facade = inject(InvoiceFacade);
  private readonly userContext = inject(UserContextService);
  private readonly auth = inject(AuthSessionService);
  private readonly translate = inject(TranslateService);

  @ViewChild('productSearch') private readonly productSearch?: ProductSelectorComponent;
  @ViewChild('svcPriceInput') private readonly svcPriceInput?: ElementRef<HTMLInputElement>;

  readonly trackByIndex = (i: number) => i;

  readonly noOpenSession = computed(() => {
    const cash = this.userContext.context().cash;
    const policy = getInvoiceActionPolicy({
      role: this.auth.role(), status: 'EN_ATTENTE',
      sessionOpen: cash.status === 'OUVERTE', currentSessionId: cash.sessionId,
    });
    return this.auth.role() === 'AGENT' && policy.validationBlockedReason === 'SESSION_REQUIRED';
  });

  isAdmin(): boolean {
    return this.auth.role() === 'ADMIN';
  }

  readonly serviceDialogVisible = signal(false);
  private formServiceType = '';
  formPrice = 0;

  readonly formServiceLabel = computed(() => {
    const svc = this.facade.serviceDefinitions().find(s => s.type === this.formServiceType);
    return svc?.labelKey ?? '';
  });

  readonly changeAmount = computed(() => {
    const total = this.facade.totalTTC();
    if (total == null) return 0;
    if (total instanceof MoneyDecimal) {
      const change = MoneyDecimal.fromNumber(this.facade.receivedAmount).subtract(total);
      return change.isPositive() ? change : MoneyDecimal.ZERO;
    }
    return Math.max(0, this.facade.receivedAmount - total);
  });

  hasChange(): boolean {
    const amount = this.changeAmount();
    return amount instanceof MoneyDecimal ? amount.isPositive() : amount > 0;
  }

  ngOnInit(): void {
    this.facade.mode.set('QUICK');
    this.facade.paymentMode = 'ESPECES';
    this.facade.init();
    setTimeout(() => this.productSearch?.focusInput(), 100);
  }

  ngOnDestroy(): void {
    this.facade.mode.set('FULL');
    this.facade.newSale();
  }

  onProductSelected(product: ProductSummary): void {
    this.facade.addProductLine(product);
    setTimeout(() => this.productSearch?.focusInput(), 50);
  }

  openServiceDialog(svc: { type: string; config: { defaultUnitPrice?: number } }): void {
    this.formServiceType = svc.type;
    this.formPrice = svc.config.defaultUnitPrice ?? 0;
    this.serviceDialogVisible.set(true);
    setTimeout(() => this.svcPriceInput?.nativeElement?.focus(), 50);
  }

  closeServiceDialog(): void {
    this.serviceDialogVisible.set(false);
    this.formServiceType = '';
  }

  confirmService(): void {
    if (this.formPrice < 0) return;
    this.facade.addServiceLine(this.formServiceType as any, this.formPrice);
    this.closeServiceDialog();
  }

  updateQuantity(index: number, value: number): void {
    const num = Number(value);
    if (Number.isNaN(num) || num <= 0) return;
    this.facade.lines.update(lines => lines.map((l, i) => i === index ? { ...l, quantity: num } : l));
  }

  updatePrice(index: number, value: number): void {
    const num = Number(value);
    if (Number.isNaN(num) || num < 0) return;
    this.facade.lines.update(lines => lines.map((l, i) => i === index ? { ...l, unitPrice: num } : l));
  }

  allowedInvoiceUnits(line: import('../models/invoice.model').InvoiceLineDraft): string[] {
    return resolveAllowedInvoiceUnits(line);
  }

  unitLocked(line: import('../models/invoice.model').InvoiceLineDraft): boolean {
    return line.productContext?.unitRules?.lockedUnit === true;
  }

  unitIsNotAllowed(line: import('../models/invoice.model').InvoiceLineDraft): boolean {
    return !!line.productId && !isInvoiceUnitAllowed(line, line.unit);
  }

  translatedUnitLabels(line: import('../models/invoice.model').InvoiceLineDraft): Record<string, string> {
    return Object.fromEntries(this.allowedInvoiceUnits(line).map((unit) => [unit, this.invoiceUnitLabel(line, unit)]));
  }

  invoiceUnitLabel(line: import('../models/invoice.model').InvoiceLineDraft, unit: string): string {
    const custom = line.unitLabelsByCode?.[toBackendUnit(unit)] ?? line.unitLabelsByCode?.[toUiUnit(unit)];
    const key = `invoices.business_item.unit_labels.${toUiUnit(unit).toLowerCase()}`;
    const translated = this.translate.instant(key);
    const generic = unitLabel(unit);
    if (custom && custom.trim().toLowerCase() !== generic.trim().toLowerCase()) return custom;
    return translated === key ? (custom ?? generic) : translated;
  }

  onUnitSelected(index: number, unit: string): void {
    const line = this.facade.lines()[index];
    if (!line || !isInvoiceUnitAllowed(line, unit)) return;
    this.facade.lines.update((lines) => lines.map((item, i) => i === index ? { ...item, unit } : item));
    this.facade.onLineUnitChanged(index);
  }

  incrementQty(index: number): void {
    this.facade.lines.update(lines => lines.map((l, i) => i === index ? { ...l, quantity: l.quantity + 1 } : l));
  }

  decrementQty(index: number): void {
    const current = this.facade.lines()[index]?.quantity;
    if (!current || current <= 1) return;
    this.facade.lines.update(lines => lines.map((l, i) => i === index ? { ...l, quantity: l.quantity - 1 } : l));
  }

  canPay(): boolean {
    const cash = this.userContext.context().cash;
    const hasWorkflowPermission = this.auth.role() !== 'AGENT' || getInvoiceActionPolicy({
      role: this.auth.role(), status: 'VALIDEE', sessionOpen: cash.status === 'OUVERTE',
      invoiceSessionId: cash.sessionId, currentSessionId: cash.sessionId,
    }).canPay;
    const total = this.facade.totalTTC();
    const paymentCoversTotal = total instanceof MoneyDecimal
      ? total.isPositive() && MoneyDecimal.fromNumber(this.facade.receivedAmount).gte(total)
      : total != null && total > 0 && this.facade.receivedAmount >= total;
    return this.facade.lines().length > 0
      && paymentCoversTotal
      && !this.facade.saving()
      && hasWorkflowPermission;
  }

  canCreatePendingInvoice(): boolean {
    return this.auth.role() === 'AGENT' && this.noOpenSession() && this.facade.canCreatePendingInvoice();
  }

  pay(): void {
    if (!this.canPay() || this.facade.saving()) return;
    this.facade.validatePayment();
  }

  reset(): void {
    this.facade.newSale();
    this.facade.mode.set('QUICK');
    this.facade.paymentMode = 'ESPECES';
    setTimeout(() => this.productSearch?.focusInput(), 100);
  }

  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.facade.lines().length > 0 && !this.facade.createdInvoice()) {
      event.returnValue = '';
    }
  }
}
