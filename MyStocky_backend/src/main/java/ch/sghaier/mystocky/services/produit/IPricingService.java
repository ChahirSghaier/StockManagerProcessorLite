package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.domain.entity.ProductJpa;

public interface IPricingService {
    void initPricing(ProductJpa product, CreateProduitRequest request);

    void updatePricing(ProductJpa product, PricingInfoRequest request, String userId);
}
