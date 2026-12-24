package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.produit.AffecterProduitsCategorieRequest;
import ch.sghaier.mystocky.dto.produit.CategorieResponse;
import ch.sghaier.mystocky.dto.produit.CreateCategorieRequest;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.ProduitListResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.CategorieService;
import ch.sghaier.mystocky.services.IProduitService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/categories")
@RequiredArgsConstructor
public class CategorieController {

	    private final CategorieService categorieService;
	    private final IProduitService produitService;
	    private final CurrentUserProvider currentUserProvider;
    private final ProductPricingResponseProjector productPricingResponseProjector;

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<CategorieResponse> create(
            @RequestBody @Valid CreateCategorieRequest request) {

        return ResponseEntity.ok(
                categorieService.ajouterCategorie(request)
        );
    }

    @PutMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<CategorieResponse> update(
            @PathVariable String id,
            @RequestBody @Valid CreateCategorieRequest request) {

        return ResponseEntity.ok(
                categorieService.updateCategorie(id, request)
        );
    }

    @DeleteMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> delete(@PathVariable String id) {
        categorieService.deleteCategorie(id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/produits")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> affecterProduits(
            @PathVariable String id,
            @RequestBody @Valid AffecterProduitsCategorieRequest request) {

        String userId = currentUserProvider.getCurrentUserId();
        categorieService.affecterProduitsACategorie(
                id,
                request.getProduitIds(),
                userId
        );

        return ResponseEntity.noContent().build();
    }

	    @GetMapping("/{id}")
	    @Intent(IntentType.LOOKUP)
	    public ResponseEntity<CategorieResponse> getCategorie(
	            @PathVariable @Valid String id) {

	        return ResponseEntity.ok(
	                categorieService.getCategorieById(id)
	        );
	    }

	    @GetMapping("/{id}/produits")
	    @Intent(IntentType.PROJECTION)
	    public ResponseEntity<PagedResponse<ProduitListResponse>> listProduitsByCategorie(
	            @PathVariable("id") String categorieId,
	            @RequestParam(defaultValue = "0") int page,
	            @RequestParam(defaultValue = "10") int pageSize
	    ) {
	        PagedResponse<ProduitListResponse> response = produitService.listProduitsByCategorie(categorieId, page, pageSize);
	        return ResponseEntity.ok(productPricingResponseProjector.forCurrentActor(
	                response, productPricingResponseProjector::forCurrentActor));
	    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<CategorieResponse>> search(
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int pageSize
    ) {
        return ResponseEntity.ok(categorieService.searchPaged(query, page, pageSize));
    }

    @GetMapping("/all")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<CategorieResponse>> getAll() {
        return ResponseEntity.ok(categorieService.getAll());
    }
}
