package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.CategorieResponse;
import ch.sghaier.mystocky.dto.produit.CreateCategorieRequest;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import ch.sghaier.mystocky.services.pricing.PricingDomainService;

@Service
@RequiredArgsConstructor
public class CategorieService implements ICategorieService {
    private static final int MAX_CATEGORIES_LIST = 1000;

    private final JpaCategoryRepository jpaCategoryRepository;
    private final JpaProductRepository jpaProductRepository;
    private final JpaStockBalanceRepository stockBalanceRepository;

    @Override
    @Transactional
    public void affecterProduitsACategorie(String categorieId, List<String> produitIds, String userId) {
        CategoryJpa categorie = findCategoryOrThrow(categorieId);

        if (produitIds == null || produitIds.isEmpty()) {
            return;
        }

        List<ProductJpa> produits = jpaProductRepository.findAllById(produitIds);

        for (ProductJpa produit : produits) {
            produit.setCategorieId(categorie.getId());
            produit.setModifieParUserId(userId);
            produit.setDateModification(LocalDateTime.now());
        }

        jpaProductRepository.saveAll(produits);
    }

    @Override
    public CategorieResponse ajouterCategorie(CreateCategorieRequest request) {
        String nom = normalizeNom(request.getNom());
        ensureNomUnique(nom, null);

        CategoryJpa categorie = new CategoryJpa();
        categorie.setId(java.util.UUID.randomUUID().toString());
        categorie.setName(nom);
        categorie.setDescription(normalizeDescription(request.getDescription()));
        categorie.setIcon(normalizeIcon(request.getIcon()));
        categorie.setActive(true);
        categorie.setCreatedAt(LocalDateTime.now());
        categorie.setUpdatedAt(LocalDateTime.now());

        jpaCategoryRepository.save(categorie);
        return toResponse(categorie);
    }

    @Override
    public CategorieResponse updateCategorie(String idCat, CreateCategorieRequest dto) {
        CategoryJpa categorie = findCategoryOrThrow(idCat);

        String nom = normalizeNom(dto.getNom());
        ensureNomUnique(nom, idCat);

        categorie.setName(nom);
        categorie.setDescription(normalizeDescription(dto.getDescription()));
        if (dto.getIcon() != null && !dto.getIcon().isBlank()) {
            categorie.setIcon(normalizeIcon(dto.getIcon()));
        }
        categorie.setUpdatedAt(LocalDateTime.now());

        jpaCategoryRepository.save(categorie);
        return toResponse(categorie);
    }

    @Override
    @Transactional
    public void deleteCategorie(String id) {
        CategoryJpa categorie = findCategoryOrThrow(id);

        if (!jpaProductRepository.findByActifTrueAndCategorieId(id).isEmpty()) {
            throw new ConflictException("Suppression impossible: des produits actifs utilisent cette categorie");
        }

        jpaCategoryRepository.delete(categorie);
    }

    @Override
    public CategorieResponse getCategorieById(String id) {
        return toResponse(findCategoryOrThrow(id));
    }

    @Override
    public List<CategorieResponse> getAll() {
        return jpaCategoryRepository.findAll(Sort.by(Sort.Direction.ASC, "name")).stream()
                .sorted(byName())
                .map(this::toResponse)
                .toList();
    }

    @Override
    public List<CategorieResponse> search(String query) {
        String normalizedQuery = query == null ? "" : query.trim();
        if (normalizedQuery.isEmpty()) {
            return getAll();
        }

        return jpaCategoryRepository.search(normalizedQuery).stream()
                .sorted(byName())
                .map(this::toResponse)
                .toList();
    }

    @Override
    public PagedResponse<CategorieResponse> searchPaged(String query, int page, int pageSize) {
        List<CategorieResponse> all = search(query);
        int total = all.size();
        int start = page * pageSize;
        int end = Math.min(start + pageSize, total);
        List<CategorieResponse> content = start < total ? all.subList(start, end) : List.of();
        int totalPages = (int) Math.ceil((double) total / pageSize);
        return PagedResponse.<CategorieResponse>builder()
                .content(content)
                .page(page)
                .pageSize(pageSize)
                .totalElements((long) total)
                .totalPages(totalPages)
                .hasNext(page < totalPages - 1)
                .hasPrevious(page > 0)
                .build();
    }

    @Override
    public long countCategories() {
        return jpaCategoryRepository.count();
    }

    public CategorieResponse toResponse(CategoryJpa categorie) {
        List<ProductJpa> produits = jpaProductRepository.findByActifTrueAndCategorieId(categorie.getId());

        int nombreProduits = produits.size();

        BigDecimal valeurStockTotal = produits.stream()
                .map(p -> {
                    BigDecimal prixAchat = p.getPrixAchat() != null ? p.getPrixAchat() : BigDecimal.ZERO;
                    boolean tvaApplicable = p.getTauxTva() != null && p.getTauxTva().compareTo(BigDecimal.ZERO) > 0;
                    PricingDomainService.PriceCalculation pricing = PricingDomainService.compute(
                            prixAchat, BigDecimal.ZERO, p.getDevise(),
                            false, tvaApplicable, p.getTauxTva()
                    );
                    return pricing.prixAchatHt.multiply(getTotalStock(p));
                })
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal valeurCommercialeTotal = produits.stream()
                .map(p -> p.getPrixVente() != null ? p.getPrixVente().multiply(getTotalStock(p)) : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return CategorieResponse.builder()
                .id(categorie.getId())
                .nom(categorie.getName())
                .description(categorie.getDescription())
                .icon(normalizeIcon(categorie.getIcon()))
                .nombreProduits(nombreProduits)
                .valeurStockTotal(valeurStockTotal)
                .valeurCommercialeTotal(valeurCommercialeTotal)
                .dateCreation(categorie.getCreatedAt())
                .dateModification(categorie.getUpdatedAt())
                .build();
    }

    private BigDecimal getTotalStock(ProductJpa produit) {
        List<StockBalanceJpa> balances = stockBalanceRepository.findByProduct_Id(produit.getId());
        return balances.stream()
                .map(b -> BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private BigDecimal calculerValeurProduit(ProductJpa produit) {
        BigDecimal prixAchat = produit.getPrixAchat() != null ? produit.getPrixAchat() : BigDecimal.ZERO;

        List<StockBalanceJpa> balances = stockBalanceRepository.findByProduct_Id(produit.getId());
        BigDecimal stockTotal = balances.stream()
                .map(b -> BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return prixAchat.multiply(stockTotal);
    }

    private CategoryJpa findCategoryOrThrow(String categorieId) {
        return jpaCategoryRepository.findById(categorieId)
                .orElseThrow(() -> new NotFoundException("Categorie introuvable : " + categorieId));
    }

    private void ensureNomUnique(String nom, String currentId) {
        jpaCategoryRepository.findByNameIgnoreCase(nom)
                .filter(existing -> currentId == null || !existing.getId().equals(currentId))
                .ifPresent(existing -> {
                    throw new ConflictException("Categorie deja existante : " + nom);
                });
    }

    private String normalizeNom(String nom) {
        if (nom == null || nom.trim().isEmpty()) {
            throw new IllegalArgumentException("Le nom de la categorie est obligatoire");
        }
        return nom.trim();
    }

    private String normalizeDescription(String description) {
        return description == null ? null : description.trim();
    }

    private String normalizeIcon(String icon) {
        if (icon == null || !icon.matches("[A-Za-z0-9_-]{1,64}")) {
            return "categorie";
        }
        return icon.toLowerCase(Locale.ROOT);
    }

    private Comparator<CategoryJpa> byName() {
        return Comparator.comparing(cat -> Optional.ofNullable(cat.getName())
                .orElse("")
                .toLowerCase(Locale.ROOT));
    }
}
