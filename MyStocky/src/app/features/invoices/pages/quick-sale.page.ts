import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { ProductSelectorComponent } from '../../../shared/business-selectors/product-selector/product-selector.component';
import { UnitSelectorComponent } from '../../../shared/business-selectors/unit-selector/unit-selector.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { NumericPadComponent } from '../../../shared/ui/numeric-pad.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { ProductSummary, toBackendUnit, toUiUnit, unitLabel } from '../../products/models/product.model';
import { SessionContextBannerComponent } from '../components/session-context-banner.component';
import { getInvoiceActionPolicy } from '../domain/invoice-action-policy';
import { InvoiceLineDraft } from '../models/invoice.model';
import { InvoiceFacade } from '../services/domain/invoice-facade.service';
import {
  allowedInvoiceUnits as resolveAllowedInvoiceUnits,
  isInvoiceUnitAllowed,
} from '../utils/invoice-unit-policy.util';

type PadTarget = 'RECEIVED' | 'QTY';

@Component({
  selector: 'app-quick-sale-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    ProductSelectorComponent,
    SmpButtonComponent,
    SmpFieldComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    UnitSelectorComponent,
    SessionContextBannerComponent,
    NumericPadComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
  template: `
    <div class="qs-workstation">
      <!-- LEFT: Search, Services, Cart -->
      <div class="qs-main">
        <header class="qs-topbar smp-card">
          <div class="qs-title-group">
            <h2>{{ 'invoices.quick_sale.title' | translate }}</h2>
            <div class="qs-shortcuts" aria-hidden="true">
              <span class="kbd-hint"><kbd>F2</kbd> {{ 'invoices.quick_sale.shortcut_search' | translate }}</span>
              <span class="kbd-hint"><kbd>F8</kbd> {{ 'invoices.quick_sale.shortcut_pay' | translate }}</span>
              <span class="kbd-hint"><kbd>Esc</kbd> {{ 'invoices.quick_sale.shortcut_close' | translate }}</span>
            </div>
          </div>
          <a smpButton variant="secondary" size="sm" routerLink="/app/invoices/sale">
            {{ 'invoices.quick_sale.full_sale' | translate }}
          </a>
        </header>

        <app-session-context-banner />

        <div class="session-guard" *ngIf="noOpenSession()" role="alert" aria-live="assertive">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          <span>{{ 'invoices.sale_page.session_guard_message' | translate }}</span>
          <a smpButton variant="primary" size="sm" routerLink="/app/pos-management/daily-session">
            {{ 'invoices.sale_page.session_guard_action' | translate }}
          </a>
        </div>

        <section class="qs-search-card smp-card">
          <app-product-selector
            #productSearch
            [embedded]="true"
            [noHeader]="true"
            [placeholder]="'invoices.quick_sale.search_placeholder' | translate"
            inputName="quickProductSearch"
            (productSelected)="onProductSelected($event)"
          />
          <div class="qs-services" *ngIf="!serviceDialogVisible() && facade.serviceDefinitions().length">
            <span class="qs-services-label">{{ 'invoices.quick_sale.add_service' | translate }}</span>
            <div class="qs-services-grid">
              <button
                class="qs-service-card"
                *ngFor="let svc of facade.serviceDefinitions(); trackBy: trackByIndex"
                type="button"
                (click)="openServiceDialog(svc)"
              >
                <span class="qs-service-name">{{ svc.labelKey | translate }}</span>
                <strong class="qs-service-price">{{ facade.currencySvc.format(svc.config.defaultUnitPrice) }}</strong>
              </button>
            </div>
          </div>
        </section>

        <section class="qs-service-form smp-card" *ngIf="serviceDialogVisible()">
          <div class="qs-service-form-head">
            <strong>{{ formServiceLabel() | translate }}</strong>
            <button
              type="button"
              smpButton
              variant="icon"
              size="sm"
              (click)="closeServiceDialog()"
              [attr.aria-label]="'common.close' | translate"
            >
              ×
            </button>
          </div>
          <app-smp-field [label]="'invoices.quick_sale.service_price_label' | translate" [required]="true">
            <input #svcPriceInput type="number" min="0" step="0.001" [(ngModel)]="formPrice" name="svcPrice" (keydown.enter)="confirmService()" />
          </app-smp-field>
          <div class="qs-service-actions">
            <button smpButton variant="secondary" size="sm" type="button" (click)="closeServiceDialog()">{{ 'common.cancel' | translate }}</button>
            <button smpButton variant="primary" size="sm" type="button" [disabled]="formPrice < 0" (click)="confirmService()">{{ 'common.add' | translate }}</button>
          </div>
        </section>

        <!-- Cart -->
        <section class="qs-cart-card smp-card">
          <header class="qs-cart-head">
            <h3>{{ 'invoices.quick_sale.cart_title' | translate }}</h3>
            <span class="qs-cart-count">{{ facade.lines().length }} {{ 'invoices.quick_sale.lines_label' | translate }}</span>
          </header>

          <div class="qs-items" *ngIf="facade.lines().length; else emptyCart">
            <div class="qs-item head">
              <span>{{ 'invoices.quick_sale.col_product' | translate }}</span>
              <span>{{ 'invoices.quick_sale.col_qty' | translate }}</span>
              <span>{{ 'invoices.business_item.unit' | translate }}</span>
              <span>{{ 'invoices.business_item.price_label_ttc' | translate }}</span>
              <span class="end">{{ 'invoices.quick_sale.col_total' | translate }}</span>
              <span></span>
            </div>

            <div
              class="qs-item"
              *ngFor="let line of facade.lines(); let i = index; trackBy: trackByIndex"
              [class.is-active]="activeLineIndex() === i"
              (click)="selectActiveLine(i)"
            >
              <div class="qs-item-info">
                <div class="qs-item-name">
                  <span class="qs-item-badge" *ngIf="line.isService">{{ line.serviceType }}</span>
                  <strong>{{ line.designation }}</strong>
                </div>
                <div class="qs-item-meta" *ngIf="!line.isService">
                  <span
                    class="stock-chip"
                    [class.ok]="lineStockState(line) === 'ok'"
                    [class.low]="lineStockState(line) === 'low' || lineStockState(line) === 'zero'"
                  >
                    {{ lineStockLabel(line) }}
                  </span>
                  <span class="conv-chip" *ngIf="lineConversionBadge(line) as conv" dir="ltr">{{ conv }}</span>
                </div>
              </div>

              <div class="qs-item-qty" (click)="$event.stopPropagation()">
                <button type="button" (click)="decrementQty(i)" [disabled]="facade.saving()" [attr.aria-label]="'invoices.business_item.decrement_quantity' | translate">−</button>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  [ngModel]="line.quantity"
                  [name]="'qty' + i"
                  (focus)="selectActiveLine(i, 'QTY')"
                  (ngModelChange)="updateQuantity(i, $event)"
                  [disabled]="facade.saving()"
                />
                <button type="button" (click)="incrementQty(i)" [disabled]="facade.saving()" [attr.aria-label]="'invoices.business_item.increment_quantity' | translate">+</button>
              </div>

              <div class="qs-unit-wrap" (click)="$event.stopPropagation()">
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
                <ng-template #quickServiceUnit>
                  <span class="qs-service-unit">{{ 'invoices.business_item.service_unit' | translate }}</span>
                </ng-template>
              </div>

              <div class="qs-price-field" (click)="$event.stopPropagation()">
                <input
                  type="number"
                  class="qs-item-price"
                  min="0"
                  step="0.001"
                  [ngModel]="line.unitPrice"
                  [name]="'price' + i"
                  (ngModelChange)="updatePrice(i, $event)"
                  [attr.aria-label]="'invoices.business_item.price_label_ttc' | translate"
                  [attr.aria-invalid]="line.unitPriceUnavailable ? 'true' : null"
                  [attr.aria-describedby]="line.unitPriceUnavailable ? 'quick-price-error-' + i : null"
                  [disabled]="facade.saving() || !!line.unitPriceUnavailable"
                />
                <small class="qs-price-error" *ngIf="line.unitPriceUnavailable" [id]="'quick-price-error-' + i" role="alert" aria-live="polite">
                  {{ 'invoices.business_item.unit_price_missing' | translate:{ unit: invoiceUnitLabel(line, line.unit) } }}
                </small>
              </div>

              <span class="qs-item-total">{{ facade.currencySvc.format(facade.lineTotal(line)) }}</span>

              <button
                type="button"
                smpButton
                variant="danger"
                size="sm"
                class="qs-remove-btn"
                (click)="$event.stopPropagation(); removeLine(i)"
                [disabled]="facade.saving()"
                [attr.aria-label]="'invoices.business_item.remove_label' | translate"
              >
                ×
              </button>
            </div>
          </div>

          <ng-template #emptyCart>
            <app-empty-state icon="cart" [title]="'invoices.quick_sale.empty' | translate" [description]="'invoices.quick_sale.search_placeholder' | translate" />
          </ng-template>
        </section>

        <app-error-state *ngIf="facade.error() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="pay()" />

        <ng-container *ngIf="facade.createdInvoice() as invoice">
          <div class="qs-pending smp-card" *ngIf="facade.transactionState() === 'pending'">
            <h3>{{ 'invoices.sale_page.state_pending' | translate }}</h3>
            <p>{{ 'invoices.sale_page.state_pending_desc' | translate }}</p>
            <strong>{{ facade.currencySvc.format(invoice.montantTTC ?? facade.totalTTC()) }}</strong>
            <div class="qs-success-buttons">
              <a smpButton variant="primary" [routerLink]="['/app/invoices/sale', invoice.id]">{{ 'invoices.sale_page.state_view_invoice' | translate }}</a>
              <button smpButton variant="secondary" type="button" (click)="reset()">{{ 'invoices.quick_sale.new_sale_btn' | translate }}</button>
            </div>
          </div>
          <div class="qs-success smp-card" *ngIf="facade.transactionState() === 'paid' || facade.transactionState() === 'partial'">
            <div class="qs-success-icon">&#10003;</div>
            <h3>{{ 'invoices.quick_sale.success_title' | translate }}</h3>
            <p class="qs-ref">{{ invoice.numeroFacture || invoice.id }}</p>
            <p class="qs-success-total">{{ facade.currencySvc.format(facade.totalTTC()) }}</p>
            <div class="qs-success-buttons">
              <button smpButton variant="primary" (click)="reset()">{{ 'invoices.quick_sale.new_sale_btn' | translate }}</button>
              <a smpButton variant="secondary" [routerLink]="['/app/invoices/sale', invoice.id]">{{ 'invoices.quick_sale.view_invoice' | translate }}</a>
            </div>
          </div>
        </ng-container>
      </div>

      <!-- RIGHT: Docked Checkout & Integrated Numeric Pad -->
      <aside class="qs-dock smp-card">
        <div class="dock-total-box">
          <span class="dock-total-label">{{ 'invoices.quick_sale.total' | translate }}</span>
          <strong class="dock-total-amount">{{ facade.currencySvc.format(facade.totalTTC()) }}</strong>
          <small class="dock-items-meta">{{ totalItemCount() }} {{ 'invoices.quick_sale.units_count_label' | translate }}</small>
        </div>

        <ng-container *ngIf="!facade.createdInvoice()">
          <div class="pad-mode-switch" role="tablist" [attr.aria-label]="'shared.numeric_pad_aria' | translate">
            <button
              type="button"
              role="tab"
              [class.active]="padTarget() === 'RECEIVED'"
              [attr.aria-selected]="padTarget() === 'RECEIVED'"
              (click)="padTarget.set('RECEIVED')"
            >
              {{ 'invoices.quick_sale.pad_received' | translate }}
            </button>
            <button
              type="button"
              role="tab"
              [class.active]="padTarget() === 'QTY'"
              [attr.aria-selected]="padTarget() === 'QTY'"
              [disabled]="!activeLine()"
              (click)="padTarget.set('QTY')"
            >
              {{ 'invoices.quick_sale.pad_qty' | translate }}
            </button>
          </div>

          <app-numeric-pad
            [mode]="padTarget() === 'RECEIVED' ? 'MONEY' : 'QUANTITY'"
            [contextLabel]="padContextLabel()"
            [value]="padValue()"
            [unit]="padUnit()"
            [maxFractionDigits]="3"
            [disabled]="facade.saving() || (padTarget() === 'QTY' && !activeLine())"
            (valueChange)="onPadValueChange($event)"
          />

          <div class="quick-cash-row" *ngIf="padTarget() === 'RECEIVED' && !noOpenSession()">
            <button type="button" smpButton variant="outline" size="sm" (click)="setExactReceived()" [disabled]="!hasPositiveTotal()">
              {{ 'invoices.quick_sale.exact_btn' | translate }}
            </button>
            <button type="button" smpButton variant="secondary" size="sm" (click)="addReceivedCash(10)">+10</button>
            <button type="button" smpButton variant="secondary" size="sm" (click)="addReceivedCash(20)">+20</button>
            <button type="button" smpButton variant="secondary" size="sm" (click)="addReceivedCash(50)">+50</button>
          </div>

          <div class="qs-change" *ngIf="hasChange()">
            <span>{{ 'invoices.quick_sale.change' | translate }}</span>
            <strong>{{ facade.currencySvc.format(changeAmount()) }}</strong>
          </div>

          <div class="dock-pay-actions">
            <button
              *ngIf="!noOpenSession()"
              smpButton
              variant="primary"
              size="lg"
              type="button"
              class="pay-cta"
              [loading]="facade.saving()"
              [disabled]="!canPay() || facade.saving()"
              (click)="pay()"
            >
              {{ (isAdmin() ? 'invoices.sale_page.validate_and_pay_admin' : 'invoices.sale_page.validate_and_pay_agent') | translate }}
            </button>
            <button
              *ngIf="canCreatePendingInvoice()"
              smpButton
              variant="primary"
              size="lg"
              type="button"
              class="pay-cta"
              [loading]="facade.saving()"
              [disabled]="facade.saving()"
              (click)="facade.createPendingInvoice()"
            >
              {{ 'invoices.sale_page.create_pending' | translate }}
            </button>
            <button
              *ngIf="facade.lines().length"
              smpButton
              variant="ghost"
              size="sm"
              type="button"
              [disabled]="facade.saving()"
              (click)="reset()"
            >
              {{ 'invoices.quick_sale.clear_cart' | translate }}
            </button>
          </div>
        </ng-container>

        <div class="qs-success-mini" *ngIf="facade.createdInvoice()">
          <span>&#10003; {{ facade.createdInvoice()?.numeroFacture || facade.createdInvoice()?.id }}</span>
          <button smpButton variant="secondary" size="sm" (click)="reset()">{{ 'invoices.quick_sale.new_sale_btn' | translate }}</button>
        </div>
      </aside>
    </div>
  `,
  styles: [`
    .qs-workstation { display: grid; grid-template-columns: minmax(0, 1fr) 368px; gap: 16px; align-items: start; width: 100%; }
    .qs-main { display: grid; gap: 12px; min-width: 0; }
    .qs-topbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 10px; flex-wrap: wrap; }
    .qs-title-group { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
    .qs-topbar h2 { margin: 0; font-size: 1.15rem; letter-spacing: -0.02em; }
    .qs-shortcuts { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .kbd-hint { display: inline-flex; align-items: center; gap: 4px; font-size: 0.72rem; font-weight: 700; color: var(--smp-muted); }
    .kbd-hint kbd { padding: 1px 5px; border-radius: 4px; border: 1px solid var(--smp-border-strong); background: var(--smp-surface-soft); color: var(--smp-text); font-size: 0.68rem; font-weight: 800; font-family: inherit; }

    .session-guard { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border: 1px solid var(--smp-warning); border-radius: 10px; background: var(--smp-warning-soft); font-weight: 750; font-size: 0.86rem; }
    .session-guard svg { flex-shrink: 0; color: var(--smp-warning); }
    .session-guard span { flex: 1; }

    .qs-search-card { padding: 14px 16px; border-radius: 10px; display: grid; gap: 12px; }
    .qs-services { display: grid; gap: 8px; padding-top: 8px; border-top: 1px solid var(--smp-border-soft); }
    .qs-services-label { color: var(--smp-muted); font-weight: 800; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; }
    .qs-services-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
    .qs-service-card { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface-soft); color: var(--smp-text); font-size: 0.8rem; cursor: pointer; text-align: start; transition: border-color 140ms ease, background 140ms ease; }
    .qs-service-card:hover { border-color: var(--smp-primary); background: var(--smp-primary-soft); }
    .qs-service-name { font-weight: 700; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .qs-service-price { color: var(--smp-primary); font-variant-numeric: tabular-nums; white-space: nowrap; }

    .qs-service-form { display: grid; gap: 10px; padding: 14px 16px; border-radius: 10px; }
    .qs-service-form-head { display: flex; justify-content: space-between; align-items: center; }
    .qs-service-actions { display: flex; justify-content: flex-end; gap: 8px; }

    .qs-cart-card { padding: 14px 16px; border-radius: 10px; display: grid; gap: 10px; }
    .qs-cart-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .qs-cart-head h3 { margin: 0; font-size: 0.96rem; font-weight: 850; }
    .qs-cart-count { padding: 2px 8px; border-radius: 6px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); color: var(--smp-muted); font-size: 0.74rem; font-weight: 800; }

    .qs-items { display: grid; gap: 6px; }
    .qs-item { display: grid; grid-template-columns: minmax(0, 1.4fr) 120px minmax(92px, 0.75fr) 104px 96px 34px; gap: 8px; align-items: center; padding: 9px 10px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface); cursor: pointer; transition: border-color 140ms ease, background 140ms ease; }
    .qs-item:hover:not(.head) { background: var(--smp-surface-soft); }
    .qs-item.is-active { border-color: var(--smp-primary); background: color-mix(in srgb, var(--smp-primary-soft) 45%, var(--smp-surface)); box-shadow: inset 3px 0 0 var(--smp-primary); }
    .qs-item.head { padding: 4px 10px; border-color: transparent; background: transparent; cursor: default; }
    .qs-item.head span { color: var(--smp-muted); font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; }
    .qs-item.head .end { text-align: end; }

    .qs-item-info { min-width: 0; display: grid; gap: 3px; }
    .qs-item-name { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .qs-item-name strong { font-size: 0.86rem; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .qs-item-badge { display: inline-flex; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: 0.68rem; font-weight: 800; padding: 1px 5px; border-radius: 4px; text-transform: uppercase; flex-shrink: 0; }
    .qs-item-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .stock-chip { font-size: 0.7rem; font-weight: 750; color: var(--smp-muted); }
    .stock-chip.ok { color: var(--smp-success); }
    .stock-chip.low { color: var(--smp-danger); }
    .conv-chip { padding: 1px 5px; border-radius: 4px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: 0.7rem; font-weight: 800; font-variant-numeric: tabular-nums; }

    .qs-item-qty { display: flex; align-items: center; gap: 3px; }
    .qs-item-qty button { min-width: 30px; min-height: 34px; width: 30px; height: 34px; border: 1px solid var(--smp-border); border-radius: 6px; background: var(--smp-surface); color: var(--smp-text); font-weight: 900; cursor: pointer; font-size: 0.95rem; }
    .qs-item-qty button:hover:not(:disabled) { border-color: var(--smp-primary); color: var(--smp-primary); }
    .qs-item-qty button:disabled { opacity: 0.4; }
    .qs-item-qty input { width: 52px; min-height: 34px; text-align: center; border: 1px solid var(--smp-border); border-radius: 6px; padding: 4px; background: var(--smp-surface); color: var(--smp-text); font-weight: 800; font-size: 0.84rem; outline: 0; }
    .qs-item-qty input:focus { border-color: var(--smp-primary); }

    .qs-unit-wrap { min-width: 0; }
    .qs-unit-selector { min-width: 0; }
    .qs-service-unit { color: var(--smp-muted); font-size: 0.78rem; font-weight: 700; }

    .qs-price-field { display: grid; gap: 2px; min-width: 0; }
    .qs-item-price { width: 100%; min-height: 34px; border: 1px solid var(--smp-border); border-radius: 6px; padding: 5px 7px; background: var(--smp-surface); color: var(--smp-text); font-weight: 800; font-size: 0.84rem; outline: 0; text-align: end; font-variant-numeric: tabular-nums; }
    .qs-item-price:focus { border-color: var(--smp-primary); }
    .qs-price-error { color: var(--smp-danger); font-size: 0.7rem; }

    .qs-item-total { font-weight: 900; font-size: 0.88rem; text-align: end; color: var(--smp-success); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .qs-remove-btn { min-width: 32px; min-height: 32px; width: 32px; height: 32px; padding: 0; font-size: 1.05rem; }

    /* Right Dock */
    .qs-dock { padding: 16px; border-radius: 10px; display: grid; gap: 12px; position: sticky; top: 14px; }
    .dock-total-box { display: grid; gap: 2px; padding: 14px; border-radius: 8px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); text-align: end; }
    .dock-total-label { font-size: 0.74rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--smp-muted); }
    .dock-total-amount { font-size: 1.75rem; font-weight: 900; color: var(--smp-text); font-variant-numeric: tabular-nums; line-height: 1.15; }
    .dock-items-meta { font-size: 0.76rem; font-weight: 700; color: var(--smp-muted); }

    .pad-mode-switch { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 4px; border-radius: 8px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); }
    .pad-mode-switch button { min-height: 34px; border: 0; border-radius: 6px; background: transparent; color: var(--smp-muted); font: inherit; font-size: 0.78rem; font-weight: 800; cursor: pointer; transition: background 140ms ease, color 140ms ease; }
    .pad-mode-switch button.active { background: var(--smp-surface); color: var(--smp-primary); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08); }
    .pad-mode-switch button:disabled { opacity: 0.45; cursor: not-allowed; }

    .quick-cash-row { display: grid; grid-template-columns: 1.3fr repeat(3, 1fr); gap: 6px; }
    .qs-change { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; border-radius: 8px; background: var(--smp-success-soft); color: var(--smp-success); font-size: 0.86rem; font-weight: 800; }
    .qs-change strong { font-size: 1.15rem; font-variant-numeric: tabular-nums; }
    .dock-pay-actions { display: grid; gap: 8px; }
    .pay-cta { width: 100%; }

    .qs-success { text-align: center; padding: 24px 16px; border: 2px solid var(--smp-success); border-radius: 10px; background: var(--smp-success-soft); }
    .qs-success-icon { width: 48px; height: 48px; border-radius: 50%; background: var(--smp-success); color: #fff; font-size: 1.4rem; font-weight: 900; display: grid; place-items: center; margin: 0 auto 8px; }
    .qs-success h3 { margin: 0 0 4px; font-size: 1.1rem; }
    .qs-ref { color: var(--smp-muted); font-size: 0.82rem; margin: 0; }
    .qs-success-total { font-size: 1.4rem; font-weight: 900; margin: 8px 0 14px; }
    .qs-success-buttons { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
    .qs-pending { display: grid; gap: 10px; padding: 16px; border-inline-start: 4px solid var(--smp-warning); background: var(--smp-warning-soft); border-radius: 10px; }
    .qs-pending h3, .qs-pending p { margin: 0; }
    .qs-success-mini { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-weight: 800; color: var(--smp-success); }

    :host-context(html[dir="rtl"]) .qs-item.is-active { box-shadow: inset -3px 0 0 var(--smp-primary); }

    @media (max-width: 1120px) {
      .qs-workstation { grid-template-columns: 1fr; }
      .qs-dock { position: static; }
    }
    @media (max-width: 720px) {
      .qs-item.head { display: none; }
      .qs-item:not(.head) { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 34px; }
      .qs-item-info { grid-column: 1 / -1; }
      .qs-item-qty { grid-column: 1; }
      .qs-unit-wrap { grid-column: 2; }
      .qs-price-field { grid-column: 1; }
      .qs-item-total { grid-column: 2; }
      .qs-remove-btn { grid-column: 3; grid-row: 3; }
    }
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

  readonly activeLineIndex = signal<number | null>(null);
  readonly padTarget = signal<PadTarget>('RECEIVED');

  readonly activeLine = computed<InvoiceLineDraft | null>(() => {
    const idx = this.activeLineIndex();
    if (idx === null) return null;
    return this.facade.lines()[idx] ?? null;
  });

  readonly totalItemCount = computed(() =>
    this.facade.lines().reduce((sum, l) => sum + Number(l.quantity || 0), 0),
  );

  readonly noOpenSession = computed(() => {
    const cash = this.userContext.context().cash;
    const policy = getInvoiceActionPolicy({
      role: this.auth.role(),
      status: 'EN_ATTENTE',
      sessionOpen: cash.status === 'OUVERTE',
      currentSessionId: cash.sessionId,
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
    const svc = this.facade.serviceDefinitions().find((s) => s.type === this.formServiceType);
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

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'F2') {
      event.preventDefault();
      this.productSearch?.focusInput();
      return;
    }
    if (event.key === 'F8' && this.canPay() && !this.facade.createdInvoice()) {
      event.preventDefault();
      this.pay();
      return;
    }
    if (event.key === 'Escape' && this.serviceDialogVisible()) {
      event.preventDefault();
      this.closeServiceDialog();
    }
  }

  hasChange(): boolean {
    const amount = this.changeAmount();
    return amount instanceof MoneyDecimal ? amount.isPositive() : amount > 0;
  }

  hasPositiveTotal(): boolean {
    const total = this.facade.totalTTC();
    return total instanceof MoneyDecimal ? total.isPositive() : total != null && total > 0;
  }

  padContextLabel(): string {
    if (this.padTarget() === 'QTY') {
      return this.activeLine()?.designation || this.translate.instant('invoices.quick_sale.pad_qty');
    }
    return this.translate.instant('invoices.quick_sale.received_label');
  }

  padValue(): number {
    if (this.padTarget() === 'QTY') {
      return Number(this.activeLine()?.quantity ?? 0);
    }
    return Number(this.facade.receivedAmount || 0);
  }

  padUnit(): string {
    if (this.padTarget() === 'QTY') {
      const line = this.activeLine();
      return line ? this.invoiceUnitLabel(line, line.unit) : '';
    }
    return '';
  }

  onPadValueChange(value: number): void {
    if (this.padTarget() === 'QTY') {
      const idx = this.activeLineIndex();
      if (idx !== null && value > 0) {
        this.updateQuantity(idx, value);
      }
      return;
    }
    this.facade.receivedAmount = Number.isFinite(value) && value >= 0 ? value : 0;
  }

  setExactReceived(): void {
    const total = this.facade.totalTTC();
    if (total == null) return;
    this.facade.receivedAmount = total instanceof MoneyDecimal ? Number(total.toString()) : Number(total);
    this.padTarget.set('RECEIVED');
  }

  addReceivedCash(amount: number): void {
    this.facade.receivedAmount = Math.max(0, Math.round(((this.facade.receivedAmount || 0) + amount) * 1000) / 1000);
    this.padTarget.set('RECEIVED');
  }

  selectActiveLine(index: number, switchTo?: PadTarget): void {
    this.activeLineIndex.set(index);
    if (switchTo) this.padTarget.set(switchTo);
  }

  lineConversionBadge(line: InvoiceLineDraft): string | null {
    if (!line.baseUnit || !line.unit || toBackendUnit(line.unit) === toBackendUnit(line.baseUnit)) return null;
    const factor = line.factorToBaseByUnit?.[toBackendUnit(line.unit)];
    if (factor == null || !Number.isFinite(factor) || factor <= 1) return null;
    return `×${Number.isInteger(factor) ? factor : factor.toFixed(2)} ${this.invoiceUnitLabel(line, line.baseUnit)}`;
  }

  lineStockState(line: InvoiceLineDraft): 'ok' | 'low' | 'zero' | 'unknown' {
    if (!line.productId || line.stockLoading || line.stockError) return 'unknown';
    const locations = Object.entries(line.stockByUnit ?? {})
      .find(([u]) => toBackendUnit(u) === toBackendUnit(line.unit))?.[1] ?? [];
    if (locations.length) {
      const total = locations.reduce((s, loc) => s + Number(loc.quantity || 0), 0);
      if (total <= 0) return 'zero';
      return total < Number(line.quantity || 0) ? 'low' : 'ok';
    }
    if (line.baseStockAtLocation != null) {
      if (line.baseStockAtLocation <= 0) return 'zero';
      const factor = line.factorToBaseByUnit?.[toBackendUnit(line.unit)] ?? 1;
      return line.quantity * factor > line.baseStockAtLocation ? 'low' : 'ok';
    }
    return 'unknown';
  }

  lineStockLabel(line: InvoiceLineDraft): string {
    if (line.stockLoading) return this.translate.instant('invoices.business_item.stock_loading');
    if (line.stockError) return this.translate.instant('invoices.business_item.stock_unavailable');
    const locations = Object.entries(line.stockByUnit ?? {})
      .find(([u]) => toBackendUnit(u) === toBackendUnit(line.unit))?.[1] ?? [];
    if (locations.length) {
      const total = locations.reduce((s, loc) => s + Number(loc.quantity || 0), 0);
      return this.translate.instant('invoices.business_item.stock_quantity', { qty: total });
    }
    if (line.stockAvailabilitySummary) return line.stockAvailabilitySummary;
    return this.translate.instant('invoices.business_item.stock_unknown');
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
    const lastIdx = this.facade.lines().length - 1;
    if (lastIdx >= 0) this.activeLineIndex.set(lastIdx);
    setTimeout(() => this.productSearch?.focusInput(), 50);
  }

  removeLine(index: number): void {
    this.facade.removeLine(index);
    const len = this.facade.lines().length;
    if (len === 0) {
      this.activeLineIndex.set(null);
      this.padTarget.set('RECEIVED');
    } else if ((this.activeLineIndex() ?? 0) >= len) {
      this.activeLineIndex.set(len - 1);
    }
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
    this.activeLineIndex.set(this.facade.lines().length - 1);
    this.closeServiceDialog();
  }

  updateQuantity(index: number, value: number): void {
    const num = Number(value);
    if (Number.isNaN(num) || num <= 0) return;
    this.facade.lines.update((lines) => lines.map((l, i) => (i === index ? { ...l, quantity: num } : l)));
  }

  updatePrice(index: number, value: number): void {
    const num = Number(value);
    if (Number.isNaN(num) || num < 0) return;
    this.facade.lines.update((lines) => lines.map((l, i) => (i === index ? { ...l, unitPrice: num } : l)));
  }

  allowedInvoiceUnits(line: InvoiceLineDraft): string[] {
    return resolveAllowedInvoiceUnits(line);
  }

  unitLocked(line: InvoiceLineDraft): boolean {
    return line.productContext?.unitRules?.lockedUnit === true;
  }

  unitIsNotAllowed(line: InvoiceLineDraft): boolean {
    return !!line.productId && !isInvoiceUnitAllowed(line, line.unit);
  }

  translatedUnitLabels(line: InvoiceLineDraft): Record<string, string> {
    return Object.fromEntries(this.allowedInvoiceUnits(line).map((unit) => [unit, this.invoiceUnitLabel(line, unit)]));
  }

  invoiceUnitLabel(line: InvoiceLineDraft, unit: string): string {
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
    this.facade.lines.update((lines) => lines.map((item, i) => (i === index ? { ...item, unit } : item)));
    this.facade.onLineUnitChanged(index);
  }

  incrementQty(index: number): void {
    this.facade.lines.update((lines) => lines.map((l, i) => (i === index ? { ...l, quantity: l.quantity + 1 } : l)));
  }

  decrementQty(index: number): void {
    const current = this.facade.lines()[index]?.quantity;
    if (!current || current <= 1) return;
    this.facade.lines.update((lines) => lines.map((l, i) => (i === index ? { ...l, quantity: l.quantity - 1 } : l)));
  }

  canPay(): boolean {
    const cash = this.userContext.context().cash;
    const hasWorkflowPermission = this.auth.role() !== 'AGENT' || getInvoiceActionPolicy({
      role: this.auth.role(),
      status: 'VALIDEE',
      sessionOpen: cash.status === 'OUVERTE',
      invoiceSessionId: cash.sessionId,
      currentSessionId: cash.sessionId,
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
    this.activeLineIndex.set(null);
    this.padTarget.set('RECEIVED');
    setTimeout(() => this.productSearch?.focusInput(), 100);
  }

  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.facade.lines().length > 0 && !this.facade.createdInvoice()) {
      event.returnValue = '';
    }
  }
}
