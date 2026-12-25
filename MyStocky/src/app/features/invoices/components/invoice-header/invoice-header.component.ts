import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Customer } from '../../models/customer.model';
import { CustomerSearchSelectorComponent } from '../../../../shared/business-selectors/customer-selector/customer-search-selector.component';
import { PaymentModeBadgeComponent } from './payment-mode-badge.component';
import { PaymentMode } from '../../../../shared/ui/payment-summary.component';
import { StatusBadgeComponent } from '../../../../shared/ui/status-badge.component';

export interface InvoiceHeaderStockKpi {
  totalStock: number;
  lowCount: number;
  hasIssue: boolean;
}

@Component({
  selector: 'app-invoice-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, CustomerSearchSelectorComponent, PaymentModeBadgeComponent, StatusBadgeComponent],
  templateUrl: './invoice-header.component.html',
  styleUrls: ['./invoice-header.component.scss'],
})
export class InvoiceHeaderComponent {
  @Input() invoiceDate = '';
  @Input() customerLabel = '';
  @Input() selectedCustomer: Customer | null = null;
  @Input() totalLines = 0;
  @Input() composition: string = 'PRODUCT_ONLY';
  @Input() stockKpi: InvoiceHeaderStockKpi | null = null;
  @Input() invoiceNumber?: string;
  @Input() paymentModeLabel = '';
  @Input() paymentMode: PaymentMode = 'ESPECES';
  @Input() statusLabel = '';

  @Output() dateChange = new EventEmitter<string>();
  @Output() customerSelect = new EventEmitter<Customer | null>();
}
