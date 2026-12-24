package ch.sghaier.mystocky.export.providers;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.export.dto.ExportType;
import ch.sghaier.mystocky.export.dto.ProduitSearchCriteria;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class ProduitExportProvider implements ExportDataProvider {

    private static final int MAX_EXPORT_ROWS = 5000;

    private final JpaProductRepository jpaProductRepository;
    private final ProductJsonParser productJsonParser;

    @Override
    public ExportType supports() {
        return ExportType.PRODUIT;
    }

    @Override
    public ExportContext loadData(Object criteria) {
        ProduitSearchCriteria casted = criteria instanceof ProduitSearchCriteria
                ? (ProduitSearchCriteria) criteria
                : new ProduitSearchCriteria();

        List<ProductJpa> produits = jpaProductRepository.findAll(
                org.springframework.data.domain.PageRequest.of(0, MAX_EXPORT_ROWS,
                        Sort.by(Sort.Direction.DESC, "dateModification", "dateCreation"))
        ).getContent().stream()
                .filter(p -> matchesCategorie(p, casted))
                .filter(p -> matchesActif(p, casted))
                .filter(p -> matchesStockMin(p, casted.getStockMin()))
                .toList();

        return ExportContext.builder()
                .titre("Export Produits")
                .produits(produits)
                .applicationName("myStocky")
                .generatedAt(LocalDateTime.now())
                .build();
    }

    private boolean matchesCategorie(ProductJpa produit, ProduitSearchCriteria criteria) {
        return criteria.getCategorieId() == null || criteria.getCategorieId().isBlank()
                || criteria.getCategorieId().trim().equals(produit.getCategorieId());
    }

    private boolean matchesActif(ProductJpa produit, ProduitSearchCriteria criteria) {
        return criteria.getActif() == null || criteria.getActif().equals(produit.getActif());
    }

    private boolean matchesStockMin(ProductJpa produit, Integer stockMin) {
        if (stockMin == null) {
            return true;
        }
        Map<String, StockInfo> stock = productJsonParser.parseStock(produit);
        if (stock == null || stock.isEmpty()) {
            return false;
        }
        BigDecimal total = stock.values().stream()
                .map(s -> s.getQuantiteActuelle() != null ? s.getQuantiteActuelle() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return total.compareTo(BigDecimal.valueOf(stockMin)) >= 0;
    }
}
