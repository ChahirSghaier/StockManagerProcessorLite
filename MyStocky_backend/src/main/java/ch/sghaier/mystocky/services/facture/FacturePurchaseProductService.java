package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.NouveauProduitFacture;

import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.services.IProduitService;
import ch.sghaier.mystocky.services.produit.IPricingService;
import ch.sghaier.mystocky.services.produit.StockLocationSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FacturePurchaseProductService {

    private static final String DEFAULT_BASE_UNIT = "piece";
    private static final String DEFAULT_DEVISE = "TND";

    private final IProduitService produitService;
    private final JpaProductRepository jpaProductRepository;
    private final IPricingService pricingService;

    public void resolveAndSyncPurchaseProducts(Facture facture, String userId) {
        if (facture == null || facture.getType() != TypeFacture.ACHAT || facture.getLignes() == null || facture.getLignes().isEmpty()) {
            return;
        }

        for (int index = 0; index < facture.getLignes().size(); index++) {
            LigneFacture line = facture.getLignes().get(index);
            if (line == null) {
                continue;
            }

            normalizeLineName(line);
            resolveLineProductIfNeeded(facture, line, userId);

            String produitId = normalize(line.getProduitId());
            if (produitId == null) {
                continue;
            }

            ProductJpa jpa = jpaProductRepository.findById(produitId)
                    .orElseThrow(() -> new NotFoundException("Produit introuvable pour la ligne d'achat: " + produitId));

            syncPurchasePriceFromLine(jpa, line, userId);
        }
    }

    private void resolveLineProductIfNeeded(Facture facture, LigneFacture line, String userId) {
        if (normalize(line.getProduitId()) != null) {
            return;
        }

        NouveauProduitFacture nouveauProduit = line.getNouveauProduit();
        if (nouveauProduit == null) {
            return;
        }

        String sku = normalize(nouveauProduit.getSku());
        if (sku != null) {
            ProductJpa existingBySku = jpaProductRepository.findBySku(sku)
                    .orElse(null);
            if (existingBySku != null) {
                line.setProduitId(existingBySku.getId());
                if (normalize(line.getNomProduit()) == null) {
                    line.setNomProduit(existingBySku.getNom());
                }
                if (normalize(line.getUnite()) == null) {
                    line.setUnite(resolveBaseUnit(nouveauProduit));
                }
                return;
            }
        }

        ProduitResponse created = createProductFromInvoiceLine(facture, line, nouveauProduit, userId);
        line.setProduitId(created.getId());
        if (normalize(line.getNomProduit()) == null) {
            line.setNomProduit(created.getNom());
        }
        if (normalize(line.getUnite()) == null) {
            line.setUnite(resolveBaseUnit(nouveauProduit));
        }
    }

    private ProduitResponse createProductFromInvoiceLine(
            Facture facture,
            LigneFacture line,
            NouveauProduitFacture nouveauProduit,
            String userId
    ) {
        String baseUnit = resolveBaseUnit(nouveauProduit);
        BigDecimal purchasePrice = resolveLinePrice(line);
        BigDecimal ventePrice = resolveSalePrice(nouveauProduit, purchasePrice);

        String sku = normalize(nouveauProduit.getSku());
        if (sku == null) {
            sku = buildGeneratedSku(nouveauProduit.getNom(), line.getNomProduit());
        }

        CreateProduitRequest request = CreateProduitRequest.builder()
                .sku(sku)
                .nom(resolveProductName(nouveauProduit, line))
                .description(normalize(nouveauProduit.getDescription()))
                .categorieId(requireCategoryId(nouveauProduit))
                .codeBarres(normalize(nouveauProduit.getCodeBarres()))
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(purchasePrice)
                        .prixVente(ventePrice)
                        .devise(resolveDevise(nouveauProduit))
                        .tvaInclusePrixAchat(Boolean.TRUE.equals(nouveauProduit.getTvaInclusePrixAchat()))
                        .tvaApplicable(nouveauProduit.getTvaApplicable() != null ? nouveauProduit.getTvaApplicable() : Boolean.TRUE)
                        .tauxTva(nouveauProduit.getTauxTva())
                        .build())
                .stock(Map.of(baseUnit, AdjustStockRequest.builder()
                        .unite(baseUnit)
                        .quantiteDelta(BigDecimal.ZERO)
                        .quantiteMin(nouveauProduit.getQuantiteMin())
                        .quantiteMax(nouveauProduit.getQuantiteMax())
                        .localisation(StockLocationSupport.getDefaultFallback())
                        .operationType("IN")
                        .notes("INIT_DEPUS_FACTURE_ACHAT")
                        .build()))
                .attributs(copyAttributes(nouveauProduit))
                .build();

        try {
            return produitService.createProduit(request, userId);
        } catch (ConflictException conflict) {
            ProductJpa existing = jpaProductRepository.findBySku(sku)
                    .orElseThrow(() -> conflict);

            return ProduitResponse.builder()
                    .id(existing.getId())
                    .nom(existing.getNom())
                    .sku(existing.getSku())
                    .build();
        }
    }

    private void syncPurchasePriceFromLine(ProductJpa jpa, LigneFacture line, String userId) {
        BigDecimal linePrice = resolveLinePrice(line);
        if (linePrice.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        pricingService.updatePricing(
                jpa,
                PricingInfoRequest.builder().prixAchat(linePrice).build(),
                userId
        );
        jpaProductRepository.save(jpa);
    }

    private Map<String, Object> copyAttributes(NouveauProduitFacture nouveauProduit) {
        if (nouveauProduit.getAttributs() == null || nouveauProduit.getAttributs().isEmpty()) {
            return Map.of();
        }
        return new LinkedHashMap<>(nouveauProduit.getAttributs());
    }

    private String resolveBaseUnit(NouveauProduitFacture nouveauProduit) {
        String unit = normalize(nouveauProduit.getUniteStockBase());
        return unit == null ? DEFAULT_BASE_UNIT : unit;
    }

    private String resolveProductName(NouveauProduitFacture nouveauProduit, LigneFacture line) {
        String lineName = normalize(line.getNomProduit());
        if (lineName != null) {
            return lineName;
        }
        String requestedName = normalize(nouveauProduit.getNom());
        if (requestedName != null) {
            return requestedName;
        }
        throw new IllegalArgumentException("Nom du nouveau produit obligatoire pour la ligne de facture");
    }

    private String requireCategoryId(NouveauProduitFacture nouveauProduit) {
        String categoryId = normalize(nouveauProduit.getCategorieId());
        if (categoryId == null) {
            throw new IllegalArgumentException("Categorie obligatoire pour creer un produit depuis la facture");
        }
        return categoryId;
    }

    private String buildGeneratedSku(String requestedName, String fallbackName) {
        String candidate = normalize(requestedName);
        if (candidate == null) {
            candidate = normalize(fallbackName);
        }
        if (candidate == null) {
            candidate = "PRODUIT";
        }

        String normalized = candidate
                .toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9]+", "-")
                .replaceAll("^-+|-+$", "");

        if (normalized.isBlank()) {
            normalized = "PRODUIT";
        }

        String prefix = normalized.length() > 18 ? normalized.substring(0, 18) : normalized;
        return "AUTO-" + prefix + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
    }

    private BigDecimal resolveLinePrice(LigneFacture line) {
        if (line == null || line.getPrixUnitaire() == null || line.getPrixUnitaire().compareTo(BigDecimal.ZERO) < 0) {
            return BigDecimal.ZERO;
        }
        return line.getPrixUnitaire();
    }

    private BigDecimal resolveSalePrice(NouveauProduitFacture nouveauProduit, BigDecimal purchasePrice) {
        if (nouveauProduit != null && nouveauProduit.getPrixVente() != null && nouveauProduit.getPrixVente().compareTo(BigDecimal.ZERO) >= 0) {
            return nouveauProduit.getPrixVente();
        }
        if (purchasePrice.compareTo(BigDecimal.ZERO) > 0) {
            return purchasePrice;
        }
        return BigDecimal.ZERO;
    }

    private BigDecimal resolveLineQuantity(LigneFacture line) {
        if (line == null || line.getQuantite() == null || line.getQuantite() <= 0d) {
            return BigDecimal.ZERO;
        }
        return BigDecimal.valueOf(line.getQuantite());
    }

    private String resolveDevise(NouveauProduitFacture nouveauProduit) {
        String devise = normalize(nouveauProduit.getDevise());
        return devise == null ? DEFAULT_DEVISE : devise;
    }

    private void normalizeLineName(LigneFacture line) {
        if (line == null) {
            return;
        }
        if (normalize(line.getNomProduit()) != null) {
            return;
        }
        NouveauProduitFacture nouveauProduit = line.getNouveauProduit();
        if (nouveauProduit != null && normalize(nouveauProduit.getNom()) != null) {
            line.setNomProduit(nouveauProduit.getNom().trim());
        }
    }

    private String normalize(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}

