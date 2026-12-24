import { Injectable, inject } from '@angular/core';
import { BillingStrategy, BillingStrategyType } from '../billing-strategy';
import { BillingItem } from '../billing-item';
import { InvoiceCreateRequest } from '../../../models/invoice.model';
import { DefaultLocationService } from '../../../../../core/services/default-location.service';

@Injectable({ providedIn: 'root' })
export class MixedBillingStrategy implements BillingStrategy {
  private readonly defaultLoc = inject(DefaultLocationService);

  supports(): BillingStrategyType { return 'MIXED'; }

  process(items: BillingItem[], base: InvoiceCreateRequest): InvoiceCreateRequest {
    const fallback = this.defaultLoc.defaultCode;
    return {
      ...base,
      typeFacture: 'VENTE',
      lignes: items.map((item) => {
        const baseLine = {
          lineId: item.lineId ?? undefined,
          prixUnitaire: item.getUnitPrice(),
          sousTotal: item.getTotal(),
          prixTtcSaisi: true,
        };
        if (item.kind === 'PRODUCT') {
          return {
            ...baseLine,
            produitId: (item as any).productId,
            nomProduit: item.getLabel(),
            horsStock: undefined,
            quantite: item.getQuantity(),
            unite: (item as any).unit || 'PIECE',
            localisation: (item as any).locationCode || fallback,
          };
        }
        return {
          ...baseLine,
          serviceId: (item as any).serviceId,
          nomProduit: item.getLabel(),
          horsStock: true,
          quantite: item.getQuantity(),
          unite: 'PRESTATION',
          localisation: 'SERVICE',
        };
      }),
    };
  }
}
