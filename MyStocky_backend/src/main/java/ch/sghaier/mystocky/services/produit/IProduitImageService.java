package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductImageJpa;
import ch.sghaier.mystocky.dto.produit.ProduitImageResponse;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

public interface IProduitImageService {
    List<ProduitImageResponse> uploadImages(String produitId, List<MultipartFile> files, String userId);

    List<ProduitImageResponse> listImages(String produitId);

    ProductImageJpa getImage(String produitId, Long imageId);

    void deleteImage(String produitId, Long imageId, String userId);
}
