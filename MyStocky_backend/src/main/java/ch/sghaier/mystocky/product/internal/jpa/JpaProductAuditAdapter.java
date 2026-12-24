package ch.sghaier.mystocky.product.internal.jpa;

import ch.sghaier.mystocky.product.api.ProductAuditPort;
import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.services.AuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class JpaProductAuditAdapter implements ProductAuditPort {
    private final AuditService auditService;

    @Override
    public void record(String action, String userId, Product product, String details) {
        String auditDetails = details + " | Produit: " + product.identity().name() + " | SKU: " + product.identity().sku();
        auditService.log(action, "success", auditDetails, product.id().value(), "PRODUIT", userId);
    }
}
