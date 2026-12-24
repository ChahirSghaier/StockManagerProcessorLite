import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '../../../../../core/services/auth-session.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { focusFirstError } from '../../../../../shared/forms/focus-first-error';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../../shared/ui/page-header.component';
import { SmpFieldComponent } from '../../../../../shared/ui/smp-field.component';
import { TransferStore } from '../../../stores/transfer.store';
import { ProductSelectorComponent } from '../../../../../shared/business-selectors/product-selector/product-selector.component';
import { AppLocationFieldComponent } from '../../../../../shared/ui/app-location-field.component';
import { UnitSelectorComponent } from '../../../../../shared/business-selectors/unit-selector/unit-selector.component';
import { AppFormActionsComponent } from '../../../../../shared/ui/app-form-actions.component';
import { AppValidationSummaryComponent } from '../../../../../shared/ui/app-validation-summary.component';
import { ConfirmModalComponent } from '../../../../../shared/ui/confirm-modal.component';
import { ProductSummary, toBackendUnit } from '../../../../products/models/product.model';
import { CanonicalFormError, mapBackendError } from '../../../../../shared/forms/form-error.mapper';

@Component({
  selector: 'app-transfer-create-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SmpFieldComponent,
    ProductSelectorComponent, AppLocationFieldComponent, UnitSelectorComponent,
    AppFormActionsComponent, AppValidationSummaryComponent,
    ConfirmModalComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.transfers.create.eyebrow' | translate"
      [title]="'stock.transfers.create.title' | translate"
      [description]="'stock.transfers.create.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/transfers/list">
        {{ 'common.back' | translate }}
      </a>
    </app-page-header>

    <app-error-state *ngIf="store.actionError() as msg" [title]="'common.error' | translate" [description]="msg" />

    <section class="create-form smp-card">
      <app-validation-summary [errors]="globalErrors()" />

      <div class="form-grid">
        <app-location-field
          [label]="'stock.transfers.create.source' | translate"
          [required]="true"
          [error]="fieldErrors()['source'] || null"
          [selectedCode]="sourceLocation()"
          [placeholder]="'stock.transfers.create.select_source' | translate"
          (selectedCodeChange)="sourceLocation.set($event)">
        </app-location-field>
        <app-location-field
          [label]="'stock.transfers.create.dest' | translate"
          [required]="true"
          [error]="fieldErrors()['dest'] || null"
          [selectedCode]="destLocation()"
          [excludeCodes]="sourceLocation() ? [sourceLocation()] : []"
          [placeholder]="'stock.transfers.create.select_dest' | translate"
          (selectedCodeChange)="destLocation.set($event)">
        </app-location-field>
      </div>

      <div class="lines-section">
        <h4>{{ 'stock.transfers.create.lines_title' | translate }}</h4>
        <div class="line-row head">
          <span>{{ 'stock.transfers.create.col_product' | translate }}</span>
          <span>{{ 'stock.transfers.create.col_unit' | translate }}</span>
          <span>{{ 'stock.transfers.create.col_qty' | translate }}</span>
          <span></span>
        </div>
        <div class="line-row" *ngFor="let line of lines(); let i = index; trackBy: trackByIndex">
          <app-product-selector
            [embedded]="true"
            [noHeader]="true"
            [placeholder]="'products.business_search.placeholder' | translate"
            [inputName]="'prod_' + i"
            (productSelected)="onProductSelected(i, $event)"
          />
          <app-unit-selector
            [product]="line.product"
            [selectedUnit]="line.unit"
            [placeholder]="'stock.transfers.create.unit_placeholder' | translate"
            (selectedUnitChange)="onUnitChange(i, $event)">
          </app-unit-selector>
          <input type="number" min="0.001" step="0.001" [(ngModel)]="line.quantity" [name]="'qty_' + i" [id]="'qty_' + i" placeholder="1"
            [attr.aria-label]="'stock.transfers.create.col_qty' | translate" />
          <button type="button" class="remove-btn" (click)="removeLine(i)" [disabled]="lines().length <= 1"
            [attr.aria-label]="'stock.transfers.create.remove_line' | translate">×</button>
        </div>
        <button type="button" class="smp-action-secondary sm" (click)="addLine()">{{ 'stock.transfers.create.add_line' | translate }}</button>
      </div>

      <app-form-actions
        [cancelLabel]="'common.cancel' | translate"
        [submitLabel]="'stock.transfers.create.submit' | translate"
        [disabled]="!isValid() || store.saving()"
        [loading]="store.saving()"
        (cancel)="onCancel()">
      </app-form-actions>
    </section>

    <app-confirm-modal
      [isOpen]="showConfirm()"
      [title]="'stock.transfers.create.confirm_title' | translate"
      [message]="'stock.transfers.create.confirm_msg' | translate"
      tone="primary"
      [confirmLabel]="'common.confirm' | translate"
      [cancelLabel]="'common.cancel' | translate"
      [processing]="store.saving()"
      (confirm)="confirmSubmit()"
      (cancel)="showConfirm.set(false)"
    />
  `,
  styleUrls: ['../../shared/line-item-shared.css'],
  styles: [`
    :host { --smp-line-row-columns: 1fr 90px 100px 30px; }
  `],
})
export class TransferCreatePage implements OnInit {
  protected readonly store = inject(TransferStore);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  readonly session = inject(AuthSessionService);

  readonly sourceLocation = signal('');
  readonly destLocation = signal('');
  readonly lines = signal<Array<{ productId: string; unit: string; quantity: number; product: ProductSummary | null }>>([
    { productId: '', unit: 'PIECE', quantity: 1, product: null },
  ]);

  readonly backendError = signal<CanonicalFormError | null>(null);
  readonly showConfirm = signal(false);

  readonly globalErrors = computed(() => {
    const errors: string[] = [];
    const be = this.backendError();
    if (be && !be.field) {
      errors.push(this.translate.instant(be.messageKey));
    }
    const src = this.sourceLocation();
    const dest = this.destLocation();
    if (src && dest && src === dest) {
      errors.push(this.translate.instant('stock.transfer.same_location'));
    }
    return errors;
  });

  readonly fieldErrors = computed(() => {
    const errors: Record<string, string> = {};
    if (!this.sourceLocation()) {
      errors['source'] = this.translate.instant('stock.transfers.create.source_required');
    }
    if (!this.destLocation()) {
      errors['dest'] = this.translate.instant('stock.transfers.create.dest_required');
    }
    const be = this.backendError();
    if (be?.field) {
      errors[be.field] = this.translate.instant(be.messageKey);
    }
    return errors;
  });

  readonly validationMessage = computed(() => {
    const source = this.sourceLocation().trim();
    const dest = this.destLocation().trim();
    if (source && dest && source === dest) {
      return this.translate.instant('stock.transfer.same_location');
    }
    return '';
  });

  constructor() {
    effect(() => {
      const source = this.sourceLocation();
      if (source && this.destLocation() === source) {
        this.destLocation.set('');
      }
    });
  }

  ngOnInit(): void {
    this.store.loadLocations();
  }

  addLine(): void {
    this.lines.update(list => [...list, { productId: '', unit: 'PIECE', quantity: 1, product: null }]);
  }

  removeLine(index: number): void {
    this.lines.update(list => list.filter((_, i) => i !== index));
  }

  onProductSelected(index: number, product: ProductSummary): void {
    this.lines.update(list => list.map((l, i) => i === index ? { ...l, productId: product.id, product, unit: '' } : l));
  }

  onUnitChange(index: number, unit: string): void {
    this.lines.update(list => list.map((l, i) => i === index ? { ...l, unit } : l));
  }

  onCancel(): void {
    void this.router.navigate(['/app/stock/transfers/list']);
  }

  isValid(): boolean {
    return this.sourceLocation().trim().length > 0
      && this.destLocation().trim().length > 0
      && this.sourceLocation() !== this.destLocation()
      && this.lines().length > 0
      && this.lines().every(l => l.productId.trim().length > 0 && l.quantity > 0 && l.unit.trim().length > 0);
  }

  submit(): void {
    if (!this.isValid() || this.store.saving()) {
      focusFirstError();
      return;
    }
    this.showConfirm.set(true);
  }

  confirmSubmit(): void {
    this.showConfirm.set(false);
    this.backendError.set(null);
    const createdBy = this.session.user()?.fullName || this.session.user()?.id || '';
    this.store.createTransfer({
      sourceLocation: this.sourceLocation().trim(),
      destinationLocation: this.destLocation().trim(),
      createdBy,
      lines: this.lines().map(l => ({
        productId: l.productId.trim(),
        unit: toBackendUnit(l.unit),
        quantity: Number(l.quantity),
      })),
    }).subscribe({
      next: (result) => {
        if (result) {
          this.router.navigate(['/app/stock/transfers', result.transferId]);
        }
      },
      error: (err: unknown) => {
        this.backendError.set(mapBackendError(err, 'stock.transfers.create.submit_error'));
        const msg = this.backendError()
          ? this.translate.instant(this.backendError()!.messageKey)
          : this.translate.instant('stock.transfers.create.submit_error');
        this.toast.error(msg);
        focusFirstError();
      },
    });
  }

  readonly trackByIndex = (_i: number) => _i;
}
