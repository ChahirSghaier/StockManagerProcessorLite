package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.spec.ProduitFilter;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.*;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

public interface IProduitService {
    // ---------- CREATE ----------
    @Transactional
    ProduitResponse createProduit(CreateProduitRequest request, String userId);

    // ---------- READ ----------
    ProduitResponse getProduit(String id);

    ProduitResponse getProduitBySku(String sku);

    SkuCheckResponse checkSkuAvailability(String sku);

    PagedResponse<ProduitResponse> listProduits(int page, int pageSize, String sortBy, String sortOrder);

    PagedResponse<ProduitResponse> listProduits(int page, int pageSize, String sortBy, String sortOrder, ProduitFilter filter);

    PagedResponse<ProduitListResponse> listProduitsByCategorie(String categorieId, int page, int pageSize);

    PagedResponse<ProduitListResponse> searchProduits(String searchTerm, int page, int pageSize);

    // ---------- UPDATE ----------
    @Transactional
    ProduitResponse adjustStock(String prodId, AdjustStockRequest request, String userId, String correlationId);

    // ---------- DELETE ----------
    @Transactional
    void deleteProduit(String id, String userId);

    Page<StockMovementCommand> getMovementsByProduit(
            String produitId,
            Pageable pageable
    );

    Page<StockMovementCommand> getMovementsByProduit(
            String produitId,
            Pageable pageable,
            String source,
            String dateFrom,
            String dateTo
    );

    Page<StockMovementCommand> getRecentStockMovements(Pageable pageable);

    Page<StockMovementCommand> getRecentStockMovements(
            Pageable pageable,
            String source,
            String dateFrom,
            String dateTo
    );

    Page<StockMovementCommand> getRecentStockMovements(
            Pageable pageable,
            String source,
            String dateFrom,
            String dateTo,
            String productId
    );

    ProductUnitHierarchyResponse getUnitHierarchy(String id);

    StockAvailabilityResponse getStockAvailability(String id, String localisation);

    long countProduits();
}

