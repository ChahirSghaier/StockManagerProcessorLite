package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.spec.ProduitFilter;
import ch.sghaier.mystocky.domain.spec.ProduitSpecification;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.ProduitListResponse;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.produit.SkuCheckResponse;
import ch.sghaier.mystocky.dto.produit.StockAvailabilityResponse;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.exception.NotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static ch.sghaier.mystocky.utilities.ServiceHelpers.buildPagedResponse;

@Service
@RequiredArgsConstructor
public class ProduitQueryService {

    private final JpaProductRepository jpaProductRepository;
    private final JpaCategoryRepository jpaCategoryRepository;
    private final JpaStockBalanceRepository stockBalanceRepository;
    private final ProduitMapper produitMapper;
    private final StockQueryService stockQueryService;
    private final UnitHierarchyEngine unitHierarchyEngine;
    private final ProductJsonParser productJsonParser;

    public ProduitResponse getProduit(String id) {
        ProductJpa jpa = loadJpa(id);
        if (Boolean.FALSE.equals(jpa.getActif())) {
            throw new NotFoundException("Produit inactif : " + id);
        }
        Map<String, StockInfo> stock = loadPatchedStock(jpa);
        return produitMapper.toResponse(jpa, stock);
    }

    public ProduitResponse getProduitBySku(String sku) {
        ProductJpa jpa = jpaProductRepository.findBySku(sku)
                .orElseThrow(() -> new NotFoundException("Produit SKU introuvable : " + sku));
        if (Boolean.FALSE.equals(jpa.getActif())) {
            throw new NotFoundException("Produit inactif : " + sku);
        }
        Map<String, StockInfo> stock = loadPatchedStock(jpa);
        return produitMapper.toResponse(jpa, stock);
    }

    public SkuCheckResponse checkSkuAvailability(String sku) {
        Optional<ProductJpa> existing = jpaProductRepository.findBySku(sku);
        boolean archived = existing
                .map(p -> Boolean.FALSE.equals(p.getActif()))
                .orElse(false);
        return SkuCheckResponse.builder()
                .sku(sku)
                .available(existing.isEmpty())
                .archived(archived)
                .build();
    }

    public PagedResponse<ProduitResponse> listProduits(int page, int pageSize, String sortBy, String sortOrder) {
        return listProduits(page, pageSize, sortBy, sortOrder, null);
    }

    public PagedResponse<ProduitResponse> listProduits(int page, int pageSize, String sortBy, String sortOrder, ProduitFilter filter) {
        Sort.Direction direction = "DESC".equalsIgnoreCase(sortOrder) ? Sort.Direction.DESC : Sort.Direction.ASC;
        Pageable pageable = PageRequest.of(page, pageSize, Sort.by(direction, sortBy));

        Page<ProductJpa> produits;
        if (filter != null && filter.hasFilters()) {
            produits = jpaProductRepository.findAll(
                    ProduitSpecification.withFilter(filter).and((root, query, cb) -> cb.isTrue(root.get("actif"))),
                    pageable
            );
        } else {
            produits = jpaProductRepository.findByActifTrue(pageable);
        }

        return buildPagedResponse(
                produits,
                produits.getContent().stream()
                        .map(jpa -> {
                            Map<String, StockInfo> stock = loadPatchedStock(jpa);
                            return produitMapper.toResponse(jpa, stock);
                        })
                        .toList()
        );
    }

    public PagedResponse<ProduitListResponse> listProduitsByCategorie(String categorieId, int page, int pageSize) {
        Pageable pageable = PageRequest.of(page, pageSize, Sort.by(Sort.Direction.ASC, "nom"));
        Page<ProductJpa> produits = jpaProductRepository.findByCategorieIdAndActifTrue(categorieId, pageable);
        String categorieNom = resolveCategorieNom(categorieId);

        return buildPagedResponse(
                produits,
                produits.getContent().stream()
                        .map(jpa -> produitMapper.toListResponse(jpa, loadPatchedStock(jpa)))
                        .peek(item -> {
                            if (hasText(categorieNom)) {
                                item.setCategorie(categorieNom);
                            }
                        })
                        .toList()
        );
    }

    public PagedResponse<ProduitListResponse> searchProduits(String searchTerm, int page, int pageSize) {
        Pageable pageable = PageRequest.of(page, pageSize, Sort.by(Sort.Direction.ASC, "nom"));
        Page<ProductJpa> produits = jpaProductRepository.searchActifsByNomOrSku(searchTerm, pageable);

        return buildPagedResponse(
                produits,
                produits.getContent().stream()
                        .map(jpa -> produitMapper.toListResponse(jpa, loadPatchedStock(jpa)))
                        .toList()
        );
    }

    public Page<StockMovementCommand> getMovementsByProduit(String produitId, Pageable pageable) {
        return stockQueryService.getMovementsByProduit(produitId, pageable);
    }

    public Page<StockMovementCommand> getMovementsByProduit(
            String produitId,
            Pageable pageable,
            String source,
            String dateFrom,
            String dateTo
    ) {
        return stockQueryService.getMovementsByProduit(produitId, pageable, source, dateFrom, dateTo);
    }

    public Page<StockMovementCommand> getRecentStockMovements(Pageable pageable) {
        return stockQueryService.getRecentMovements(pageable);
    }

    public Page<StockMovementCommand> getRecentStockMovements(
            Pageable pageable,
            String source,
            String dateFrom,
            String dateTo
    ) {
        return stockQueryService.getRecentMovements(pageable, source, dateFrom, dateTo);
    }

    public Page<StockMovementCommand> getRecentStockMovements(
            Pageable pageable,
            String source,
            String dateFrom,
            String dateTo,
            String productId
    ) {
        return stockQueryService.getRecentMovements(pageable, source, dateFrom, dateTo, productId);
    }

    public ProductUnitHierarchyResponse getUnitHierarchy(String id) {
        ProductJpa jpa = loadJpa(id);
        return unitHierarchyEngine.toResponse(jpa);
    }

    public StockAvailabilityResponse getStockAvailability(String id, String localisation) {
        ProductJpa jpa = loadJpa(id);
        return unitHierarchyEngine.computeStockAvailability(jpa, localisation);
    }

    public long countProduits() {
        return jpaProductRepository.count();
    }

    private ProductJpa loadJpa(String id) {
        return jpaProductRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Produit introuvable : " + id));
    }

    private Map<String, StockInfo> loadPatchedStock(ProductJpa jpa) {
        Map<String, StockInfo> stock = productJsonParser.parseStock(jpa);
        List<StockBalanceJpa> balances = stockBalanceRepository.findByProduct_Id(jpa.getId());

        if (balances.isEmpty()) {
            return stock;
        }

        Map<String, BigDecimal> locationDistribution = new LinkedHashMap<>();
        double totalQty = 0.0;
        for (StockBalanceJpa b : balances) {
            double qty = b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0;
            totalQty += qty;
            if (b.getLocationCode() != null && !b.getLocationCode().isBlank() && qty > 0) {
                locationDistribution.merge(
                        b.getLocationCode().trim().toUpperCase(),
                        BigDecimal.valueOf(qty),
                        BigDecimal::add
                );
            }
        }

        BigDecimal totalDecimal = BigDecimal.valueOf(totalQty);

        if (!stock.isEmpty()) {
            for (StockInfo info : stock.values()) {
                info.setQuantiteActuelle(totalDecimal);
                info.setQuantitesParLocalisation(new LinkedHashMap<>(locationDistribution));
            }
        } else {
            String primaryLocation = balances.get(0).getLocationCode();
            StockInfo info = StockInfo.builder()
                    .unite(jpa.getBaseUnit() != null ? jpa.getBaseUnit() : "piece")
                    .quantiteActuelle(totalDecimal)
                    .localisation(primaryLocation)
                    .quantitesParLocalisation(locationDistribution)
                    .lastUpdate(LocalDateTime.now())
                    .build();
            stock.put(info.getUnite(), info);
        }

        return stock;
    }

    private String resolveCategorieNom(String categorieId) {
        if (!hasText(categorieId)) {
            return "";
        }

        return jpaCategoryRepository.findById(categorieId.trim())
                .map(CategoryJpa::getName)
                .filter(this::hasText)
                .map(String::trim)
                .orElse("");
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
