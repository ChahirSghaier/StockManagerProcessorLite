import { Injectable } from '@angular/core';
import { BillingStrategy, BillingStrategyType } from '../billing-strategy';
import { BillingItem } from '../billing-item';
import { InvoiceCreateRequest } from '../../../models/invoice.model';

@Injectable({ providedIn: 'root' })
export class ServiceBillingStrategy implements BillingStrategy {
  supports(): BillingStrategyType { return 'SERVICE_ONLY'; }

  process(items: BillingItem[], base: InvoiceCreateRequest): InvoiceCreateRequest {
    const serviceItems = items.filter((i) => i.kind === 'SERVICE');
    return {
      ...base,
      typeFacture: 'VENTE',
      lignes: serviceItems.map((item) => ({
        lineId: item.lineId ?? undefined,
        serviceId: (item as any).serviceId,
        nomProduit: item.getLabel(),
        horsStock: true,
        quantite: item.getQuantity(),
        unite: 'PRESTATION',
        localisation: 'SERVICE',
        prixUnitaire: item.getUnitPrice(),
        sousTotal: item.getTotal(),
        prixTtcSaisi: true,
      })),
    };
  }
}
