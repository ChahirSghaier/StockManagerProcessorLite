import { Injectable, inject } from '@angular/core';
import { BillingStrategy, BillingStrategyType } from '../billing-strategy';
import { BillingItem } from '../billing-item';
import { InvoiceCreateRequest } from '../../../models/invoice.model';
import { DefaultLocationService } from '../../../../../core/services/default-location.service';
import { toBackendUnit } from '../../../../products/models/product.model';

@Injectable({ providedIn: 'root' })
export class ProductBillingStrategy implements BillingStrategy {
  private readonly defaultLoc = inject(DefaultLocationService);

  supports(): BillingStrategyType { return 'PRODUCT_ONLY'; }

  process(items: BillingItem[], base: InvoiceCreateRequest): InvoiceCreateRequest {
    const productItems = items.filter((i) => i.kind === 'PRODUCT');
    const fallback = this.defaultLoc.defaultCode;
    return {
      ...base,
      typeFacture: 'VENTE',
      lignes: productItems.map((item) => ({
        lineId: item.lineId ?? undefined,
        produitId: (item as any).productId,
        nomProduit: item.getLabel(),
        quantite: item.getQuantity(),
        unite: toBackendUnit((item as any).unit) || 'PIECE',
        localisation: (item as any).locationCode || fallback,
        prixUnitaire: item.getUnitPrice(),
        sousTotal: item.getTotal(),
        prixTtcSaisi: true,
      })),
    };
  }
}
