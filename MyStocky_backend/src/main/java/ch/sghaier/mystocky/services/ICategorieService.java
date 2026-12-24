package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.CategorieResponse;
import ch.sghaier.mystocky.dto.produit.CreateCategorieRequest;

import java.util.List;

public interface ICategorieService {
    void affecterProduitsACategorie(String categorieId, List<String> produitIds, String userId);

    CategorieResponse ajouterCategorie(CreateCategorieRequest categorieRequest);

    CategorieResponse updateCategorie(String idCat, CreateCategorieRequest dto);

    void deleteCategorie(String id);

    CategorieResponse getCategorieById(String id);

    List<CategorieResponse> getAll();

    List<CategorieResponse> search(String query);

    PagedResponse<CategorieResponse> searchPaged(String query, int page, int pageSize);

    long countCategories();
}
