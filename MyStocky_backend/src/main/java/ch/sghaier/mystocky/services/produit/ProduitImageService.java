package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.ProduitImageResponse;
import ch.sghaier.mystocky.domain.entity.ProductImageJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductImageRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.services.AuditService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class ProduitImageService implements IProduitImageService {

    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp"
    );

    private static final int MAX_FILES_PER_REQUEST = 6;
    private static final long MAX_FILE_SIZE_BYTES = 4L * 1024L * 1024L;

    private final JpaProductRepository jpaProductRepository;
    private final JpaProductImageRepository jpaProductImageRepository;
    private final AuditService auditService;

    @Override
    public List<ProduitImageResponse> uploadImages(String produitId, List<MultipartFile> files, String userId) {
        ProductJpa product = loadProductActif(produitId);

        if (files == null || files.isEmpty()) {
            throw new IllegalArgumentException("Aucun fichier fourni");
        }
        if (files.size() > MAX_FILES_PER_REQUEST) {
            throw new IllegalArgumentException("Trop de fichiers (max " + MAX_FILES_PER_REQUEST + ")");
        }

        int nextOrder = jpaProductImageRepository.findByProduct_IdOrderBySortOrderAscIdAsc(produitId)
                .stream()
                .mapToInt(ProductImageJpa::getSortOrder)
                .max()
                .orElse(-1) + 1;

        List<ProduitImageResponse> uploaded = new ArrayList<>();
        for (MultipartFile file : files) {
            validateImageFile(file);

            ProductImageJpa image = new ProductImageJpa();
            image.setProduct(product);
            image.setSortOrder(nextOrder++);
            image.setFileName(sanitizeFileName(file.getOriginalFilename()));
            image.setContentType(normalizeContentType(file.getContentType()));
            image.setSizeBytes(file.getSize());
            image.setData(readBytes(file));
            image.setUploadedAt(LocalDateTime.now());
            image.setUploadedByUserId(userId);

            jpaProductImageRepository.save(image);
            uploaded.add(toResponse(image));
        }

        auditService.log(
                "upload_image",
                "success",
                "Ajout image(s) produit | Produit: " + safe(product.getNom()) + " | SKU: " + safe(product.getSku())
                        + " | count=" + uploaded.size(),
                produitId,
                "PRODUIT",
                userId
        );

        return uploaded;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProduitImageResponse> listImages(String produitId) {
        loadProductActif(produitId);
        List<ProductImageJpa> docs = jpaProductImageRepository.findByProduct_IdOrderBySortOrderAscIdAsc(produitId);
        List<ProduitImageResponse> result = new ArrayList<>();
        for (ProductImageJpa img : docs) {
            result.add(toResponse(img));
        }
        return result;
    }

    @Override
    @Transactional(readOnly = true)
    public ProductImageJpa getImage(String produitId, Long imageId) {
        loadProductActif(produitId);
        return jpaProductImageRepository.findByIdAndProduct_Id(imageId, produitId)
                .orElseThrow(() -> new NotFoundException("Image introuvable : " + imageId));
    }

    @Override
    public void deleteImage(String produitId, Long imageId, String userId) {
        ProductJpa product = loadProductActif(produitId);

        ProductImageJpa image = jpaProductImageRepository.findByIdAndProduct_Id(imageId, produitId)
                .orElseThrow(() -> new NotFoundException("Image introuvable : " + imageId));

        jpaProductImageRepository.delete(image);

        auditService.log(
                "delete_image",
                "success",
                "Suppression image produit | Produit: " + safe(product.getNom()) + " | SKU: " + safe(product.getSku())
                        + " | imageId=" + imageId,
                produitId,
                "PRODUIT",
                userId
        );
    }

    private ProductJpa loadProductActif(String produitId) {
        ProductJpa jpa = jpaProductRepository.findById(produitId)
                .orElseThrow(() -> new NotFoundException("Produit introuvable : " + produitId));
        if (Boolean.FALSE.equals(jpa.getActif())) {
            throw new NotFoundException("Produit inactif : " + produitId);
        }
        return jpa;
    }

    private void validateImageFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Fichier vide");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("Fichier trop volumineux (max " + (MAX_FILE_SIZE_BYTES / 1024 / 1024) + "MB)");
        }

        String contentType = normalizeContentType(file.getContentType());
        if (contentType.isBlank() || !ALLOWED_CONTENT_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Type de fichier non supporte: " + contentType);
        }
    }

    private byte[] readBytes(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new IllegalStateException("Erreur lecture fichier: " + e.getMessage(), e);
        }
    }

    private String sanitizeFileName(String raw) {
        if (raw == null) {
            return "image";
        }
        String value = raw.replace("\\", "/");
        int idx = value.lastIndexOf('/');
        String name = idx >= 0 ? value.substring(idx + 1) : value;
        name = name.trim();
        if (name.isEmpty()) {
            return "image";
        }
        return name;
    }

    private String normalizeContentType(String raw) {
        if (raw == null) return "";
        return raw.trim();
    }

    private ProduitImageResponse toResponse(ProductImageJpa image) {
        return ProduitImageResponse.builder()
                .id(String.valueOf(image.getId()))
                .produitId(image.getProduct().getId())
                .fileName(image.getFileName())
                .contentType(image.getContentType())
                .sizeBytes(image.getSizeBytes())
                .uploadedAt(image.getUploadedAt())
                .build();
    }

    private String safe(String value) {
        return value == null ? "-" : value.trim();
    }
}
