package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.spec.ProduitFilter;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.*;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.services.IProduitService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ProduitService implements IProduitService {

    private final ProduitQueryService produitQueryService;
    private final ProduitCommandService produitCommandService;

    @Override
    @Transactional
    public ProduitResponse createProduit(CreateProduitRequest request, String userId) {
        return produitCommandService.createProduit(request, userId);
    }

    @Override
    public ProduitResponse getProduit(String id) {
        return produitQueryService.getProduit(id);
    }

    @Override
    public ProduitResponse getProduitBySku(String sku) {
        return produitQueryService.getProduitBySku(sku);
    }

    @Override
    public SkuCheckResponse checkSkuAvailability(String sku) {
        return produitQueryService.checkSkuAvailability(sku);
    }

    @Override
    public PagedResponse<ProduitResponse> listProduits(int page, int pageSize, String sortBy, String sortOrder) {
        return produitQueryService.listProduits(page, pageSize, sortBy, sortOrder);
    }

    @Override
    public PagedResponse<ProduitResponse> listProduits(int page, int pageSize, String sortBy, String sortOrder, ProduitFilter filter) {
        return produitQueryService.listProduits(page, pageSize, sortBy, sortOrder, filter);
    }

    @Override
    public PagedResponse<ProduitListResponse> listProduitsByCategorie(String categorieId, int page, int pageSize) {
        return produitQueryService.listProduitsByCategorie(categorieId, page, pageSize);
    }

    @Override
    public PagedResponse<ProduitListResponse> searchProduits(String searchTerm, int page, int pageSize) {
        return produitQueryService.searchProduits(searchTerm, page, pageSize);
    }

    @Override
    @Transactional
    public ProduitResponse adjustStock(String prodId, AdjustStockRequest request, String userId, String correlationId) {
        return produitCommandService.adjustStock(prodId, request, userId, correlationId);
    }

    @Override
    @Transactional
    public void deleteProduit(String id, String userId) {
        produitCommandService.deleteProduit(id, userId);
    }

    @Override
    public Page<StockMovementCommand> getMovementsByProduit(String produitId, Pageable pageable) {
        return produitQueryService.getMovementsByProduit(produitId, pageable);
    }

    @Override
    public Page<StockMovementCommand> getMovementsByProduit(
            String produitId, Pageable pageable, String source, String dateFrom, String dateTo) {
        return produitQueryService.getMovementsByProduit(produitId, pageable, source, dateFrom, dateTo);
    }

    @Override
    public Page<StockMovementCommand> getRecentStockMovements(Pageable pageable) {
        return produitQueryService.getRecentStockMovements(pageable);
    }

    @Override
    public Page<StockMovementCommand> getRecentStockMovements(
            Pageable pageable, String source, String dateFrom, String dateTo) {
        return produitQueryService.getRecentStockMovements(pageable, source, dateFrom, dateTo);
    }

    @Override
    public Page<StockMovementCommand> getRecentStockMovements(
            Pageable pageable, String source, String dateFrom, String dateTo, String productId) {
        return produitQueryService.getRecentStockMovements(pageable, source, dateFrom, dateTo, productId);
    }

    @Override
    public ProductUnitHierarchyResponse getUnitHierarchy(String id) {
        return produitQueryService.getUnitHierarchy(id);
    }

    @Override
    public StockAvailabilityResponse getStockAvailability(String id, String localisation) {
        return produitQueryService.getStockAvailability(id, localisation);
    }

    @Override
    public long countProduits() {
        return produitQueryService.countProduits();
    }
}
