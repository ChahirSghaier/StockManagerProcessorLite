package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductImageJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductImageRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.services.AuditService;
import org.springframework.data.domain.Sort;
import org.springframework.data.repository.query.parser.PartTree;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProduitImageServiceTest {

    @Test
    void appendsAfterTheMaximumOrderWhenEarlierImagesWereDeleted() {
        JpaProductRepository products = mock(JpaProductRepository.class);
        JpaProductImageRepository images = mock(JpaProductImageRepository.class);
        AuditService audit = mock(AuditService.class);
        ProductJpa product = new ProductJpa();
        product.setId("product-1");
        product.setNom("Test product");
        product.setSku("TEST-1");
        product.setActif(true);

        ProductImageJpa first = image(product, 1L, 0);
        ProductImageJpa remaining = image(product, 3L, 2);
        when(products.findById("product-1")).thenReturn(Optional.of(product));
        when(images.findByProduct_IdOrderBySortOrderAscIdAsc("product-1"))
                .thenReturn(List.of(first, remaining));
        when(images.save(any(ProductImageJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ProduitImageService service = new ProduitImageService(products, images, audit);
        MockMultipartFile upload = new MockMultipartFile(
                "files", "new.png", "image/png", new byte[] { 1, 2, 3 });

        List<?> uploaded = service.uploadImages("product-1", List.of(upload), "user-1");

        assertEquals(1, uploaded.size());
        org.mockito.ArgumentCaptor<ProductImageJpa> saved =
                org.mockito.ArgumentCaptor.forClass(ProductImageJpa.class);
        org.mockito.Mockito.verify(images).save(saved.capture());
        assertEquals(3, saved.getValue().getSortOrder());
    }

    @Test
    void startsOrderAtZeroWhenProductHasNoExistingImages() {
        JpaProductRepository products = mock(JpaProductRepository.class);
        JpaProductImageRepository images = mock(JpaProductImageRepository.class);
        AuditService audit = mock(AuditService.class);
        ProductJpa product = product();
        when(products.findById("product-1")).thenReturn(Optional.of(product));
        when(images.findByProduct_IdOrderBySortOrderAscIdAsc("product-1")).thenReturn(List.of());
        when(images.save(any(ProductImageJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ProduitImageService service = new ProduitImageService(products, images, audit);
        service.uploadImages("product-1", List.of(new MockMultipartFile(
                "files", "first.png", "image/png", new byte[] { 1 })), "user-1");

        org.mockito.ArgumentCaptor<ProductImageJpa> saved =
                org.mockito.ArgumentCaptor.forClass(ProductImageJpa.class);
        verify(images).save(saved.capture());
        assertEquals(0, saved.getValue().getSortOrder());
    }

    @Test
    void keepsRepositoryOrderWhenSortOrdersTie() {
        JpaProductRepository products = mock(JpaProductRepository.class);
        JpaProductImageRepository images = mock(JpaProductImageRepository.class);
        ProductJpa product = product();
        ProductImageJpa lowerId = image(product, 4L, 2);
        ProductImageJpa higherId = image(product, 8L, 2);
        when(products.findById("product-1")).thenReturn(Optional.of(product));
        when(images.findByProduct_IdOrderBySortOrderAscIdAsc("product-1"))
                .thenReturn(List.of(lowerId, higherId));

        List<String> returnedIds = new ProduitImageService(products, images, mock(AuditService.class))
                .listImages("product-1")
                .stream()
                .map(response -> response.getId())
                .toList();

        assertEquals(List.of("4", "8"), returnedIds);
        verify(images).findByProduct_IdOrderBySortOrderAscIdAsc("product-1");
    }

    @Test
    void derivedRepositoryQuerySortsByOrderThenIdAscending() {
        Sort sort = new PartTree(
                "findByProduct_IdOrderBySortOrderAscIdAsc",
                ProductImageJpa.class
        ).getSort();

        assertEquals(List.of("sortOrder", "id"), sort.stream().map(Sort.Order::getProperty).toList());
        assertEquals(List.of(Sort.Direction.ASC, Sort.Direction.ASC), sort.stream().map(Sort.Order::getDirection).toList());
    }

    @Test
    void deletingAnImageDoesNotCompactOtherPhotoPositions() {
        JpaProductRepository products = mock(JpaProductRepository.class);
        JpaProductImageRepository images = mock(JpaProductImageRepository.class);
        ProductJpa product = product();
        ProductImageJpa deleted = image(product, 4L, 2);
        ProductImageJpa remaining = image(product, 8L, 3);
        when(products.findById("product-1")).thenReturn(Optional.of(product));
        when(images.findByIdAndProduct_Id(4L, "product-1")).thenReturn(Optional.of(deleted));

        new ProduitImageService(products, images, mock(AuditService.class))
                .deleteImage("product-1", 4L, "user-1");

        verify(images).delete(deleted);
        verify(images, never()).save(remaining);
        assertEquals(3, remaining.getSortOrder());
    }

    private static ProductJpa product() {
        ProductJpa product = new ProductJpa();
        product.setId("product-1");
        product.setNom("Test product");
        product.setSku("TEST-1");
        product.setActif(true);
        return product;
    }

    private static ProductImageJpa image(ProductJpa product, long id, int sortOrder) {
        ProductImageJpa image = new ProductImageJpa();
        image.setProduct(product);
        image.setId(id);
        image.setSortOrder(sortOrder);
        return image;
    }
}
