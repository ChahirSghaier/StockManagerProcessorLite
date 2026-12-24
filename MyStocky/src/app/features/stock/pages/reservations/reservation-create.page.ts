import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SmpFieldComponent } from '../../../../shared/ui/smp-field.component';
import { InventoryReservationStore } from '../../stores/inventory-reservation.store';
import { ProductSelectorComponent } from '../../../../shared/business-selectors/product-selector/product-selector.component';
import { LocationSelectorComponent } from '../../../../shared/business-selectors/location-selector/location-selector.component';
import { UnitSelectorComponent } from '../../../../shared/business-selectors/unit-selector/unit-selector.component';
import { ProductSummary } from '../../../products/models/product.model';

@Component({
  selector: 'app-reservation-create-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SmpFieldComponent, ProductSelectorComponent,
    LocationSelectorComponent, UnitSelectorComponent],
  template: `
    <app-page-header
      [eyebrow]="'stock.reservations.create.eyebrow' | translate"
      [title]="'stock.reservations.create.title' | translate"
      [description]="'stock.reservations.create.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/reservations">
        {{ 'common.back' | translate }}
      </a>
    </app-page-header>

    <app-error-state *ngIf="store.actionError() as msg" [title]="'common.error' | translate" [description]="msg" />

    <section class="create-form smp-card">
      <div class="form-grid">
        <app-smp-field class="wide" [label]="'stock.reservations.create.product_id' | translate">
          <app-product-selector
            [embedded]="true"
            [noHeader]="true"
            [placeholder]="'products.business_search.placeholder' | translate"
            [inputName]="'reservationProduct'"
            (productSelected)="onProductSelected($event)"
          />
        </app-smp-field>
        <app-unit-selector
          [product]="selectedProduct()"
          [selectedUnit]="form.unit"
          [label]="'stock.reservations.create.unit' | translate"
          [required]="true"
          (selectedUnitChange)="onUnitSelected($event)"
        />
        <app-smp-field [label]="'stock.reservations.create.quantity' | translate" [required]="true" [error]="quantityError()">
          <input type="number" min="0.001" step="0.001" [(ngModel)]="form.quantity" name="quantity" (ngModelChange)="onProductChange()" />
        </app-smp-field>
        <app-smp-field [label]="'stock.reservations.create.warehouse' | translate">
          <app-location-selector
            [selectedCode]="locationCode()"
            [selectedLabel]="locationLabel()"
            [placeholder]="'stock.reservations.create.select_location' | translate"
            (locationSelected)="onLocationSelected($event)"
          />
        </app-smp-field>
        <app-smp-field [label]="'stock.reservations.create.expires_in' | translate">
          <input type="number" min="60" step="60" [(ngModel)]="form.expiresInSeconds" name="expiresInSeconds" placeholder="3600" />
        </app-smp-field>
        <app-smp-field [label]="'stock.reservations.create.context_type' | translate">
          <input [(ngModel)]="form.contextType" name="contextType" placeholder="SYSTEM" />
        </app-smp-field>
        <app-smp-field class="wide" [label]="'stock.reservations.create.context_id' | translate">
          <input [(ngModel)]="form.contextId" name="contextId" />
        </app-smp-field>
      </div>

      <div class="availability-card" *ngIf="store.availability() as a">
        <div class="avail-row">
          <span>{{ 'stock.reservations.create.physical' | translate }}</span>
          <strong>{{ a.physicalQuantity }}</strong>
        </div>
        <div class="avail-row">
          <span>{{ 'stock.reservations.create.reserved' | translate }}</span>
          <strong>{{ a.reservedQuantity }}</strong>
        </div>
        <div class="avail-row">
          <span>{{ 'stock.reservations.create.available' | translate }}</span>
          <strong [class.low]="a.availableQuantity <= 0">{{ a.availableQuantity }}</strong>
        </div>
      </div>

      <p class="validation-message" *ngIf="validationMessage()">{{ validationMessage() }}</p>

      <div class="actions">
        <button class="smp-action-secondary" type="button" routerLink="/app/stock/reservations">
          {{ 'common.cancel' | translate }}
        </button>
        <button class="smp-action-primary" type="button" [disabled]="!isValid() || store.saving()" (click)="submit()">
          {{ 'stock.reservations.create.submit' | translate }}
        </button>
      </div>
    </section>
  `,
  styles: [`
    .create-form { padding:var(--smp-space-5); max-width:720px; }
    .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:var(--smp-space-3); margin-bottom:18px; }
    .wide { grid-column:1 / -1; }
    .availability-card { display:flex; gap:18px; padding:14px; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); margin-bottom:18px; }
    .avail-row { display:flex; flex-direction:column; gap:4px; }
    .avail-row span { font-size:.8rem; color:var(--smp-muted); font-weight:800; }
    .avail-row strong { font-size:1.3rem; letter-spacing:-.04em; }
    .avail-row strong.low { color:var(--smp-danger); }
    .validation-message { color:var(--smp-danger); font-size:.82rem; margin:-8px 0 14px; }
    .actions { display:flex; gap:10px; justify-content:flex-end; }
    @media(max-width:700px) { .form-grid { grid-template-columns:1fr; } .availability-card { flex-direction:column; } }
  `],
})
export class ReservationCreatePage implements OnInit {
  protected readonly store = inject(InventoryReservationStore);
  private readonly router = inject(Router);
  protected readonly translate = inject(TranslateService);

  readonly selectedProduct = signal<ProductSummary | null>(null);
  readonly locationCode = signal('');
  readonly locationLabel = signal('');

  form = {
    productId: '',
    unit: 'piece',
    quantity: 1,
    expiresInSeconds: 3600,
    contextType: 'SYSTEM',
    contextId: '',
  };

  ngOnInit(): void {}

  onLocationSelected(event: { code: string; label: string }): void {
    this.locationCode.set(event.code);
    this.locationLabel.set(event.label);
  }

  onUnitSelected(unit: string): void {
    this.form.unit = unit;
    this.onProductChange();
  }

  onProductChange(): void {
    const pid = this.form.productId.trim();
    if (pid) {
      this.store.loadAvailability(pid, this.form.unit);
    }
  }

  onProductSelected(product: ProductSummary): void {
    this.selectedProduct.set(product);
    this.form.productId = product.id;
    if (product.unit) this.form.unit = String(product.unit);
    this.onProductChange();
  }

  readonly quantityError = computed(() => {
    const qty = Number(this.form.quantity);
    const available = this.store.availability()?.availableQuantity;
    if (qty > 0 && available != null && qty > available) {
      return this.translate.instant('stock.reservations.create.exceeds_available', { available });
    }
    return null;
  });

  readonly validationMessage = computed(() => {
    const pid = this.form.productId.trim();
    if (!pid) return '';
    if (this.store.availabilityLoading()) {
      return this.translate.instant('stock.reservations.create.availability_checking');
    }
    if (this.store.availabilityError()) {
      return this.translate.instant('stock.reservations.create.availability_error');
    }
    if (this.store.availability() == null) {
      return this.translate.instant('stock.reservations.create.availability_unknown');
    }
    return '';
  });

  isValid(): boolean {
    const qty = Number(this.form.quantity);
    const available = this.store.availability()?.availableQuantity;
    return this.form.productId.trim().length > 0
      && this.form.unit.trim().length > 0
      && this.locationCode().trim().length > 0
      && qty > 0
      && available != null
      && qty <= available;
  }

  submit(): void {
    if (!this.isValid() || this.store.saving()) return;
    this.store.create({
      productId: this.form.productId.trim(),
      unit: this.form.unit.trim(),
      quantity: Number(this.form.quantity),
      locationCode: this.locationCode().trim(),
      expiresInSeconds: Number(this.form.expiresInSeconds) || undefined,
      contextType: this.form.contextType.trim() || undefined,
      contextId: this.form.contextId.trim() || undefined,
    }).subscribe(result => {
      if (result) {
        this.router.navigate(['/app/stock/reservations', result.id]);
      }
    });
  }
}
